/**
 * Reelbeam Service Worker
 * Intercepts /__p2p_stream__/<peerId>/<token> and serves HTTP 206 Partial Content
 * by bridging byte-range requests to the page (app.js) over MessageChannel.
 */

const STREAM_PREFIX = '/__p2p_stream__/';
const DEFAULT_OPEN_WINDOW = 4 * 1024 * 1024; // 4 MB max per open-ended Range response
const PROBE_TIMEOUT_MS = 25000;
const CHUNK_IDLE_TIMEOUT_MS = 35000;

let nextReqId = 1;

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(self.clients.claim());
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SW_PING') {
    if (event.ports && event.ports[0]) {
      event.ports[0].postMessage({ type: 'SW_PONG', ts: Date.now() });
    }
  }
});

self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  if (!url.pathname.startsWith(STREAM_PREFIX)) {
    return;
  }

  const parts = url.pathname.slice(STREAM_PREFIX.length).split('/');
  const peerId = decodeURIComponent(parts[0] || '');
  if (!peerId) {
    event.respondWith(new Response('Missing peer ID', { status: 400 }));
    return;
  }

  const isDownload = url.searchParams.get('download') === '1';
  event.respondWith(handleStreamRequest(event, peerId, isDownload));
});

/**
 * Resolve the owning viewer window client.
 */
async function getTargetClient(clientId) {
  if (clientId) {
    const direct = await self.clients.get(clientId);
    if (direct) return direct;
  }
  const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
  return all.find((c) => c.visibilityState === 'visible') || all[0] || null;
}

/**
 * Parse an HTTP Range header against total file size.
 * Returns { start, end, isRange } or null if unsatisfiable.
 */
function parseRange(rangeHeader, totalSize) {
  if (!rangeHeader) {
    const end = Math.min(totalSize - 1, DEFAULT_OPEN_WINDOW - 1);
    return { start: 0, end: Math.max(0, end), isRange: false };
  }

  const match = /^bytes=(\d*)-(\d*)$/i.exec(rangeHeader.trim());
  if (!match) return null;

  const startStr = match[1];
  const endStr = match[2];

  let start;
  let end;

  if (startStr === '' && endStr !== '') {
    // Suffix range: bytes=-N
    const suffix = Number(endStr);
    if (!Number.isFinite(suffix) || suffix <= 0) return null;
    start = Math.max(0, totalSize - suffix);
    end = totalSize - 1;
  } else if (startStr !== '' && endStr === '') {
    // Open-ended range: bytes=start-
    start = Number(startStr);
    if (!Number.isFinite(start) || start < 0 || start >= totalSize) return null;
    end = Math.min(totalSize - 1, start + DEFAULT_OPEN_WINDOW - 1);
  } else if (startStr !== '' && endStr !== '') {
    // Explicit range: bytes=start-end
    start = Number(startStr);
    end = Number(endStr);
    if (!Number.isFinite(start) || !Number.isFinite(end) || start < 0 || start >= totalSize || end < start) {
      return null;
    }
    // Cap huge explicit ranges (e.g. bytes=0-2147483647) so memory stays small
    const maxEnd = start + DEFAULT_OPEN_WINDOW - 1;
    if (end > maxEnd) end = maxEnd;
    if (end >= totalSize) end = totalSize - 1;
  } else {
    return null;
  }

  return { start, end, isRange: true };
}

/**
 * Ask app.js for file metadata (size, type, name).
 */
function requestMeta(client, peerId) {
  return new Promise((resolve, reject) => {
    const channel = new MessageChannel();
    const timer = setTimeout(() => {
      channel.port1.close();
      reject(new Error('Metadata timeout'));
    }, PROBE_TIMEOUT_MS);

    channel.port1.onmessage = (e) => {
      clearTimeout(timer);
      channel.port1.close();
      const msg = e.data;
      if (!msg || msg.error) {
        reject(new Error(msg?.error || 'Host unavailable'));
      } else {
        resolve(msg);
      }
    };

    client.postMessage(
      { type: 'SW_GET_META', peerId },
      [channel.port2]
    );
  });
}

