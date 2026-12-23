# ReelBeam

<p align="center">
  An easy and fast peer-to-peer media streaming and file sharing app to connect devices directly using a simple 4-digit code.
</p>

<p align="center">
  <a href="https://reelbeamm.vercel.app/">
    <img src="https://img.shields.io/badge/%F0%9F%8C%90%20LIVE%20DEMO-181717?style=for-the-badge&labelColor=181717" alt="Live Demo">
  </a>
</p>

---

## 📡 About

ReelBeam is a simple browser-based app for streaming media and sharing files directly between devices.

Start a session on one device, share the generated 4-digit code, and connect from another device to stream or receive content without uploading it to cloud storage.

---

## ✨ Features

<table>
<tr>
<td width="50%" valign="top">

### 🔗 Peer-to-Peer Sharing

- Connect devices using a simple 4-digit code
- Share media directly between connected devices
- Uses WebRTC for peer-to-peer communication
- No cloud file upload required

</td>
<td width="50%" valign="top">

### 🎬 Media Streaming

- Stream videos and audio from another device
- Play shared media in the built-in player
- Playback speed control
- Player controls designed for convenient viewing

</td>
</tr>
</table>

<table>
<tr>
<td width="50%" valign="top">

### 📁 File Sharing

- Share videos, audio and other files
- Select or drop files from the sender device
- Join from another device to receive shared content
- Share content through a session code

</td>
<td width="50%" valign="top">

### 🎨 Interface & Experience

- Clean and simple interface
- Responsive desktop and mobile layout
- Dark and light theme support
- Designed for easy device-to-device sharing

</td>
</tr>
</table>

---

## 🛠️ Built With

<table>
<tr>
<td align="center" width="100%">
<strong>React + Vite + TypeScript + WebRTC</strong><br>
Modern web app for direct media streaming and file sharing
</td>
</tr>
</table>

### 📦 Main Tools

- React
- Vite
- TypeScript / JavaScript
- WebRTC
- Tailwind CSS
- Lucide React

---

## 📁 Project Structure

```text
reelbeam/
├── public/
├── src/
│   ├── App.tsx
│   ├── index.css
│   └── main.tsx
├── index.html
├── package.json
├── vite.config.ts
├── tsconfig.json
├── .env.example
├── LICENSE
└── README.md
```

| File / Folder | Description |
|------|-------------|
| `src/` | Main React application source |
| `src/App.tsx` | App entry component |
| `src/main.tsx` | React application bootstrap |
| `public/` | Public assets and static files |
| `package.json` | Project scripts and dependencies |
| `vite.config.ts` | Vite development and build configuration |
| `.env.example` | Example environment configuration |
| `README.md` | Project documentation |

---

## 🚀 Run Locally

### Prerequisites

- Node.js (current LTS recommended)
- npm

Clone the repository and install dependencies:

```bash
git clone https://github.com/rageaman/reelbeam.git
cd reelbeam
npm install
```

Start the development server:

```bash
npm run dev
```

Vite will show the local development URL in your terminal.

### Production Build

```bash
npm run build
npm run preview
```

---

## 📖 How It Works

1. Open ReelBeam on the device that has the media or file.
2. Choose **Server** and select or drop the content you want to share.
3. Share the generated 4-digit code with the other device.
4. Open ReelBeam on the receiving device and choose **Join**.
5. Enter the code and connect to start streaming or receiving the file.

---

## 📱 Responsive Design

ReelBeam is designed to work across desktop and mobile screens, making it easy to share and stream content between different devices.

---

## 🔐 Privacy

ReelBeam is designed for direct peer-to-peer sharing. Selected content is not intended to be uploaded to cloud storage. WebRTC connection setup may use signaling services and network traversal infrastructure depending on network conditions.

Only share files with people you trust.

---

## 🤝 Contributing

Contributions, suggestions and improvements are welcome.

---

## ⭐ Support

<p align="center">
  <a href="https://github.com/rageaman/reelbeam">
    <img src="https://img.shields.io/badge/%E2%98%85%20STAR%20THIS%20REPOSITORY-6e40c9?style=for-the-badge&labelColor=24292f&logo=github&logoColor=white" alt="Star this repository">
  </a>
  &nbsp;
  <a href="LICENSE">
    <img src="https://img.shields.io/badge/License-MIT-green?style=for-the-badge" alt="MIT License">
  </a>
</p>

---

<p align="center">
  <img src="https://img.shields.io/badge/%E2%99%A5%20MADE%20WITH%20LOVE%20BY-RAGEAMAN-24292f?style=for-the-badge" alt="Made with love by RageAman">
</p>
