/**
 * Reelbeam — Plain JavaScript P2P Streaming Engine & Player
 * - Stock Android / Material 3 UI (Server & Join on Home)
 * - 4-digit numeric room codes (mapped to PeerJS ID: reelbeam-r-XXXX)
 * - Supports ALL video, audio, and generic file formats (zero upload)
 * - Service Worker serves HTTP 206 Partial Content Range requests & direct downloads
 * - Host reads only requested byte slices with file.slice() (2 GB+ safe)
 */

(() => {
  'use strict';

  // ---------------------------------------------------------------------------
  // Constants & Configuration
  // ---------------------------------------------------------------------------
  const PEER_PREFIX = 'reelbeam-r-';
  const PEER_CONFIG = {
    debug: 0,
    config: {
      iceServers: [
        { urls: 'stun:stun.l.google.com:19302' },
        { urls: 'stun:stun1.l.google.com:19302' },
        { urls: 'stun:stun2.l.google.com:19302' },
        { urls: 'stun:stun.cloudflare.com:3478' },
      ],
    },
  };

  const CHUNK_SIZE = 32 * 1024; // 32 KB — reliable SCTP payload across Chrome, Firefox, Safari
  const HEADER_SIZE = 16; // reqId(4) + offsetHi(4) + offsetLo(4) + flags(4)
  const BUFFER_LOW_THRESHOLD = 256 * 1024;
  const BUFFER_HIGH_WATER = 1024 * 1024;
  const STREAM_PREFIX = '/__p2p_stream__/';
  const RESUME_PREFIX = 'reelbeam_resume_';
  const SUB_SIZE_KEY = 'reelbeam_sub_size';
  const THEME_KEY = 'reelbeam_theme';

  // Complete Video & Audio Format Map
  const VIDEO_MIME_MAP = {
    '.mp4': 'video/mp4',
    '.m4v': 'video/mp4',
    '.webm': 'video/webm',
    '.mkv': 'video/x-matroska',
    '.mov': 'video/quicktime',
    '.avi': 'video/x-msvideo',
    '.ogv': 'video/ogg',
    '.3gp': 'video/3gpp',
    '.3g2': 'video/3gpp2',
    '.ts': 'video/mp2t',
    '.m2ts': 'video/mp2t',
    '.mts': 'video/mp2t',
    '.flv': 'video/x-flv',
    '.wmv': 'video/x-ms-wmv',
    '.mpg': 'video/mpeg',
    '.mpeg': 'video/mpeg',
    '.vob': 'video/dvd',
    '.asf': 'video/x-ms-asf',
  };

  const AUDIO_MIME_MAP = {
    '.mp3': 'audio/mpeg',
    '.m4a': 'audio/mp4',
    '.aac': 'audio/aac',
    '.wav': 'audio/wav',
    '.flac': 'audio/flac',
    '.ogg': 'audio/ogg',
    '.oga': 'audio/ogg',
    '.opus': 'audio/opus',
    '.weba': 'audio/webm',
    '.wma': 'audio/x-ms-wma',
    '.aiff': 'audio/aiff',
    '.aif': 'audio/aiff',
    '.amr': 'audio/amr',
    '.alac': 'audio/mp4',
  };

  // ---------------------------------------------------------------------------
  // DOM References
  // ---------------------------------------------------------------------------
  const $ = (id) => document.getElementById(id);

  const els = {
    btnTopBack: $('btn-top-back'),
    navBrand: $('nav-brand'),
    bnavItems: Array.from(document.querySelectorAll('.bnav-item')),
    themeOptions: Array.from(document.querySelectorAll('.theme-option')),
    btnOpenAbout: $('btn-open-about'),
    metaThemeColor: $('meta-theme-color'),

    viewHome: $('view-home'),
    viewServer: $('view-server'),
    viewJoin: $('view-join'),
    viewSettings: $('view-settings'),
    viewAbout: $('view-about'),
    viewViewer: $('view-viewer'),

    // Home
    homeBtnServer: $('home-btn-server'),
    homeBtnJoin: $('home-btn-join'),

    // Server (Host)
    hostDropState: $('host-drop-state'),
    hostActiveState: $('host-active-state'),
    dropzone: $('dropzone'),
    videoFileInput: $('video-file-input'),
    btnPickFile: $('btn-pick-file'),

    hostLiveDot: $('host-live-dot'),
    hostConnStatus: $('host-conn-status'),
    hostPeerCode: $('host-peer-code'),
    btnCopyCode: $('btn-copy-code'),
    btnRegenLink: $('btn-regen-link'),
    btnChangeFile: $('btn-change-file'),
    hostKindIcon: $('host-kind-icon'),
    hostFileName: $('host-file-name'),
    hostFileMeta: $('host-file-meta'),
    statViewers: $('stat-viewers'),
    statBytes: $('stat-bytes'),
    statRate: $('stat-rate'),
    statRequests: $('stat-requests'),
    hostQrBox: $('host-qr-box'),

    // Join (4-digit PIN)
    joinForm: $('join-form'),
    pinBoxes: Array.from(document.querySelectorAll('.pin-box')),
    joinError: $('join-error'),
    btnJoinSubmit: $('btn-join-submit'),

    // Viewer & Player
    playerShell: $('player-shell'),
    videoEl: $('video-el'),
    audioStage: $('audio-stage'),
    audioTitle: $('audio-title'),
    audioMeta: $('audio-meta'),
    fileStage: $('file-stage'),
    fileStageName: $('file-stage-name'),
    fileStageMeta: $('file-stage-meta'),
    btnStageDownload: $('btn-stage-download'),

    subtitleOverlay: $('subtitle-overlay'),
    subtitleText: $('subtitle-text'),
    gestureLayer: $('gesture-layer'),
    rippleLeft: $('ripple-left'),
    rippleRight: $('ripple-right'),
    rippleLeftLabel: $('ripple-left-label'),
    rippleRightLabel: $('ripple-right-label'),

    playerSpinner: $('player-spinner'),
    spinnerRing: $('spinner-ring'),
    playerSpinnerText: $('player-spinner-text'),
    btnViewerRetry: $('btn-viewer-retry'),
    btnViewerFallbackDl: $('btn-viewer-fallback-dl'),

    resumeBanner: $('resume-banner'),
    resumeText: $('resume-text'),
    btnResumeYes: $('btn-resume-yes'),
    btnResumeNo: $('btn-resume-no'),

    lockOverlay: $('lock-overlay'),
    btnUnlockScreen: $('btn-unlock-screen'),

    btnViewerBack: $('btn-viewer-back'),
    viewerTitle: $('viewer-title'),
    viewerSubtitle: $('viewer-subtitle'),
    btnLockScreen: $('btn-lock-screen'),
    viewerBottomTitle: $('viewer-bottom-title'),
    viewerBottomSubtitle: $('viewer-bottom-subtitle'),

    btnSkipBack: $('btn-skip-back'),
    btnCenterPlay: $('btn-center-play'),
    btnSkipFwd: $('btn-skip-fwd'),

    seekWrap: $('seek-wrap'),
    seekTooltip: $('seek-tooltip'),
    seekTrack: $('seek-track'),
    seekBufferedLayer: $('seek-buffered-layer'),
    seekPlayed: $('seek-played'),
    seekThumb: $('seek-thumb'),

    btnSmallPlay: $('btn-small-play'),
    btnMute: $('btn-mute'),
    volumeSlider: $('volume-slider'),
    timeDisplay: $('time-display'),

    btnSubtitles: $('btn-subtitles'),
    menuSubtitles: $('menu-subtitles'),
    captionTrackOptions: $('caption-track-options'),
    btnSubClear: $('btn-sub-clear'),
    subtitleFileInput: $('subtitle-file-input'),
    btnLoadSub: $('btn-load-sub'),
    subFileLabel: $('sub-file-label'),
    btnSubToggle: $('btn-sub-toggle'),
    subSizeBtns: Array.from(document.querySelectorAll('[data-sub-size]')),
    btnSubMinus: $('btn-sub-minus'),
    subOffsetVal: $('sub-offset-val'),
    btnSubPlus: $('btn-sub-plus'),

    btnSpeed: $('btn-speed'),
    menuSpeed: $('menu-speed'),
    speedItems: Array.from(document.querySelectorAll('[data-speed]')),
    btnAudioTracks: $('btn-audio-tracks'),
    menuAudioTracks: $('menu-audio-tracks'),
    audioTrackOptions: $('audio-track-options'),

    btnPip: $('btn-pip'),
    btnFullscreen: $('btn-fullscreen'),

    viewerLiveDot: $('viewer-live-dot'),
    viewerConnText: $('viewer-conn-text'),
    viewerFileDetails: $('viewer-file-details'),

    toast: $('toast'),
  };

  // ---------------------------------------------------------------------------
  // Global State
  // ---------------------------------------------------------------------------
  const state = {
    mode: 'home', // 'home' | 'server' | 'join' | 'viewer'
    toastTimer: null,

    // Host (Server) state
    hostFile: null,
    hostMeta: null,
    hostPeer: null,
    hostCode: '', // 4-digit code e.g. '4829'
    hostPeerId: '', // 'reelbeam-r-4829'
    hostConns: new Map(),
    hostActiveStreams: new Map(),
    hostBytesSent: 0,
    hostBytesWindow: 0,
    hostStatsTimer: null,
    hostWakeLock: null,

    // Viewer state
    viewerPeer: null,
    viewerConn: null,
    viewerCode: '',
    viewerTargetId: '',
    viewerMeta: null,
    viewerStreamUrl: '',
    viewerMetaWaiters: [],
    viewerStreams: new Map(),
    viewerReconnectAttempts: 0,
    viewerReconnectTimer: null,
    viewerIntentionalClose: false,
    viewerHasLoadedSrc: false,
    viewerLastTime: 0,
    viewerResumeCandidate: null,
    viewerResumeDismissed: false,
    viewerSaveTimer: null,
    swReadyPromise: null,
    swPingTimer: null,

    // Player UI state
    controlsHideTimer: null,
    isScrubbing: false,
    isLocked: false,
    unlockHideTimer: null,
    lastTapTime: 0,
    lastTapSide: null,
    singleTapTimer: null,
    skipAccum: { left: 0, right: 0 },
    skipRippleTimer: { left: null, right: null },
    pendingSeekTime: null,

    // Subtitles state
    subCues: [],
    subEnabled: false,
    subFileName: '',
    subSize: 'md',
    subOffset: 0,
  };

  // ---------------------------------------------------------------------------
  // Helpers & Format Classification (Supports ALL formats)
  // ---------------------------------------------------------------------------
  function formatBytes(bytes) {
    if (!Number.isFinite(bytes) || bytes < 0) return '0 B';
    if (bytes < 1024) return `${bytes} B`;
    const units = ['KB', 'MB', 'GB', 'TB'];
    let val = bytes / 1024;
    let i = 0;
    while (val >= 1024 && i < units.length - 1) {
      val /= 1024;
      i++;
    }
    return `${val.toFixed(val >= 100 ? 1 : 2)} ${units[i]}`;
  }

  function formatTime(sec) {
    if (!Number.isFinite(sec) || sec < 0) return '0:00';
    const total = Math.floor(sec);
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    const pad = (n) => String(n).padStart(2, '0');
    return h > 0 ? `${h}:${pad(m)}:${pad(s)}` : `${m}:${pad(s)}`;
  }

  function getFileExtension(name) {
    const clean = String(name || '').toLowerCase();
    const dot = clean.lastIndexOf('.');
    return dot >= 0 ? clean.slice(dot) : '';
  }

  function classifyFile(file) {
    const ext = getFileExtension(file.name);
    const browserType = String(file.type || '').toLowerCase();

    let kind = 'file';
    let mimeType = browserType || 'application/octet-stream';

    if (VIDEO_MIME_MAP[ext]) {
      kind = 'video';
      mimeType = browserType.startsWith('video/') ? browserType : VIDEO_MIME_MAP[ext];
    } else if (AUDIO_MIME_MAP[ext]) {
      kind = 'audio';
      mimeType = browserType.startsWith('audio/') ? browserType : AUDIO_MIME_MAP[ext];
    } else if (browserType.startsWith('video/')) {
      kind = 'video';
      mimeType = browserType;
    } else if (browserType.startsWith('audio/')) {
      kind = 'audio';
      mimeType = browserType;
    }

    const extLabel = ext ? ext.slice(1).toUpperCase() : 'FILE';
    return { kind, mimeType, extLabel };
  }

  function generateFourDigitCode() {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return String(1000 + (buf[0] % 9000));
  }

  function codeToPeerId(code) {
    return `${PEER_PREFIX}${code}`;
  }

  function extractCode(raw) {
    const s = String(raw || '').trim();
    if (!s) return '';
    try {
      const url = new URL(s);
      const q = url.searchParams.get('code') || url.searchParams.get('peer');
      if (q && /^\d{4}$/.test(q.trim())) return q.trim();
    } catch (_) {}
    const digits = s.replace(/\D/g, '');
    return digits.length === 4 ? digits : '';
  }

  function showToast(msg, duration = 2400) {
    els.toast.textContent = msg;
    els.toast.classList.remove('hidden');
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(() => {
      els.toast.classList.add('hidden');
    }, duration);
  }

  async function copyText(text) {
    if (navigator.clipboard && window.isSecureContext) {
      try {
        await navigator.clipboard.writeText(text);
        return true;
      } catch (_) {}
    }
    try {
      const ta = document.createElement('textarea');
      ta.value = text;
      ta.style.position = 'fixed';
      ta.style.opacity = '0';
      document.body.appendChild(ta);
      ta.select();
      const ok = document.execCommand('copy');
      ta.remove();
      return ok;
    } catch (_) {
      return false;
    }
  }

  function waitForPeerJS(timeoutMs = 10000) {
    if (typeof window.Peer === 'function') return Promise.resolve();
    return new Promise((resolve, reject) => {
      const start = Date.now();
      const timer = setInterval(() => {
        if (typeof window.Peer === 'function') {
          clearInterval(timer);
          resolve();
        } else if (Date.now() - start > timeoutMs) {
          clearInterval(timer);
          reject(new Error('Could not load PeerJS. Check your internet connection.'));
        }
      }, 100);
    });
  }

  function getSavedThemePref() {
    try {
      const val = localStorage.getItem(THEME_KEY);
      if (val === 'light' || val === 'dark' || val === 'system') return val;
    } catch (_) {}
    return 'system';
  }

  function applyThemePref(pref, persist = true) {
    const valid = pref === 'light' || pref === 'dark' || pref === 'system' ? pref : 'system';
    const isDark =
      valid === 'dark' ||
      (valid === 'system' && window.matchMedia && window.matchMedia('(prefers-color-scheme: dark)').matches);

    document.documentElement.setAttribute('data-theme', isDark ? 'dark' : 'light');
    if (els.metaThemeColor) {
      els.metaThemeColor.setAttribute('content', isDark ? '#111216' : '#f0f4f9');
    }
    els.themeOptions.forEach((btn) => {
      btn.setAttribute('aria-checked', String(btn.dataset.themePref === valid));
    });
    if (persist) {
      try { localStorage.setItem(THEME_KEY, valid); } catch (_) {}
    }
  }

  function setView(mode) {
    state.mode = mode;
    els.viewHome.classList.toggle('is-active', mode === 'home');
    els.viewServer.classList.toggle('is-active', mode === 'server');
    els.viewJoin.classList.toggle('is-active', mode === 'join');
    els.viewSettings.classList.toggle('is-active', mode === 'settings');
    els.viewAbout.classList.toggle('is-active', mode === 'about');
    els.viewViewer.classList.toggle('is-active', mode === 'viewer');

    document.body.classList.toggle('is-viewer-mode', mode === 'viewer');
    els.btnTopBack.classList.toggle('hidden', mode === 'home');

    const activeBnav = mode === 'settings' || mode === 'about' ? 'settings' : 'home';
    els.bnavItems.forEach((btn) => {
      btn.classList.toggle('is-active', btn.dataset.bnav === activeBnav);
    });
  }

  // ---------------------------------------------------------------------------
  // Zero-Dependency QR Code SVG Generator (ISO/IEC 18004, Byte Mode, ECC M)
  // ---------------------------------------------------------------------------
  const QRGen = (() => {
    const GF_EXP = new Uint8Array(512);
    const GF_LOG = new Uint8Array(256);
    {
      let x = 1;
      for (let i = 0; i < 255; i++) {
        GF_EXP[i] = x;
        GF_LOG[x] = i;
        x <<= 1;
        if (x & 0x100) x ^= 0x11d;
      }
      for (let i = 255; i < 512; i++) GF_EXP[i] = GF_EXP[i - 255];
    }

    function gfMul(a, b) {
      return a === 0 || b === 0 ? 0 : GF_EXP[GF_LOG[a] + GF_LOG[b]];
    }

    function rsGenPoly(ecLen) {
      let poly = [1];
      for (let i = 0; i < ecLen; i++) {
        const next = new Array(poly.length + 1).fill(0);
        const factor = GF_EXP[i];
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j];
          next[j + 1] ^= gfMul(poly[j], factor);
        }
        poly = next;
      }
      return poly;
    }

    function rsEncode(data, ecLen) {
      const gen = rsGenPoly(ecLen);
      const res = new Uint8Array(data.length + ecLen);
      res.set(data, 0);
      for (let i = 0; i < data.length; i++) {
        const coef = res[i];
        if (coef !== 0) {
          for (let j = 1; j < gen.length; j++) {
            res[i + j] ^= gfMul(gen[j], coef);
          }
        }
      }
      return res.slice(data.length);
    }

    const VER_M = [
      null,
      [16, 10, [[1, 16]]],
      [28, 16, [[1, 28]]],
      [44, 26, [[1, 44]]],
      [64, 18, [[2, 32]]],
      [86, 24, [[2, 43]]],
      [108, 16, [[4, 27]]],
      [124, 18, [[4, 31]]],
      [154, 22, [[2, 38], [2, 39]]],
      [182, 22, [[3, 36], [2, 37]]],
      [216, 26, [[4, 43], [1, 44]]],
      [254, 30, [[1, 50], [4, 51]]],
      [290, 22, [[6, 36], [2, 37]]],
      [334, 22, [[8, 37], [1, 38]]],
      [365, 24, [[4, 40], [5, 41]]],
    ];

    const ALIGN_POS = [
      null,
      [], [6, 18], [6, 22], [6, 26], [6, 30], [6, 34],
      [6, 22, 38], [6, 24, 42], [6, 26, 46], [6, 28, 50],
      [6, 30, 54], [6, 32, 58], [6, 34, 62], [6, 26, 46, 66],
    ];

    function bchFormat(data) {
      let d = data << 10;
      const g = 0x537;
      for (let i = 14; i >= 10; i--) {
        if ((d >> i) & 1) d ^= g << (i - 10);
      }
      return ((data << 10) | d) ^ 0x5412;
    }

    function bchVersion(ver) {
      let d = ver << 12;
      const g = 0x1f25;
      for (let i = 17; i >= 12; i--) {
        if ((d >> i) & 1) d ^= g << (i - 12);
      }
      return (ver << 12) | d;
    }

    function pushByte(arr, byte) {
      for (let i = 7; i >= 0; i--) arr.push((byte >> i) & 1);
    }

    function encodeBytes(text) {
      const bytes = new TextEncoder().encode(text);
      let ver = 0;
      for (let v = 1; v < VER_M.length; v++) {
        const capBytes = VER_M[v][0];
        const headerBits = 4 + (v <= 9 ? 8 : 16);
        if (Math.ceil((headerBits + bytes.length * 8) / 8) <= capBytes) {
          ver = v;
          break;
        }
      }
      if (!ver) return null;

      const [totalData, ecPerBlock, groups] = VER_M[ver];
      const bits = [];
      const pushBits = (val, len) => {
        for (let i = len - 1; i >= 0; i--) bits.push((val >> i) & 1);
      };

      pushBits(0b0100, 4);
      pushBits(bytes.length, ver <= 9 ? 8 : 16);
      for (const b of bytes) pushBits(b, 8);

      const maxBits = totalData * 8;
      pushBits(0, Math.min(4, maxBits - bits.length));
      while (bits.length % 8 !== 0) bits.push(0);

      const data = new Uint8Array(totalData);
      let byteIdx = 0;
      for (let i = 0; i < bits.length; i += 8) {
        let v = 0;
        for (let j = 0; j < 8; j++) v = (v << 1) | bits[i + j];
        data[byteIdx++] = v;
      }
      let padToggle = true;
      while (byteIdx < totalData) {
        data[byteIdx++] = padToggle ? 0xec : 0x11;
        padToggle = !padToggle;
      }

      const dataBlocks = [];
      const ecBlocks = [];
      let off = 0;
      for (const [count, size] of groups) {
        for (let i = 0; i < count; i++) {
          const blk = data.slice(off, off + size);
          off += size;
          dataBlocks.push(blk);
          ecBlocks.push(rsEncode(blk, ecPerBlock));
        }
      }

      const finalBits = [];
      const maxDataLen = Math.max(...dataBlocks.map((b) => b.length));
      for (let i = 0; i < maxDataLen; i++) {
        for (const blk of dataBlocks) {
          if (i < blk.length) pushByte(finalBits, blk[i]);
        }
      }
      for (let i = 0; i < ecPerBlock; i++) {
        for (const ec of ecBlocks) pushByte(finalBits, ec[i]);
      }

      return { ver, codewords: finalBits };
    }

    function buildMatrix(ver, bits) {
      const size = ver * 4 + 17;
      const mat = Array.from({ length: size }, () => new Int8Array(size).fill(-1));
      const func = Array.from({ length: size }, () => new Uint8Array(size));

      const setFunc = (r, c, val) => {
        if (r < 0 || c < 0 || r >= size || c >= size) return;
        mat[r][c] = val ? 1 : 0;
        func[r][c] = 1;
      };

      const drawFinder = (r, c) => {
        for (let dr = -1; dr <= 7; dr++) {
          for (let dc = -1; dc <= 7; dc++) {
            const rr = r + dr;
            const cc = c + dc;
            if (rr < 0 || cc < 0 || rr >= size || cc >= size) continue;
            const inOuter = dr >= 0 && dr <= 6 && dc >= 0 && dc <= 6;
            const dark =
              inOuter &&
              (dr === 0 || dr === 6 || dc === 0 || dc === 6 || (dr >= 2 && dr <= 4 && dc >= 2 && dc <= 4));
            setFunc(rr, cc, dark);
          }
        }
      };

      drawFinder(0, 0);
      drawFinder(0, size - 7);
      drawFinder(size - 7, 0);

      for (let i = 8; i < size - 8; i++) {
        setFunc(6, i, i % 2 === 0);
        setFunc(i, 6, i % 2 === 0);
      }

      const pos = ALIGN_POS[ver];
      for (const r of pos) {
        for (const c of pos) {
          if (func[r][c]) continue;
          for (let dr = -2; dr <= 2; dr++) {
            for (let dc = -2; dc <= 2; dc++) {
              setFunc(r + dr, c + dc, Math.max(Math.abs(dr), Math.abs(dc)) !== 1);
            }
          }
        }
      }

      for (let i = 0; i < 9; i++) {
        if (i !== 6) {
          setFunc(8, i, false);
          setFunc(i, 8, false);
        }
      }
      for (let i = 0; i < 8; i++) {
        setFunc(8, size - 1 - i, false);
        if (i < 7) setFunc(size - 1 - i, 8, false);
      }
      setFunc(4 * ver + 9, 8, true);

      if (ver >= 7) {
        const vInfo = bchVersion(ver);
        for (let i = 0; i < 18; i++) {
          const bit = ((vInfo >> i) & 1) === 1;
          const a = size - 11 + (i % 3);
          const b = Math.floor(i / 3);
          setFunc(a, b, bit);
          setFunc(b, a, bit);
        }
      }

      let bitIdx = 0;
      let upward = true;
      for (let col = size - 1; col >= 1; col -= 2) {
        if (col === 6) col--;
        for (let i = 0; i < size; i++) {
          const r = upward ? size - 1 - i : i;
          for (let j = 0; j < 2; j++) {
            const c = col - j;
            if (!func[r][c]) mat[r][c] = bitIdx < bits.length ? bits[bitIdx++] : 0;
          }
        }
        upward = !upward;
      }

      const maskFn = (mask, r, c) => {
        switch (mask) {
          case 0: return (r + c) % 2 === 0;
          case 1: return r % 2 === 0;
          case 2: return c % 3 === 0;
          case 3: return (r + c) % 3 === 0;
          case 4: return (Math.floor(r / 2) + Math.floor(c / 3)) % 2 === 0;
          case 5: return ((r * c) % 2) + ((r * c) % 3) === 0;
          case 6: return (((r * c) % 2) + ((r * c) % 3)) % 2 === 0;
          case 7: return (((r + c) % 2) + ((r * c) % 3)) % 2 === 0;
          default: return false;
        }
      };

      const applyFormat = (grid, mask) => {
        const fmt = bchFormat((0b00 << 3) | mask); // Level M = 00
        for (let i = 0; i <= 5; i++) grid[8][i] = (fmt >> (14 - i)) & 1;
        grid[8][7] = (fmt >> 8) & 1;
        grid[8][8] = (fmt >> 7) & 1;
        grid[7][8] = (fmt >> 6) & 1;
        for (let i = 0; i <= 5; i++) grid[5 - i][8] = (fmt >> (5 - i)) & 1;
        for (let i = 0; i < 7; i++) grid[size - 1 - i][8] = (fmt >> (14 - i)) & 1;
        for (let i = 0; i < 8; i++) grid[8][size - 8 + i] = (fmt >> (7 - i)) & 1;
        grid[4 * ver + 9][8] = 1;
      };

      const penalty = (grid) => {
        let score = 0;
        for (let r = 0; r < size; r++) {
          let run = 1;
          for (let c = 1; c < size; c++) {
            if (grid[r][c] === grid[r][c - 1]) run++;
            else {
              if (run >= 5) score += 3 + (run - 5);
              run = 1;
            }
          }
          if (run >= 5) score += 3 + (run - 5);
        }
        for (let c = 0; c < size; c++) {
          let run = 1;
          for (let r = 1; r < size; r++) {
            if (grid[r][c] === grid[r - 1][c]) run++;
            else {
              if (run >= 5) score += 3 + (run - 5);
              run = 1;
            }
          }
          if (run >= 5) score += 3 + (run - 5);
        }
        for (let r = 0; r < size - 1; r++) {
          for (let c = 0; c < size - 1; c++) {
            const v = grid[r][c];
            if (v === grid[r][c + 1] && v === grid[r + 1][c] && v === grid[r + 1][c + 1]) score += 3;
          }
        }
        let dark = 0;
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) dark += grid[r][c];
        }
        const pct = (dark * 100) / (size * size);
        score += Math.floor(Math.abs(pct - 50) / 5) * 10;
        return score;
      };

      let bestScore = Infinity;
      let bestGrid = null;
      for (let m = 0; m < 8; m++) {
        const g = mat.map((row) => new Int8Array(row));
        for (let r = 0; r < size; r++) {
          for (let c = 0; c < size; c++) {
            if (!func[r][c] && maskFn(m, r, c)) g[r][c] ^= 1;
          }
        }
        applyFormat(g, m);
        const sc = penalty(g);
        if (sc < bestScore) {
          bestScore = sc;
          bestGrid = g;
        }
      }
      return bestGrid;
    }

    function toSVG(text) {
      const encoded = encodeBytes(text);
      if (!encoded) return '';
      const grid = buildMatrix(encoded.ver, encoded.codewords);
      const size = grid.length;
      const quiet = 3;
      const total = size + quiet * 2;
      let d = '';
      for (let r = 0; r < size; r++) {
        for (let c = 0; c < size; c++) {
          if (grid[r][c]) d += `M${c + quiet},${r + quiet}h1v1h-1z`;
        }
      }
      return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${total} ${total}" shape-rendering="crispEdges" role="img" aria-label="QR code"><rect width="${total}" height="${total}" fill="#ffffff"/><path d="${d}" fill="#111216"/></svg>`;
    }

    return { toSVG };
  })();

  // ---------------------------------------------------------------------------
  // Binary Chunk Framing (handles 9 PB+ byte offsets accurately)
  // ---------------------------------------------------------------------------
  function packChunk(reqId, offset, isLast, payloadBuf) {
    const out = new Uint8Array(HEADER_SIZE + payloadBuf.byteLength);
    const view = new DataView(out.buffer);
    view.setUint32(0, reqId >>> 0, false);
    view.setUint32(4, Math.floor(offset / 4294967296) >>> 0, false);
    view.setUint32(8, offset >>> 0, false);
    view.setUint32(12, isLast ? 1 : 0, false);
    out.set(new Uint8Array(payloadBuf), HEADER_SIZE);
    return out.buffer;
  }

  function unpackChunk(buffer) {
    const view = new DataView(buffer);
    const reqId = view.getUint32(0, false);
    const hi = view.getUint32(4, false);
    const lo = view.getUint32(8, false);
    const flags = view.getUint32(12, false);
    return {
      reqId,
      offset: hi * 4294967296 + lo,
      isLast: (flags & 1) === 1,
      data: buffer.slice(HEADER_SIZE),
    };
  }

  // ---------------------------------------------------------------------------
  // Server (Host / Device A)
  // ---------------------------------------------------------------------------
  function setHostStatus(dotState, text) {
    els.hostLiveDot.dataset.state = dotState;
    els.hostConnStatus.textContent = text;
  }

  function getShareUrl(code) {
    const url = new URL(window.location.href);
    url.search = '';
    url.hash = '';
    url.searchParams.set('code', code);
    return url.toString();
  }

  function renderHostKindIcon(kind) {
    if (kind === 'audio') {
      els.hostKindIcon.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M9 18V5l12-2v13"/><circle cx="6" cy="18" r="3"/><circle cx="18" cy="16" r="3"/></svg>';
    } else if (kind === 'video') {
      els.hostKindIcon.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="20" height="16" rx="3"/><polygon points="10 9 15 12 10 15 10 9" fill="currentColor" stroke="none"/></svg>';
    } else {
      els.hostKindIcon.innerHTML =
        '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><polyline points="14 2 14 8 20 8"/></svg>';
    }
  }

  async function acquireWakeLock() {
    if (!('wakeLock' in navigator)) return;
    try {
      if (state.hostWakeLock) return;
      state.hostWakeLock = await navigator.wakeLock.request('screen');
      state.hostWakeLock.addEventListener('release', () => {
        state.hostWakeLock = null;
      });
    } catch (_) {}
  }

  function updateHostStats() {
    const viewerCount = Array.from(state.hostConns.values()).filter((c) => c.open).length;
    els.statViewers.textContent = String(viewerCount);
    els.statBytes.textContent = formatBytes(state.hostBytesSent);
    const mbps = state.hostBytesWindow / (1024 * 1024) / 0.5;
    els.statRate.textContent = `${mbps.toFixed(1)} MB/s`;
    state.hostBytesWindow = 0;
    els.statRequests.textContent = String(state.hostActiveStreams.size);
  }

  async function handleFileSelected(file) {
    if (!file) return;

    abortAllHostStreams();

    const info = classifyFile(file);
    state.hostFile = file;
    state.hostMeta = {
      name: file.name,
      size: file.size,
      mimeType: info.mimeType,
      kind: info.kind,
      extLabel: info.extLabel,
      lastModified: file.lastModified || 0,
    };

    renderHostKindIcon(info.kind);
    els.hostFileName.textContent = file.name;
    els.hostFileMeta.textContent = `${formatBytes(file.size)} · ${info.extLabel}`;

    els.hostDropState.classList.add('hidden');
    els.hostActiveState.classList.remove('hidden');
    setView('server');

    await acquireWakeLock();
    startHostPeer(!state.hostCode);

    // Push updated metadata immediately if a viewer is already connected
    for (const conn of state.hostConns.values()) {
      if (conn.open) sendJSON(conn, { type: 'meta-res', meta: state.hostMeta });
    }

    if (!state.hostStatsTimer) {
      state.hostStatsTimer = setInterval(updateHostStats, 500);
    }
  }

  function abortAllHostStreams() {
    for (const ctrl of state.hostActiveStreams.values()) {
      ctrl.aborted = true;
    }
    state.hostActiveStreams.clear();
  }

  function destroyHostPeer() {
    abortAllHostStreams();
    for (const conn of state.hostConns.values()) {
      try { conn.close(); } catch (_) {}
    }
    state.hostConns.clear();
    if (state.hostPeer) {
      try { state.hostPeer.destroy(); } catch (_) {}
      state.hostPeer = null;
    }
  }

  async function startHostPeer(newCode = false) {
    if (newCode || !state.hostCode) {
      state.hostCode = generateFourDigitCode();
      state.hostPeerId = codeToPeerId(state.hostCode);
    }
    if (state.hostPeer && !newCode) {
      renderHostCodeUI();
      return;
    }

    destroyHostPeer();
    setHostStatus('waiting', 'Creating 4-digit code…');
    renderHostCodeUI();

    try {
      await waitForPeerJS();
    } catch (err) {
      setHostStatus('error', err.message);
      return;
    }

    const peer = new window.Peer(state.hostPeerId, PEER_CONFIG);
    state.hostPeer = peer;

    peer.on('open', () => {
      if (state.hostPeer !== peer) return;
      renderHostCodeUI();
      setHostStatus('waiting', 'Waiting for device to join');
    });

    peer.on('connection', (conn) => {
      if (state.hostPeer !== peer) return;
      setupHostConnection(conn);
    });

    peer.on('disconnected', () => {
      if (state.hostPeer !== peer) return;
      setHostStatus('waiting', 'Reconnecting…');
      try { peer.reconnect(); } catch (_) {}
    });

    peer.on('error', (err) => {
      if (state.hostPeer !== peer) return;
      if (err && err.type === 'unavailable-id') {
        // Collision on 4-digit code — seamlessly try a fresh code
        startHostPeer(true);
        return;
      }
      setHostStatus('error', `Error: ${err?.message || err?.type || 'connection failed'}`);
    });
  }

  function renderHostCodeUI() {
    if (!state.hostCode) return;
    els.hostPeerCode.textContent = state.hostCode;
    els.hostQrBox.innerHTML = QRGen.toSVG(getShareUrl(state.hostCode));
  }

  function sendJSON(conn, obj) {
    if (!conn || !conn.open) return;
    try {
      conn.send(JSON.stringify(obj));
    } catch (_) {}
  }

  function setupHostConnection(conn) {
    const connKey = `${conn.peer}_${Math.random().toString(36).slice(2, 6)}`;
    state.hostConns.set(connKey, conn);

    conn.on('open', () => {
      const dc = conn.dataChannel;
      if (dc) {
        try {
          dc.binaryType = 'arraybuffer';
          dc.bufferedAmountLowThreshold = BUFFER_LOW_THRESHOLD;
        } catch (_) {}
      }
      const count = Array.from(state.hostConns.values()).filter((c) => c.open).length;
      setHostStatus('connected', `Connected · ${count} viewer${count === 1 ? '' : 's'}`);
      if (state.hostMeta) {
        sendJSON(conn, { type: 'meta-res', meta: state.hostMeta });
      }
    });

    conn.on('data', (raw) => {
      if (typeof raw !== 'string') return;
      let msg;
      try { msg = JSON.parse(raw); } catch (_) { return; }

      if (msg.type === 'meta-req') {
        if (state.hostMeta) {
          sendJSON(conn, { type: 'meta-res', meta: state.hostMeta });
        } else {
          sendJSON(conn, { type: 'meta-res', error: 'No file selected on server.' });
        }
      } else if (msg.type === 'range-req') {
        streamRangeToViewer(conn, connKey, msg.reqId, Number(msg.start), Number(msg.end));
      } else if (msg.type === 'abort') {
        const ctrl = state.hostActiveStreams.get(`${connKey}:${msg.reqId}`);
        if (ctrl) ctrl.aborted = true;
      } else if (msg.type === 'ping') {
        sendJSON(conn, { type: 'pong', ts: msg.ts });
      }
    });

    const handleClose = () => {
      for (const [key, ctrl] of state.hostActiveStreams.entries()) {
        if (key.startsWith(`${connKey}:`)) {
          ctrl.aborted = true;
          state.hostActiveStreams.delete(key);
        }
      }
      state.hostConns.delete(connKey);
      const count = Array.from(state.hostConns.values()).filter((c) => c.open).length;
      if (count > 0) {
        setHostStatus('connected', `Connected · ${count} viewer${count === 1 ? '' : 's'}`);
      } else if (state.hostFile) {
        setHostStatus('waiting', 'Viewer left · Waiting to join');
      }
    };

    conn.on('close', handleClose);
    conn.on('error', handleClose);
  }

  function waitForBackpressure(dc, ctrl) {
    if (!dc || dc.bufferedAmount <= BUFFER_HIGH_WATER) return Promise.resolve();
    return new Promise((resolve) => {
      let settled = false;
      let timer = null;
      const done = () => {
        if (settled) return;
        settled = true;
        if (timer) clearInterval(timer);
        try { dc.removeEventListener('bufferedamountlow', done); } catch (_) {}
        resolve();
      };
      try { dc.addEventListener('bufferedamountlow', done, { once: true }); } catch (_) {}
      timer = setInterval(() => {
        if (ctrl.aborted || dc.readyState !== 'open' || dc.bufferedAmount <= BUFFER_LOW_THRESHOLD) {
          done();
        }
      }, 25);
    });
  }

  async function streamRangeToViewer(conn, connKey, reqId, start, end) {
    const file = state.hostFile;
    if (!file || !conn.open) return;

    const streamKey = `${connKey}:${reqId}`;
    const ctrl = { aborted: false };
    state.hostActiveStreams.set(streamKey, ctrl);

    const dc = conn.dataChannel;
    const safeStart = Math.max(0, Math.floor(start));
    const safeEnd = Math.min(file.size - 1, Math.floor(end));

    if (!Number.isFinite(safeStart) || !Number.isFinite(safeEnd) || safeStart > safeEnd) {
      state.hostActiveStreams.delete(streamKey);
      sendJSON(conn, { type: 'range-err', reqId, message: 'Invalid byte range' });
      return;
    }

    try {
      let pos = safeStart;
      while (pos <= safeEnd) {
        if (ctrl.aborted || !conn.open) break;

        if (dc && dc.bufferedAmount > BUFFER_HIGH_WATER) {
          await waitForBackpressure(dc, ctrl);
          if (ctrl.aborted || !conn.open) break;
        }

        const chunkEnd = Math.min(pos + CHUNK_SIZE, safeEnd + 1);
        const sliceBuf = await file.slice(pos, chunkEnd).arrayBuffer();
        if (ctrl.aborted || !conn.open) break;

        const isLast = chunkEnd > safeEnd;
        const packet = packChunk(reqId, pos, isLast, sliceBuf);

        // Retry once cleanly if the send queue hits a transient spike
        try {
          conn.send(packet);
        } catch (_) {
          await waitForBackpressure(dc, ctrl);
          if (ctrl.aborted || !conn.open) break;
          conn.send(packet);
        }

        state.hostBytesSent += sliceBuf.byteLength;
        state.hostBytesWindow += sliceBuf.byteLength;
        pos = chunkEnd;
      }

      if (!ctrl.aborted && conn.open) {
        sendJSON(conn, { type: 'range-done', reqId });
      }
    } catch (err) {
      if (!ctrl.aborted && conn.open) {
        sendJSON(conn, { type: 'range-err', reqId, message: String(err?.message || 'Read error') });
      }
    } finally {
      state.hostActiveStreams.delete(streamKey);
    }
  }

  // ---------------------------------------------------------------------------
  // Service Worker Bridge (Viewer / Device B)
  // ---------------------------------------------------------------------------
  async function ensureServiceWorker() {
    if (!('serviceWorker' in navigator)) {
      throw new Error('Service Workers are required for streaming. Open over HTTPS in Chrome, Safari, Edge, or Firefox.');
    }
    if (state.swReadyPromise) return state.swReadyPromise;

    state.swReadyPromise = (async () => {
      const reg = await navigator.serviceWorker.register('./sw.js', { scope: './' });
      await navigator.serviceWorker.ready;

      if (!navigator.serviceWorker.controller) {
        await new Promise((resolve) => {
          const timer = setTimeout(resolve, 4000);
          navigator.serviceWorker.addEventListener(
            'controllerchange',
            () => {
              clearTimeout(timer);
              resolve();
            },
            { once: true }
          );
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
        });
      }

      navigator.serviceWorker.addEventListener('message', handleSWMessage);

      if (!state.swPingTimer) {
        state.swPingTimer = setInterval(() => {
          const ctrl = navigator.serviceWorker.controller;
          if (!ctrl) return;
          const ch = new MessageChannel();
          ctrl.postMessage({ type: 'SW_PING' }, [ch.port2]);
        }, 20000);
      }

      return reg;
    })();

    return state.swReadyPromise;
  }

  function handleSWMessage(event) {
    const msg = event.data;
    if (!msg) return;

    if (msg.type === 'SW_GET_META') {
      const port = event.ports && event.ports[0];
      if (!port) return;
      if (state.viewerMeta) {
        port.postMessage(state.viewerMeta);
      } else {
        const waiter = { port, timer: null };
        waiter.timer = setTimeout(() => {
          const idx = state.viewerMetaWaiters.indexOf(waiter);
          if (idx >= 0) state.viewerMetaWaiters.splice(idx, 1);
          try { port.postMessage({ error: 'Timed out waiting for server' }); } catch (_) {}
          port.close();
        }, 20000);
        state.viewerMetaWaiters.push(waiter);
      }
      return;
    }

    if (msg.type === 'SW_STREAM_START') {
      const port = event.ports && event.ports[0];
      if (!port) return;
      const { reqId, start, end } = msg;

      if (!state.viewerConn || !state.viewerConn.open) {
        try { port.postMessage({ type: 'error', message: 'Connection lost' }); } catch (_) {}
        port.close();
        return;
      }

      state.viewerStreams.set(reqId, { port });
      port.onmessage = (pe) => {
        if (pe.data && pe.data.type === 'cancel') cancelViewerStream(reqId);
      };

      sendJSON(state.viewerConn, { type: 'range-req', reqId, start, end });
      return;
    }

    if (msg.type === 'SW_STREAM_CANCEL') {
      cancelViewerStream(msg.reqId);
    }
  }

  function cancelViewerStream(reqId) {
    const entry = state.viewerStreams.get(reqId);
    if (!entry) return;
    state.viewerStreams.delete(reqId);
    try { entry.port.close(); } catch (_) {}
    if (state.viewerConn && state.viewerConn.open) {
      sendJSON(state.viewerConn, { type: 'abort', reqId });
    }
  }

  function abortAllViewerStreams(reason) {
    for (const [reqId, entry] of state.viewerStreams.entries()) {
      try {
        if (reason) entry.port.postMessage({ type: 'error', message: reason });
        entry.port.close();
      } catch (_) {}
      state.viewerStreams.delete(reqId);
    }
  }

  function resolveMetaWaiters(payload) {
    while (state.viewerMetaWaiters.length > 0) {
      const w = state.viewerMetaWaiters.shift();
      clearTimeout(w.timer);
      try { w.port.postMessage(payload); } catch (_) {}
      try { w.port.close(); } catch (_) {}
    }
  }

  // ---------------------------------------------------------------------------
  // Viewer (Device B) Connection & Reconnect
  // ---------------------------------------------------------------------------
  function setViewerStatus(dotState, text) {
    els.viewerLiveDot.dataset.state = dotState;
    els.viewerConnText.textContent = text;
  }

  function showSpinner(text, showRetry = false, showDownload = false) {
    els.playerSpinnerText.textContent = text;
    els.spinnerRing.classList.toggle('hidden', showRetry || showDownload);
    els.btnViewerRetry.classList.toggle('hidden', !showRetry);
    els.btnViewerFallbackDl.classList.toggle('hidden', !showDownload);
    els.playerSpinner.classList.remove('hidden');
  }

  function hideSpinner() {
    els.playerSpinner.classList.add('hidden');
  }

  function triggerDirectDownload() {
    if (!state.viewerStreamUrl) return;
    const dlUrl = `${state.viewerStreamUrl}?download=1`;
    const a = document.createElement('a');
    a.href = dlUrl;
    a.download = state.viewerMeta?.name || 'download';
    document.body.appendChild(a);
    a.click();
    a.remove();
    showToast('Starting direct download…');
  }

  async function startViewerSession(code) {
    state.viewerIntentionalClose = false;
    state.viewerCode = code;
    state.viewerTargetId = codeToPeerId(code);
    state.viewerMeta = null;
    state.viewerStreamUrl = '';
    state.viewerHasLoadedSrc = false;
    state.viewerResumeDismissed = false;
    state.viewerReconnectAttempts = 0;

    setView('viewer');
    resetPlayerUI();
    setViewerStatus('waiting', `Connecting to code ${code}…`);
    showSpinner(`Connecting to ${code}…`);

    try {
      await Promise.all([ensureServiceWorker(), waitForPeerJS()]);
    } catch (err) {
      setViewerStatus('error', err.message);
      showSpinner(err.message, true, false);
      return;
    }

    if (!navigator.serviceWorker.controller) {
      const reloadedKey = 'reelbeam_sw_reloaded';
      if (!sessionStorage.getItem(reloadedKey)) {
        sessionStorage.setItem(reloadedKey, '1');
        const url = new URL(window.location.href);
        url.searchParams.set('code', code);
        window.location.replace(url.toString());
        return;
      }
      sessionStorage.removeItem(reloadedKey);
    }

    connectToHost();
  }

  function connectToHost() {
    if (state.viewerIntentionalClose || !state.viewerTargetId) return;

    clearTimeout(state.viewerReconnectTimer);
    if (state.viewerConn) {
      try { state.viewerConn.close(); } catch (_) {}
      state.viewerConn = null;
    }
    if (state.viewerPeer) {
      try { state.viewerPeer.destroy(); } catch (_) {}
      state.viewerPeer = null;
    }

    const attempt = state.viewerReconnectAttempts;
    const statusText = attempt > 0 ? `Reconnecting (${attempt})…` : `Connecting to ${state.viewerCode}…`;
    setViewerStatus('waiting', statusText);
    showSpinner(statusText);

    const peer = new window.Peer(PEER_CONFIG);
    state.viewerPeer = peer;

    peer.on('open', () => {
      if (state.viewerPeer !== peer) return;
      const conn = peer.connect(state.viewerTargetId, {
        reliable: true,
        serialization: 'raw',
      });
      state.viewerConn = conn;

      const connTimeout = setTimeout(() => {
        if (!conn.open && state.viewerConn === conn) {
          scheduleReconnect(`Code ${state.viewerCode} did not respond. Keep the Server tab open.`);
        }
      }, 15000);

      conn.on('open', () => {
        clearTimeout(connTimeout);
        if (state.viewerConn !== conn) return;

        const dc = conn.dataChannel;
        if (dc) {
          try { dc.binaryType = 'arraybuffer'; } catch (_) {}
        }

        state.viewerReconnectAttempts = 0;
        setViewerStatus('connected', `Connected · Code ${state.viewerCode}`);
        sendJSON(conn, { type: 'meta-req' });
      });

      conn.on('data', handleViewerData);

      conn.on('close', () => {
        clearTimeout(connTimeout);
        if (state.viewerIntentionalClose || state.viewerConn !== conn) return;
        abortAllViewerStreams('Connection lost');
        scheduleReconnect('Connection dropped. Reconnecting…');
      });

      conn.on('error', () => {
        clearTimeout(connTimeout);
        if (state.viewerIntentionalClose || state.viewerConn !== conn) return;
        abortAllViewerStreams('Connection error');
        scheduleReconnect('Connection error. Retrying…');
      });
    });

    peer.on('error', (err) => {
      if (state.viewerIntentionalClose || state.viewerPeer !== peer) return;
      const msg =
        err?.type === 'peer-unavailable'
          ? `No server found for code ${state.viewerCode}. Check the code and keep Server open.`
          : `Error: ${err?.message || err?.type || 'connection failed'}`;
      scheduleReconnect(msg);
    });
  }

  function scheduleReconnect(message) {
    if (state.viewerIntentionalClose) return;
    state.viewerReconnectAttempts++;
    setViewerStatus('error', message);

    if (state.viewerReconnectAttempts > 6) {
      showSpinner(message, true, Boolean(state.viewerStreamUrl));
      return;
    }

    const delay = Math.min(8000, 1000 * Math.pow(1.6, state.viewerReconnectAttempts - 1));
    showSpinner(message, true, false);
    clearTimeout(state.viewerReconnectTimer);
    state.viewerReconnectTimer = setTimeout(connectToHost, delay);
  }

  async function handleViewerData(raw) {
    if (typeof raw === 'string') {
      let msg;
      try { msg = JSON.parse(raw); } catch (_) { return; }

      if (msg.type === 'meta-res') {
        if (msg.error) {
          resolveMetaWaiters({ error: msg.error });
          setViewerStatus('error', msg.error);
          showSpinner(msg.error, true, false);
          return;
        }
        onHostMetaReceived(msg.meta);
      } else if (msg.type === 'range-done') {
        const entry = state.viewerStreams.get(msg.reqId);
        if (entry) {
          state.viewerStreams.delete(msg.reqId);
          try { entry.port.postMessage({ type: 'done' }); } catch (_) {}
          try { entry.port.close(); } catch (_) {}
        }
      } else if (msg.type === 'range-err') {
        const entry = state.viewerStreams.get(msg.reqId);
        if (entry) {
          state.viewerStreams.delete(msg.reqId);
          try { entry.port.postMessage({ type: 'error', message: msg.message || 'Range error' }); } catch (_) {}
          try { entry.port.close(); } catch (_) {}
        }
      }
      return;
    }

    let buf = raw;
    if (raw instanceof Blob) {
      buf = await raw.arrayBuffer();
    } else if (ArrayBuffer.isView(raw)) {
      buf = raw.buffer.slice(raw.byteOffset, raw.byteOffset + raw.byteLength);
    }
    if (!(buf instanceof ArrayBuffer) || buf.byteLength < HEADER_SIZE) return;

    const { reqId, data } = unpackChunk(buf);
    const entry = state.viewerStreams.get(reqId);
    if (!entry) return;

    try {
      entry.port.postMessage({ type: 'chunk', data }, [data]);
    } catch (_) {
      cancelViewerStream(reqId);
    }
  }

  function onHostMetaReceived(meta) {
    state.viewerMeta = meta;
    resolveMetaWaiters(meta);

    const extLabel = meta.extLabel || 'FILE';
    const summary = `${formatBytes(meta.size)} · ${extLabel}`;
    els.viewerTitle.textContent = meta.name || 'Stream';
    els.viewerSubtitle.textContent = summary;
    els.viewerBottomTitle.textContent = meta.name || 'Stream';
    els.viewerBottomSubtitle.textContent = summary;
    els.viewerFileDetails.textContent = `${meta.name} · ${summary}`;

    const token = `${meta.size}-${meta.lastModified || 0}`;
    const safeName = encodeURIComponent(meta.name || 'media');
    state.viewerStreamUrl = `${STREAM_PREFIX}${encodeURIComponent(state.viewerTargetId)}/${token}-${safeName}`;

    const isAudio = meta.kind === 'audio';
    const isFile = meta.kind === 'file';

    els.audioStage.classList.toggle('hidden', !isAudio);
    els.fileStage.classList.toggle('hidden', !isFile);
    els.videoEl.classList.toggle('hidden', isAudio || isFile);

    if (isAudio) {
      els.audioTitle.textContent = meta.name;
      els.audioMeta.textContent = summary;
      els.btnPip.classList.add('hidden');
      els.btnFullscreen.classList.add('hidden');
    } else {
      els.btnFullscreen.classList.remove('hidden');
      if (document.pictureInPictureEnabled || els.videoEl.webkitSetPresentationMode) {
        els.btnPip.classList.remove('hidden');
      }
    }

    if (isFile) {
      els.fileStageName.textContent = meta.name;
      els.fileStageMeta.textContent = `${summary} · Ready to download directly`;
      hideSpinner();
      return;
    }

    if (!state.viewerHasLoadedSrc) {
      state.viewerHasLoadedSrc = true;
      showSpinner('Loading stream…');
      els.videoEl.src = state.viewerStreamUrl;
      els.videoEl.load();
    } else if (state.viewerLastTime > 1) {
      showSpinner('Resuming playback…');
      const resumeAt = state.viewerLastTime;
      const wasPlaying = !els.videoEl.paused;
      els.videoEl.src = state.viewerStreamUrl;
      els.videoEl.load();
      els.videoEl.addEventListener(
        'loadedmetadata',
        () => {
          els.videoEl.currentTime = Math.min(resumeAt, Math.max(0, els.videoEl.duration - 1));
          if (wasPlaying) els.videoEl.play().catch(() => {});
          hideSpinner();
        },
        { once: true }
      );
    }
  }

  function leaveViewerSession() {
    state.viewerIntentionalClose = true;
    clearTimeout(state.viewerReconnectTimer);
    clearInterval(state.viewerSaveTimer);
    state.viewerSaveTimer = null;
    abortAllViewerStreams('Left stream');
    if (state.viewerConn) {
      try { state.viewerConn.close(); } catch (_) {}
      state.viewerConn = null;
    }
    if (state.viewerPeer) {
      try { state.viewerPeer.destroy(); } catch (_) {}
      state.viewerPeer = null;
    }
    els.videoEl.pause();
    els.videoEl.removeAttribute('src');
    els.videoEl.load();
    els.resumeBanner.classList.add('hidden');
    hideSpinner();

    const url = new URL(window.location.href);
    url.searchParams.delete('code');
    url.searchParams.delete('peer');
    window.history.replaceState({}, '', url.toString());
    setView('home');
  }

  // ---------------------------------------------------------------------------
  // Resume Playback (localStorage)
  // ---------------------------------------------------------------------------
  function getResumeKey() {
    if (!state.viewerMeta) return null;
    return `${RESUME_PREFIX}${state.viewerMeta.name}_${state.viewerMeta.size}_${state.viewerMeta.lastModified || 0}`;
  }

  function savePlaybackPosition() {
    const key = getResumeKey();
    const v = els.videoEl;
    if (!key || !Number.isFinite(v.duration) || v.duration <= 0) return;
    if (v.currentTime > 5 && v.currentTime < v.duration * 0.96) {
      try {
        localStorage.setItem(key, JSON.stringify({ t: v.currentTime, d: v.duration, u: Date.now() }));
      } catch (_) {}
    } else if (v.currentTime >= v.duration * 0.96) {
      try { localStorage.removeItem(key); } catch (_) {}
    }
  }

  function checkResumeCandidate() {
    if (state.viewerResumeDismissed) return;
    const key = getResumeKey();
    const v = els.videoEl;
    if (!key || !Number.isFinite(v.duration) || v.duration <= 30) return;
    try {
      const saved = JSON.parse(localStorage.getItem(key) || 'null');
      if (saved && saved.t > 10 && saved.t < v.duration * 0.95) {
        state.viewerResumeCandidate = saved.t;
        els.resumeText.textContent = `Resume from ${formatTime(saved.t)}?`;
        els.resumeBanner.classList.remove('hidden');
      }
    } catch (_) {}
  }

  // ---------------------------------------------------------------------------
  // Subtitles & Lyrics (.srt / .vtt / .lrc -> cues)
  // ---------------------------------------------------------------------------
  function convertSrtToVtt(raw) {
    let text = String(raw || '')
      .replace(/^\uFEFF/, '')
      .replace(/\r\n/g, '\n')
      .replace(/\r/g, '\n');

    if (/^WEBVTT/i.test(text.trimStart())) return text;

    text = text.replace(
      /(\d{1,2}:\d{2}:\d{2}),(\d{3})\s*-->\s*(\d{1,2}:\d{2}:\d{2}),(\d{3})/g,
      '$1.$2 --> $3.$4'
    );
    return `WEBVTT\n\n${text.trim()}\n`;
  }

  function parseLrcCues(raw) {
    const lines = String(raw || '').replace(/^\uFEFF/, '').split(/\r?\n/);
    const entries = [];
    for (const line of lines) {
      const match = /^\[(\d{1,2}):(\d{2})(?:[.:](\d{1,3}))?\](.*)$/.exec(line.trim());
      if (!match) continue;
      const mins = Number(match[1]);
      const secs = Number(match[2]);
      const frac = match[3] ? Number(`0.${match[3]}`) : 0;
      const text = match[4].trim();
      if (text) entries.push({ start: mins * 60 + secs + frac, text });
    }
    entries.sort((a, b) => a.start - b.start);
    return entries.map((e, i) => ({
      start: e.start,
      end: i + 1 < entries.length ? entries[i + 1].start : e.start + 5,
      text: e.text,
    }));
  }

  function parseVttTimestamp(ts) {
    const parts = ts.trim().split(' ')[0].replace(',', '.').split(':');
    if (parts.length === 3) return Number(parts[0]) * 3600 + Number(parts[1]) * 60 + Number(parts[2]);
    if (parts.length === 2) return Number(parts[0]) * 60 + Number(parts[1]);
    return NaN;
  }

  function parseVttCues(vttText) {
    const lines = String(vttText || '').replace(/^\uFEFF/, '').replace(/\r\n/g, '\n').replace(/\r/g, '\n').split('\n');
    const cues = [];
    let i = 0;

    while (i < lines.length) {
      const line = lines[i].trim();
      if (!line || line.startsWith('WEBVTT') || line.startsWith('NOTE') || line.startsWith('STYLE')) {
        i++;
        continue;
      }
      let timingLine = line;
      if (!timingLine.includes('-->') && i + 1 < lines.length && lines[i + 1].includes('-->')) {
        i++;
        timingLine = lines[i].trim();
      }
      if (!timingLine.includes('-->')) {
        i++;
        continue;
      }

      const [rawStart, rawEnd] = timingLine.split('-->');
      const start = parseVttTimestamp(rawStart);
      const end = parseVttTimestamp(rawEnd);
      i++;

      const textLines = [];
      while (i < lines.length && lines[i].trim() !== '') {
        const cleaned = lines[i].replace(/<[^>]+>/g, '').replace(/\{[^}]+\}/g, '').trim();
        if (cleaned) textLines.push(cleaned);
        i++;
      }
      if (Number.isFinite(start) && Number.isFinite(end) && end > start && textLines.length > 0) {
        cues.push({ start, end, text: textLines.join('\n') });
      }
    }
    return cues;
  }

  function renderActiveSubtitle() {
    if (!state.subEnabled || state.subCues.length === 0) {
      els.subtitleText.textContent = '';
      return;
    }
    const t = els.videoEl.currentTime - state.subOffset;
    let out = '';
    for (let i = 0; i < state.subCues.length; i++) {
      const cue = state.subCues[i];
      if (t >= cue.start && t <= cue.end) out = out ? `${out}\n${cue.text}` : cue.text;
      else if (cue.start > t) break;
    }
    els.subtitleText.textContent = out;
  }

  function applySubSize(size) {
    state.subSize = size;
    els.subtitleText.dataset.size = size;
    els.subSizeBtns.forEach((btn) => btn.classList.toggle('is-active', btn.dataset.subSize === size));
    try { localStorage.setItem(SUB_SIZE_KEY, size); } catch (_) {}
  }

  function hasNativeCaptionShowing() {
    const tracks = els.videoEl.textTracks;
    if (!tracks) return false;
    for (let i = 0; i < tracks.length; i++) {
      if ((tracks[i].kind === 'captions' || tracks[i].kind === 'subtitles') && tracks[i].mode === 'showing') return true;
    }
    return false;
  }

  function updateSubControlsUI() {
    const hasSubs = state.subCues.length > 0;
    els.btnSubToggle.disabled = !hasSubs;
    els.btnSubToggle.textContent = state.subEnabled ? 'On' : 'Off';
    els.btnSubToggle.classList.toggle('is-active', state.subEnabled);
    els.btnSubtitles.classList.toggle('is-active', state.subEnabled || hasNativeCaptionShowing());
    els.btnSubClear.classList.toggle('hidden', !hasSubs);
    els.subFileLabel.textContent = hasSubs
      ? `${state.subFileName} (${state.subCues.length} cues)`
      : 'No subtitle file loaded';
    els.subOffsetVal.textContent = `${state.subOffset >= 0 ? '' : '−'}${Math.abs(state.subOffset).toFixed(1)}s`;
    renderActiveSubtitle();
  }

  function appendTrackOption(container, label, isActive, onSelect) {
    const option = document.createElement('button');
    option.type = 'button';
    option.className = `menu-item${isActive ? ' is-active' : ''}`;
    option.setAttribute('role', 'menuitemradio');
    option.setAttribute('aria-checked', String(isActive));
    option.textContent = label;
    option.addEventListener('click', (event) => {
      event.stopPropagation();
      onSelect();
    });
    container.append(option);
  }

  function getTrackLabel(track, index, fallback) {
    return track.label || track.language || `${fallback} ${index + 1}`;
  }

  function disableNativeCaptions() {
    const tracks = els.videoEl.textTracks;
    if (!tracks) return;
    for (let i = 0; i < tracks.length; i++) {
      if (tracks[i].kind === 'captions' || tracks[i].kind === 'subtitles') tracks[i].mode = 'disabled';
    }
  }

  function updateTrackOptions() {
    const video = els.videoEl;
    const audioTracks = video.audioTracks;
    els.audioTrackOptions.replaceChildren();
    if (!audioTracks) {
      const message = document.createElement('p');
      message.className = 'popover-meta';
      message.textContent = 'Audio track switching is not supported by this browser.';
      els.audioTrackOptions.append(message);
    } else if (audioTracks.length === 0) {
      const message = document.createElement('p');
      message.className = 'popover-meta';
      message.textContent = 'No embedded audio tracks found.';
      els.audioTrackOptions.append(message);
    } else {
      for (let i = 0; i < audioTracks.length; i++) {
        const track = audioTracks[i];
        appendTrackOption(els.audioTrackOptions, getTrackLabel(track, i, 'Audio'), track.enabled, () => {
          for (let j = 0; j < audioTracks.length; j++) audioTracks[j].enabled = j === i;
          updateTrackOptions();
          closeAllMenus();
          revealControls(true);
        });
      }
    }

    const textTracks = video.textTracks;
    els.captionTrackOptions.replaceChildren();
    let captionCount = 0;
    if (textTracks) {
      for (let i = 0; i < textTracks.length; i++) {
        const track = textTracks[i];
        if (track.kind !== 'captions' && track.kind !== 'subtitles') continue;
        const index = i;
        captionCount++;
        appendTrackOption(
          els.captionTrackOptions,
          getTrackLabel(track, captionCount - 1, 'Caption'),
          track.mode === 'showing',
          () => {
            for (let j = 0; j < textTracks.length; j++) textTracks[j].mode = j === index ? 'showing' : 'disabled';
            state.subEnabled = false;
            updateSubControlsUI();
            updateTrackOptions();
            revealControls(false);
          }
        );
      }
    }
    if (captionCount === 0) {
      const message = document.createElement('p');
      message.className = 'popover-meta';
      message.textContent = 'No embedded captions found.';
      els.captionTrackOptions.append(message);
    } else {
      const nativeCaptionShowing = hasNativeCaptionShowing();
      els.btnSubtitles.classList.toggle('is-active', state.subEnabled || nativeCaptionShowing);
      appendTrackOption(els.captionTrackOptions, 'Off', !nativeCaptionShowing, () => {
        for (let i = 0; i < textTracks.length; i++) {
          if (textTracks[i].kind === 'captions' || textTracks[i].kind === 'subtitles') textTracks[i].mode = 'disabled';
        }
        updateTrackOptions();
        revealControls(false);
      });
    }
    if (captionCount === 0) els.btnSubtitles.classList.toggle('is-active', state.subEnabled);
  }

  // ---------------------------------------------------------------------------
  // Player Controls UI
  // ---------------------------------------------------------------------------
  function resetPlayerUI() {
    els.viewerTitle.textContent = 'Connecting…';
    els.viewerSubtitle.textContent = 'Direct peer-to-peer';
    els.viewerBottomTitle.textContent = 'Connecting…';
    els.viewerBottomSubtitle.textContent = 'Direct peer-to-peer';
    els.seekPlayed.style.width = '0%';
    els.seekThumb.style.left = '0%';
    els.seekBufferedLayer.innerHTML = '';
    els.timeDisplay.textContent = '0:00 / 0:00';
    els.resumeBanner.classList.add('hidden');
    els.subtitleText.textContent = '';
    els.audioStage.classList.add('hidden');
    els.fileStage.classList.add('hidden');
    els.videoEl.classList.remove('hidden');
    state.isLocked = false;
    els.playerShell.classList.remove('is-locked', 'controls-hidden');
    els.lockOverlay.classList.add('hidden');
    updatePlayIcons();
  }

  function updatePlayIcons() {
    const paused = els.videoEl.paused;
    document.querySelectorAll('.icon-play').forEach((el) => el.classList.toggle('hidden', !paused));
    document.querySelectorAll('.icon-pause').forEach((el) => el.classList.toggle('hidden', paused));
    els.btnCenterPlay.setAttribute('aria-label', paused ? 'Play' : 'Pause');
  }

  function updateMuteIcons() {
    const muted = els.videoEl.muted || els.videoEl.volume === 0;
    document.querySelectorAll('.icon-vol-on').forEach((el) => el.classList.toggle('hidden', muted));
    document.querySelectorAll('.icon-vol-off').forEach((el) => el.classList.toggle('hidden', !muted));
    els.volumeSlider.value = muted ? '0' : String(els.videoEl.volume);
    els.btnMute.setAttribute('aria-label', muted ? 'Unmute' : 'Mute');
  }

  function updateBufferedBar() {
    const v = els.videoEl;
    const dur = v.duration;
    if (!Number.isFinite(dur) || dur <= 0) {
      els.seekBufferedLayer.innerHTML = '';
      return;
    }
    let html = '';
    for (let i = 0; i < v.buffered.length; i++) {
      const startPct = (v.buffered.start(i) / dur) * 100;
      const widthPct = ((v.buffered.end(i) - v.buffered.start(i)) / dur) * 100;
      html += `<div class="seek-buffer-seg" style="left:${startPct.toFixed(2)}%;width:${widthPct.toFixed(2)}%"></div>`;
    }
    els.seekBufferedLayer.innerHTML = html;
  }

  function updateTimeUI() {
    const v = els.videoEl;
    const dur = Number.isFinite(v.duration) ? v.duration : 0;
    const cur = v.currentTime || 0;
    state.viewerLastTime = cur;

    if (!state.isScrubbing && dur > 0) {
      const pct = Math.max(0, Math.min(100, (cur / dur) * 100));
      els.seekPlayed.style.width = `${pct}%`;
      els.seekThumb.style.left = `${pct}%`;
      els.seekWrap.setAttribute('aria-valuenow', String(Math.round(pct)));
    }
    els.timeDisplay.textContent = `${formatTime(cur)} / ${formatTime(dur)}`;
    renderActiveSubtitle();
  }

  function togglePlay() {
    const v = els.videoEl;
    if (!v.src) return;
    if (v.paused) v.play().catch(() => {});
    else v.pause();
    revealControls();
  }

  function skipBy(seconds) {
    const v = els.videoEl;
    if (!Number.isFinite(v.duration) || v.duration <= 0) return;
    v.currentTime = Math.max(0, Math.min(v.duration, v.currentTime + seconds));
    updateTimeUI();
    revealControls();
  }

  function showSkipRipple(side, delta) {
    state.skipAccum[side] += Math.abs(delta);
    const ripple = side === 'left' ? els.rippleLeft : els.rippleRight;
    const label = side === 'left' ? els.rippleLeftLabel : els.rippleRightLabel;
    label.textContent = `${side === 'left' ? '-' : '+'}${state.skipAccum[side]}s`;
    ripple.classList.add('is-visible');

    clearTimeout(state.skipRippleTimer[side]);
    state.skipRippleTimer[side] = setTimeout(() => {
      ripple.classList.remove('is-visible');
      state.skipAccum[side] = 0;
    }, 650);
  }

  function isAnyMenuOpen() {
    return !els.menuSubtitles.classList.contains('hidden')
      || !els.menuSpeed.classList.contains('hidden')
      || !els.menuAudioTracks.classList.contains('hidden');
  }

  function closeAllMenus() {
    els.menuSubtitles.classList.add('hidden');
    els.menuSpeed.classList.add('hidden');
    els.menuAudioTracks.classList.add('hidden');
    els.btnSubtitles.setAttribute('aria-expanded', 'false');
    els.btnSpeed.setAttribute('aria-expanded', 'false');
    els.btnAudioTracks.setAttribute('aria-expanded', 'false');
  }

  function revealControls(autoHide = true) {
    if (state.isLocked) {
      els.lockOverlay.classList.add('show-unlock');
      clearTimeout(state.unlockHideTimer);
      state.unlockHideTimer = setTimeout(() => els.lockOverlay.classList.remove('show-unlock'), 2400);
      return;
    }

    els.playerShell.classList.remove('controls-hidden');
    clearTimeout(state.controlsHideTimer);
    if (autoHide && !els.videoEl.paused && !isAnyMenuOpen() && !state.isScrubbing && state.viewerMeta?.kind === 'video') {
      state.controlsHideTimer = setTimeout(() => {
        if (!els.videoEl.paused && !isAnyMenuOpen() && !state.isScrubbing) {
          els.playerShell.classList.add('controls-hidden');
        }
      }, 5000);
    }
  }

  function toggleFullscreen() {
    const shell = els.playerShell;
    const v = els.videoEl;
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    if (isFs) {
      if (document.exitFullscreen) document.exitFullscreen().catch(() => {});
      else if (document.webkitExitFullscreen) document.webkitExitFullscreen();
    } else if (shell.requestFullscreen) {
      shell.requestFullscreen().catch(() => {
        if (v.webkitEnterFullscreen) v.webkitEnterFullscreen();
      });
    } else if (shell.webkitRequestFullscreen) {
      shell.webkitRequestFullscreen();
    } else if (v.webkitEnterFullscreen) {
      v.webkitEnterFullscreen();
    }
  }

  function updateFullscreenIcons() {
    const isFs = Boolean(document.fullscreenElement || document.webkitFullscreenElement);
    document.querySelectorAll('.icon-fs-enter').forEach((el) => el.classList.toggle('hidden', isFs));
    document.querySelectorAll('.icon-fs-exit').forEach((el) => el.classList.toggle('hidden', !isFs));
  }

  async function togglePiP() {
    const v = els.videoEl;
    try {
      if (document.pictureInPictureElement) await document.exitPictureInPicture();
      else if (v.requestPictureInPicture) await v.requestPictureInPicture();
      else if (v.webkitSetPresentationMode) {
        v.webkitSetPresentationMode(v.webkitPresentationMode === 'picture-in-picture' ? 'inline' : 'picture-in-picture');
      }
    } catch (_) {
      showToast('Picture-in-Picture is not available');
    }
  }

  function setScreenLocked(locked) {
    state.isLocked = locked;
    els.playerShell.classList.toggle('is-locked', locked);
    els.lockOverlay.classList.toggle('hidden', !locked);
    if (locked) {
      closeAllMenus();
      els.lockOverlay.classList.add('show-unlock');
      clearTimeout(state.unlockHideTimer);
      state.unlockHideTimer = setTimeout(() => els.lockOverlay.classList.remove('show-unlock'), 2200);
      showToast('Controls locked');
    } else {
      revealControls(true);
      showToast('Controls unlocked');
    }
  }

  // ---------------------------------------------------------------------------
  // 4-Digit PIN Input Logic
  // ---------------------------------------------------------------------------
  function getPinValue() {
    return els.pinBoxes.map((b) => b.value.replace(/\D/g, '')).join('');
  }

  function setPinValue(digits) {
    const clean = String(digits || '').replace(/\D/g, '').slice(0, 4);
    els.pinBoxes.forEach((box, idx) => {
      box.value = clean[idx] || '';
      box.classList.toggle('is-filled', Boolean(clean[idx]));
    });
  }

  function submitJoinCode() {
    const code = getPinValue();
    if (!/^\d{4}$/.test(code)) {
      els.joinError.textContent = 'Enter all 4 digits to play.';
      els.joinError.classList.remove('hidden');
      const firstEmpty = els.pinBoxes.find((b) => !b.value);
      if (firstEmpty) firstEmpty.focus();
      return;
    }
    els.joinError.classList.add('hidden');
    const url = new URL(window.location.href);
    url.searchParams.set('code', code);
    window.history.replaceState({}, '', url.toString());
    startViewerSession(code);
  }

  // ---------------------------------------------------------------------------
  // Event Wiring
  // ---------------------------------------------------------------------------
  function initEvents() {
    // Home, Back & Bottom Navigation
    const goBack = () => {
      if (state.mode === 'viewer') leaveViewerSession();
      else if (state.mode === 'about') setView('settings');
      else setView('home');
    };
    els.navBrand.addEventListener('click', (e) => {
      e.preventDefault();
      if (state.mode === 'viewer') leaveViewerSession();
      else setView('home');
    });
    els.btnTopBack.addEventListener('click', goBack);

    els.homeBtnServer.addEventListener('click', () => setView('server'));
    els.homeBtnJoin.addEventListener('click', () => {
      setView('join');
      els.joinError.classList.add('hidden');
      setTimeout(() => els.pinBoxes[0].focus(), 60);
    });

    els.btnOpenAbout.addEventListener('click', () => setView('about'));

    els.bnavItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const target = btn.dataset.bnav;
        if (state.mode === 'viewer') leaveViewerSession();
        setView(target);
      });
    });

    // Settings theme radio buttons (Device default / Light / Dark)
    els.themeOptions.forEach((btn) => {
      btn.addEventListener('click', () => {
        const pref = btn.dataset.themePref;
        applyThemePref(pref, true);
        const label = pref === 'system' ? 'Device default' : pref === 'light' ? 'Light mode' : 'Dark mode';
        showToast(label, 1600);
      });
    });

    // Follow OS light/dark changes automatically when set to Device default
    if (window.matchMedia) {
      const mq = window.matchMedia('(prefers-color-scheme: dark)');
      const onSchemeChange = () => {
        if (getSavedThemePref() === 'system') applyThemePref('system', false);
      };
      if (mq.addEventListener) mq.addEventListener('change', onSchemeChange);
      else if (mq.addListener) mq.addListener(onSchemeChange);
    }

    // Server dropzone & file picker (ALL file formats accepted)
    els.dropzone.addEventListener('click', (e) => {
      if (e.target.closest('button')) return;
      els.videoFileInput.click();
    });
    els.dropzone.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        els.videoFileInput.click();
      }
    });
    els.btnPickFile.addEventListener('click', (e) => {
      e.stopPropagation();
      els.videoFileInput.value = '';
      els.videoFileInput.click();
    });
    els.videoFileInput.addEventListener('change', () => {
      const file = els.videoFileInput.files && els.videoFileInput.files[0];
      if (file) handleFileSelected(file);
    });

    ['dragenter', 'dragover'].forEach((evt) => {
      els.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropzone.classList.add('is-dragover');
      });
    });
    ['dragleave', 'drop'].forEach((evt) => {
      els.dropzone.addEventListener(evt, (e) => {
        e.preventDefault();
        els.dropzone.classList.remove('is-dragover');
      });
    });
    els.dropzone.addEventListener('drop', (e) => {
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (file) handleFileSelected(file);
    });

    els.btnCopyCode.addEventListener('click', async () => {
      if (!state.hostCode) return;
      const ok = await copyText(state.hostCode);
      showToast(ok ? `Code ${state.hostCode} copied` : state.hostCode);
    });

    els.btnRegenLink.addEventListener('click', () => {
      startHostPeer(true);
      showToast('New code generated');
    });

    els.btnChangeFile.addEventListener('click', () => {
      els.videoFileInput.value = '';
      els.videoFileInput.click();
    });

    window.addEventListener('beforeunload', (e) => {
      if (state.hostFile) {
        e.preventDefault();
        e.returnValue = '';
      }
    });

    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'visible' && state.hostFile) {
        acquireWakeLock();
      }
    });

    // 4-Digit PIN input interactions
    els.pinBoxes.forEach((box, idx) => {
      box.addEventListener('input', () => {
        const clean = box.value.replace(/\D/g, '');
        if (clean.length > 1) {
          // Handle mobile autofill/paste into a single box
          setPinValue(clean);
          if (clean.length >= 4) submitJoinCode();
          else els.pinBoxes[Math.min(3, clean.length)].focus();
          return;
        }
        box.value = clean;
        box.classList.toggle('is-filled', Boolean(clean));
        els.joinError.classList.add('hidden');
        if (clean && idx < 3) {
          els.pinBoxes[idx + 1].focus();
        }
        if (getPinValue().length === 4) {
          submitJoinCode();
        }
      });

      box.addEventListener('keydown', (e) => {
        if (e.key === 'Backspace' && !box.value && idx > 0) {
          els.pinBoxes[idx - 1].value = '';
          els.pinBoxes[idx - 1].classList.remove('is-filled');
          els.pinBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowLeft' && idx > 0) {
          els.pinBoxes[idx - 1].focus();
        } else if (e.key === 'ArrowRight' && idx < 3) {
          els.pinBoxes[idx + 1].focus();
        }
      });

      box.addEventListener('paste', (e) => {
        e.preventDefault();
        const pasted = (e.clipboardData || window.clipboardData).getData('text');
        const digits = String(pasted || '').replace(/\D/g, '').slice(0, 4);
        if (!digits) return;
        setPinValue(digits);
        if (digits.length === 4) submitJoinCode();
        else els.pinBoxes[Math.min(3, digits.length)].focus();
      });
    });

    els.joinForm.addEventListener('submit', (e) => {
      e.preventDefault();
      submitJoinCode();
    });

    // Viewer actions
    els.btnViewerBack.addEventListener('click', leaveViewerSession);
    els.btnStageDownload.addEventListener('click', triggerDirectDownload);
    els.btnViewerFallbackDl.addEventListener('click', triggerDirectDownload);
    els.btnViewerRetry.addEventListener('click', () => {
      state.viewerReconnectAttempts = 0;
      connectToHost();
    });

    els.btnResumeYes.addEventListener('click', () => {
      if (state.viewerResumeCandidate) {
        els.videoEl.currentTime = state.viewerResumeCandidate;
        els.videoEl.play().catch(() => {});
      }
      state.viewerResumeDismissed = true;
      els.resumeBanner.classList.add('hidden');
    });
    els.btnResumeNo.addEventListener('click', () => {
      state.viewerResumeDismissed = true;
      els.resumeBanner.classList.add('hidden');
      const key = getResumeKey();
      if (key) {
        try { localStorage.removeItem(key); } catch (_) {}
      }
    });

    // Media element events
    const v = els.videoEl;
    v.addEventListener('play', () => {
      updatePlayIcons();
      revealControls(true);
    });
    v.addEventListener('pause', () => {
      updatePlayIcons();
      savePlaybackPosition();
      revealControls(false);
    });
    v.addEventListener('loadedmetadata', () => {
      hideSpinner();
      updateTimeUI();
      updateBufferedBar();
      updateTrackOptions();
      checkResumeCandidate();
      if (!state.viewerSaveTimer) {
        state.viewerSaveTimer = setInterval(savePlaybackPosition, 2000);
      }
    });
    v.addEventListener('loadstart', updateTrackOptions);
    if (v.textTracks?.addEventListener) {
      v.textTracks.addEventListener('addtrack', updateTrackOptions);
      v.textTracks.addEventListener('change', updateTrackOptions);
    }
    if (v.audioTracks?.addEventListener) {
      v.audioTracks.addEventListener('addtrack', updateTrackOptions);
      v.audioTracks.addEventListener('change', updateTrackOptions);
    }
    v.addEventListener('timeupdate', updateTimeUI);
    v.addEventListener('progress', updateBufferedBar);
    v.addEventListener('waiting', () => {
      if (state.viewerHasLoadedSrc) showSpinner('Buffering…');
    });
    v.addEventListener('seeking', () => {
      if (state.viewerHasLoadedSrc) showSpinner('Seeking…');
    });
    v.addEventListener('seeked', () => {
      hideSpinner();
      updateBufferedBar();
    });
    v.addEventListener('canplay', hideSpinner);
    v.addEventListener('playing', hideSpinner);
    v.addEventListener('volumechange', updateMuteIcons);
    v.addEventListener('ended', () => {
      updatePlayIcons();
      savePlaybackPosition();
      revealControls(false);
    });
    v.addEventListener('error', () => {
      if (!state.viewerHasLoadedSrc) return;
      const ext = state.viewerMeta?.extLabel || 'This';
      const msg = `Your browser cannot decode ${ext} directly. You can download it to play in VLC or MX Player.`;
      setViewerStatus('error', `${ext} codec not supported in browser`);
      showSpinner(msg, false, true);
    });

    // Player controls
    els.btnCenterPlay.addEventListener('click', togglePlay);
    els.btnSmallPlay.addEventListener('click', togglePlay);
    els.btnSkipBack.addEventListener('click', () => {
      skipBy(-10);
      showSkipRipple('left', -10);
    });
    els.btnSkipFwd.addEventListener('click', () => {
      skipBy(10);
      showSkipRipple('right', 10);
    });

    els.btnMute.addEventListener('click', () => {
      if (v.muted || v.volume === 0) {
        v.muted = false;
        if (v.volume === 0) v.volume = 0.8;
      } else {
        v.muted = true;
      }
      updateMuteIcons();
      revealControls();
    });
    els.volumeSlider.addEventListener('input', () => {
      const val = Number(els.volumeSlider.value);
      v.volume = val;
      v.muted = val === 0;
      updateMuteIcons();
      revealControls();
    });

    if (!document.pictureInPictureEnabled && !v.webkitSetPresentationMode) {
      els.btnPip.classList.add('hidden');
    }
    els.btnPip.addEventListener('click', togglePiP);
    els.btnFullscreen.addEventListener('click', toggleFullscreen);
    document.addEventListener('fullscreenchange', updateFullscreenIcons);
    document.addEventListener('webkitfullscreenchange', updateFullscreenIcons);

    // Screen lock
    els.btnLockScreen.addEventListener('click', () => setScreenLocked(true));
    els.lockOverlay.addEventListener('click', (e) => {
      if (e.target.closest('#btn-unlock-screen')) setScreenLocked(false);
      else revealControls();
    });

    els.playerShell.addEventListener('mousemove', () => {
      if (!state.isLocked) revealControls(true);
    });
    els.playerShell.addEventListener('mouseleave', () => {
      if (!window.matchMedia('(hover: hover) and (pointer: fine)').matches) return;
      if (!els.videoEl.paused && !isAnyMenuOpen() && state.viewerMeta?.kind === 'video') {
        els.playerShell.classList.add('controls-hidden');
      }
    });

    // Double-tap left/right to skip; a single tap reveals the controls.
    els.gestureLayer.addEventListener('click', (e) => {
      if (state.isLocked) {
        revealControls();
        return;
      }
      const rect = els.gestureLayer.getBoundingClientRect();
      const side = e.clientX - rect.left < rect.width / 2 ? 'left' : 'right';
      const now = Date.now();

      if (now - state.lastTapTime < 280 && state.lastTapSide === side) {
        clearTimeout(state.singleTapTimer);
        state.lastTapTime = now;
        const delta = side === 'left' ? -10 : 10;
        skipBy(delta);
        showSkipRipple(side, delta);
      } else {
        state.lastTapTime = now;
        state.lastTapSide = side;
        clearTimeout(state.singleTapTimer);
        state.singleTapTimer = setTimeout(() => {
          revealControls(true);
        }, 240);
      }
    });

    // Seek bar scrubbing & hover preview
    const getSeekRatio = (clientX) => {
      const rect = els.seekTrack.getBoundingClientRect();
      return rect.width > 0 ? Math.max(0, Math.min(1, (clientX - rect.left) / rect.width)) : 0;
    };
    const showTooltipAt = (ratio) => {
      const dur = v.duration;
      if (!Number.isFinite(dur) || dur <= 0) return;
      els.seekTooltip.textContent = formatTime(ratio * dur);
      els.seekTooltip.style.left = `${Math.max(4, Math.min(96, ratio * 100))}%`;
      els.seekTooltip.classList.remove('hidden');
    };

    els.seekWrap.addEventListener('pointerdown', (e) => {
      if (!Number.isFinite(v.duration) || v.duration <= 0) return;
      state.isScrubbing = true;
      els.seekWrap.classList.add('is-scrubbing');
      els.seekWrap.setPointerCapture(e.pointerId);
      const ratio = getSeekRatio(e.clientX);
      els.seekPlayed.style.width = `${ratio * 100}%`;
      els.seekThumb.style.left = `${ratio * 100}%`;
      showTooltipAt(ratio);
      state.pendingSeekTime = ratio * v.duration;
      revealControls(false);
    });
    els.seekWrap.addEventListener('pointermove', (e) => {
      const ratio = getSeekRatio(e.clientX);
      showTooltipAt(ratio);
      if (state.isScrubbing && Number.isFinite(v.duration) && v.duration > 0) {
        els.seekPlayed.style.width = `${ratio * 100}%`;
        els.seekThumb.style.left = `${ratio * 100}%`;
        state.pendingSeekTime = ratio * v.duration;
      }
    });
    const endScrub = (e) => {
      if (!state.isScrubbing) return;
      state.isScrubbing = false;
      els.seekWrap.classList.remove('is-scrubbing');
      try { els.seekWrap.releasePointerCapture(e.pointerId); } catch (_) {}
      if (state.pendingSeekTime !== null) {
        v.currentTime = state.pendingSeekTime;
        state.pendingSeekTime = null;
      }
      if (e.pointerType === 'touch') els.seekTooltip.classList.add('hidden');
      revealControls(true);
    };
    els.seekWrap.addEventListener('pointerup', endScrub);
    els.seekWrap.addEventListener('pointercancel', endScrub);
    els.seekWrap.addEventListener('pointerleave', () => {
      if (!state.isScrubbing) els.seekTooltip.classList.add('hidden');
    });

    // Menus: Speed & Subtitles
    els.btnSpeed.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.menuSpeed.classList.contains('hidden');
      closeAllMenus();
      if (willOpen) {
        els.menuSpeed.classList.remove('hidden');
        els.btnSpeed.setAttribute('aria-expanded', 'true');
        revealControls(false);
      } else {
        revealControls(true);
      }
    });

    els.speedItems.forEach((btn) => {
      btn.addEventListener('click', () => {
        const rate = Number(btn.dataset.speed);
        v.playbackRate = rate;
        els.btnSpeed.textContent = `${rate}×`;
        els.speedItems.forEach((b) => b.classList.toggle('is-active', b === btn));
        closeAllMenus();
        revealControls(true);
      });
    });

    els.btnAudioTracks.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.menuAudioTracks.classList.contains('hidden');
      closeAllMenus();
      if (willOpen) {
        updateTrackOptions();
        els.menuAudioTracks.classList.remove('hidden');
        els.btnAudioTracks.setAttribute('aria-expanded', 'true');
        revealControls(false);
      } else {
        revealControls(true);
      }
    });

    els.btnSubtitles.addEventListener('click', (e) => {
      e.stopPropagation();
      const willOpen = els.menuSubtitles.classList.contains('hidden');
      closeAllMenus();
      if (willOpen) {
        updateTrackOptions();
        els.menuSubtitles.classList.remove('hidden');
        els.btnSubtitles.setAttribute('aria-expanded', 'true');
        revealControls(false);
      } else {
        revealControls(true);
      }
    });

    els.btnLoadSub.addEventListener('click', () => {
      els.subtitleFileInput.value = '';
      els.subtitleFileInput.click();
    });

    els.subtitleFileInput.addEventListener('change', async () => {
      const file = els.subtitleFileInput.files && els.subtitleFileInput.files[0];
      if (!file) return;
      try {
        const raw = await file.text();
        const isLrc = getFileExtension(file.name) === '.lrc';
        const cues = isLrc ? parseLrcCues(raw) : parseVttCues(convertSrtToVtt(raw));
        if (cues.length === 0) {
          showToast('No cues found in that file');
          return;
        }
        state.subCues = cues;
        state.subFileName = file.name;
        state.subEnabled = true;
        state.subOffset = 0;
        disableNativeCaptions();
        updateSubControlsUI();
        updateTrackOptions();
        showToast(`Loaded ${cues.length} cues`);
      } catch (_) {
        showToast('Could not read subtitle file');
      }
    });

    els.btnSubToggle.addEventListener('click', () => {
      if (state.subCues.length === 0) return;
      state.subEnabled = !state.subEnabled;
      if (state.subEnabled) disableNativeCaptions();
      updateSubControlsUI();
      updateTrackOptions();
    });

    els.btnSubClear.addEventListener('click', () => {
      state.subCues = [];
      state.subFileName = '';
      state.subEnabled = false;
      state.subOffset = 0;
      updateSubControlsUI();
      showToast('Subtitles removed');
    });

    els.subSizeBtns.forEach((btn) => btn.addEventListener('click', () => applySubSize(btn.dataset.subSize)));
    els.btnSubMinus.addEventListener('click', () => {
      state.subOffset = Math.round((state.subOffset - 0.5) * 10) / 10;
      updateSubControlsUI();
    });
    els.btnSubPlus.addEventListener('click', () => {
      state.subOffset = Math.round((state.subOffset + 0.5) * 10) / 10;
      updateSubControlsUI();
    });

    document.addEventListener('click', (e) => {
      if (!e.target.closest('.menu-anchor') && !e.target.closest('#gesture-layer')) closeAllMenus();
    });

    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      if (state.mode !== 'viewer') return;
      const tag = (e.target && e.target.tagName) || '';
      if (tag === 'INPUT' || tag === 'TEXTAREA') return;

      if (e.key === 'Escape') {
        closeAllMenus();
        return;
      }
      if (state.isLocked) {
        revealControls();
        return;
      }

      const key = e.key.toLowerCase();
      if (e.code === 'Space' || key === 'k') {
        e.preventDefault();
        togglePlay();
      } else if (e.key === 'ArrowLeft' || key === 'j') {
        e.preventDefault();
        skipBy(-10);
        showSkipRipple('left', -10);
      } else if (e.key === 'ArrowRight' || key === 'l') {
        e.preventDefault();
        skipBy(10);
        showSkipRipple('right', 10);
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        v.muted = false;
        v.volume = Math.min(1, Math.round((v.volume + 0.05) * 100) / 100);
        updateMuteIcons();
        revealControls();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        v.volume = Math.max(0, Math.round((v.volume - 0.05) * 100) / 100);
        if (v.volume === 0) v.muted = true;
        updateMuteIcons();
        revealControls();
      } else if (key === 'f' && state.viewerMeta?.kind === 'video') {
        e.preventDefault();
        toggleFullscreen();
      } else if (key === 'm') {
        e.preventDefault();
        v.muted = !v.muted;
        updateMuteIcons();
        revealControls();
      } else if (key === 'c' && state.subCues.length > 0) {
        state.subEnabled = !state.subEnabled;
        if (state.subEnabled) disableNativeCaptions();
        updateSubControlsUI();
        updateTrackOptions();
        showToast(state.subEnabled ? 'Subtitles on' : 'Subtitles off', 1600);
      }
    });
  }

  // ---------------------------------------------------------------------------
  // Bootstrap
  // ---------------------------------------------------------------------------
  function init() {
    applyThemePref(getSavedThemePref(), false);

    try {
      const savedSize = localStorage.getItem(SUB_SIZE_KEY);
      if (['sm', 'md', 'lg', 'xl'].includes(savedSize)) applySubSize(savedSize);
    } catch (_) {}

    initEvents();
    updateSubControlsUI();
    updateMuteIcons();

    // Auto-join if opened via QR scan (?code=1234)
    const params = new URLSearchParams(window.location.search);
    const code = extractCode(params.get('code') || params.get('peer') || '');
    if (code) {
      startViewerSession(code);
    } else {
      setView('home');
    }
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }
})();