async function handleStreamRequest(event, peerId, isDownload) {
  const client = await getTargetClient(event.clientId);
  if (!client) {
    return new Response('Viewer client not available', { status: 503 });
  }

  let meta;
  try {
    meta = await requestMeta(client, peerId);
  } catch (err) {
    return new Response(String(err.message || err), { status: 503 });
  }

  const totalSize = Number(meta.size);
  const mimeType = isDownload ? 'application/octet-stream' : (meta.mimeType || 'application/octet-stream');

  if (!Number.isFinite(totalSize) || totalSize <= 0) {
    return new Response('Invalid file size', { status: 500 });
  }

  const rangeHeader = event.request.headers.get('range');
  const parsed = isDownload
    ? { start: 0, end: totalSize - 1, isRange: false }
    : parseRange(rangeHeader, totalSize);

  if (!parsed) {
    return new Response(null, {
      status: 416,
      headers: {
        'Content-Range': `bytes */${totalSize}`,
        'Accept-Ranges': 'bytes',
      },
    });
  }

  const { start, end } = parsed;
  const contentLength = end - start + 1;

  const headers = new Headers({
    'Content-Type': mimeType,
    'Accept-Ranges': 'bytes',
    'Content-Length': String(contentLength),
    'Cache-Control': 'no-store, no-cache, must-revalidate',
    'X-Content-Type-Options': 'nosniff',
  });

  if (isDownload) {
    const safeName = String(meta.name || 'download').replace(/["\r\n]/g, '_');
    headers.set('Content-Disposition', `attachment; filename="${safeName}"`);
  } else {
    headers.set('Content-Range', `bytes ${start}-${end}/${totalSize}`);
  }

  if (event.request.method === 'HEAD') {
    return new Response(null, { status: isDownload ? 200 : 206, headers });
  }

  const reqId = nextReqId++;
  const channel = new MessageChannel();
  let closed = false;
  let bytesDelivered = 0;
  let idleTimer = null;

  const clearIdleTimer = () => {
    if (idleTimer !== null) {
      clearTimeout(idleTimer);
      idleTimer = null;
    }
  };

  const cleanup = (notifyCancel) => {
    if (closed) return;
    closed = true;
    clearIdleTimer();
    if (notifyCancel) {
      try {
        channel.port1.postMessage({ type: 'cancel', reqId });
      } catch (_) {}
      try {
        client.postMessage({ type: 'SW_STREAM_CANCEL', reqId, peerId });
      } catch (_) {}
    }
    try {
      channel.port1.close();
    } catch (_) {}
  };

  const stream = new ReadableStream({
    start(controller) {
      const bumpIdleTimer = () => {
        clearIdleTimer();
        idleTimer = setTimeout(() => {
          if (!closed) {
            try {
              controller.error(new Error('Stream chunk timeout'));
            } catch (_) {}
            cleanup(true);
          }
        }, CHUNK_IDLE_TIMEOUT_MS);
      };

      bumpIdleTimer();

      if (event.request.signal) {
        if (event.request.signal.aborted) {
          cleanup(true);
          try { controller.close(); } catch (_) {}
          return;
        }
        event.request.signal.addEventListener('abort', () => {
          cleanup(true);
          try { controller.close(); } catch (_) {}
        });
      }

      channel.port1.onmessage = (e) => {
        if (closed) return;
        const msg = e.data;
        if (!msg) return;

        if (msg.type === 'chunk' && msg.data) {
          bumpIdleTimer();
          const chunk = new Uint8Array(msg.data);
          bytesDelivered += chunk.byteLength;
          try {
            controller.enqueue(chunk);
          } catch (_) {
            cleanup(true);
            return;
          }
          if (bytesDelivered >= contentLength) {
            cleanup(false);
            try { controller.close(); } catch (_) {}
          }
        } else if (msg.type === 'done') {
          cleanup(false);
          try { controller.close(); } catch (_) {}
        } else if (msg.type === 'error') {
          cleanup(false);
          try { controller.error(new Error(msg.message || 'Peer stream error')); } catch (_) {}
        }
      };

      client.postMessage(
        {
          type: 'SW_STREAM_START',
          reqId,
          peerId,
          start,
          end,
        },
        [channel.port2]
      );
    },
    cancel() {
      cleanup(true);
    },
  });

  return new Response(stream, {
    status: isDownload ? 200 : 206,
    statusText: isDownload ? 'OK' : 'Partial Content',
    headers,
  });
}
