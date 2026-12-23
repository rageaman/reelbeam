<div align="center">

# ReelBeam

**Instant peer-to-peer streaming and file sharing between devices.**

Share videos, audio, and files directly using a simple 4-digit code — without uploading your files to a cloud storage service.

[![Live Demo](https://img.shields.io/badge/Live%20Demo-Vercel-black?style=for-the-badge&logo=vercel)](https://reelbeam.vercel.app)
[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg?style=for-the-badge)](LICENSE)

</div>

## ✨ Features

- **Peer-to-peer sharing** — transfer media directly between connected devices using WebRTC.
- **Simple 4-digit code** — start sharing on one device and join from another.
- **No file uploads** — files are shared from the sender's device rather than uploaded to cloud storage.
- **Media and file support** — share videos, audio, and other files.
- **Responsive interface** — designed to work across device screen sizes.
- **Theme support** — dark/light appearance with system preference support.

## 🚀 Live Demo

Try ReelBeam here:

**[https://reelbeam.vercel.app](https://reelbeam.vercel.app)**

> The live deployment requires a compatible browser and a working connection. WebRTC connectivity may depend on network or browser restrictions.

## 🛠️ Tech Stack

- React
- Vite
- TypeScript / JavaScript
- WebRTC
- Tailwind CSS
- Lucide React

## 💻 Run Locally

### Prerequisites

- Node.js (current LTS recommended)
- npm

### Setup

```bash
# Clone the repository
git clone https://github.com/rageaman/reelbeam.git

# Open the project folder
cd reelbeam

# Install dependencies
npm install

# Start the development server
npm run dev
```

Vite will print the local development URL in your terminal (usually `http://localhost:3000`).

### Production Build

```bash
npm run build
npm run preview
```

## 📖 How It Works

1. Open ReelBeam on the device that has the media or file.
2. Choose **Server** and select or drop the file you want to share.
3. Share the generated 4-digit code with the receiving device.
4. Open ReelBeam on the other device and choose **Join**.
5. Enter the code and connect to start streaming or receiving the file.

## 🔐 Privacy

ReelBeam is designed for direct peer-to-peer sharing. Your selected content is not intended to be uploaded to cloud storage. Connection setup may use signaling services and WebRTC may require network traversal infrastructure, depending on the implementation and network conditions.

Only share files with people you trust.

## 📄 License

This project is licensed under the [MIT License](LICENSE).

## 👨‍💻 Author

Created by [Aman Kumar](https://github.com/rageaman).

---

<div align="center">
Made with ❤️ for easy device-to-device sharing.
</div>
