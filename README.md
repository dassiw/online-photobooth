<div align="center">

[![Live Demo](https://img.shields.io/badge/Live-Vercel-000000?style=for-the-badge&logo=vercel&logoColor=white)](https://online-photobooth-alpha.vercel.app)
[![React 18](https://img.shields.io/badge/React-18-61DAFB?style=for-the-badge&logo=react&logoColor=black)](https://react.dev/)
[![TypeScript](https://img.shields.io/badge/TypeScript-5.6-3178C6?style=for-the-badge&logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Vite 6](https://img.shields.io/badge/Vite-6-646CFF?style=for-the-badge&logo=vite&logoColor=white)](https://vite.dev/)
[![Tailwind CSS v4](https://img.shields.io/badge/Tailwind_CSS-v4-06B6D4?style=for-the-badge&logo=tailwindcss&logoColor=white)](https://tailwindcss.com/)
[![WebRTC](https://img.shields.io/badge/WebRTC-PeerJS-333333?style=for-the-badge&logo=webrtc&logoColor=white)](https://peerjs.com/)

# Purikura — Online Photobooth

**Korean/Japanese-style (Purikura / Life4Cuts) collaborative photobooth — built for in-person hangouts and remote split-screen sessions.**

[Live Demo](https://online-photobooth-alpha.vercel.app) · [Features](#-features) · [How It Works](#-how-it-works) · [Quick Start](#-quick-start) · [Structure](#-project-structure)

</div>

> Shoot together on one webcam or send a `?room=XXXXXX` invite link to a friend far away. Synced countdowns, live multiplayer cursors, side-by-side split-screen stitching, Canva frames, stickers, and instant PNG / GIF export — all in the browser.

---

## How It Works

```text
1. Frame  ──► Pick Classic Layout (4-Cut / 6-Cut / 2-Cut) or 24 Canva Templates
     │
     ▼
2. Shoot  ──► Single Webcam (Together) OR PeerJS WebRTC Split-Screen (?room=XXXXXX)
     │        3-2-1 synced countdown · flash burst · shutter sound · 6 slots + retake
     ▼
3. Pick   ──► Choose favorites in order (live mini-strip preview + Auto-Pick)
     │
     ▼
4. Style  ──► 6 filters · 14 draggable/rotatable SVG stickers · captions · date stamps
     │
     ▼
5. Done   ──► Export high-res PNG, Animated GIF (gifenc), or copy to clipboard
```

---

## Features

| Capability | What You Get |
| --- | --- |
| **Together Mode** | Instant single-webcam booth for friends or couples sitting side-by-side |
| **Remote Split-Screen** | Shareable invite link (`?room=XXXXXX`) over WebRTC (PeerJS) with live multiplayer cursors, floating name tags, synchronized countdowns, and automatic side-by-side stitching |
| **Hybrid Solo / Group** | Toggle whether one person or a group is sharing your camera in Remote mode |
| **Pose Prompt Packs** | **Besties / Friends**, **Couples**, or **All / Mixed** across 16 custom-illustrated pose prompts with instant Shuffle |
| **Frames & Templates** | Classic **4-Cut Vertical Strip**, **6-Cut 2×3 Grid**, **2-Cut Polaroid**, plus **24 Canva Photo Booth Templates** with border & arrangement controls |
| **Camera & Retake** | Live webcam with animated **Demo Camera** fallback, `3`/`2`/`1` countdown overlay, white flash burst, Web Audio shutter sound, and 6 numbered thumbnail slots with per-shot retake |
| **Decorations & Filters** | 6 photo filters, 14 draggable/resizable/rotatable SVG stickers, custom captions, and date/studio stamps |
| **Export** | High-resolution **PNG**, **Animated GIF** (`gifenc`), or one-click copy to clipboard |

---

## Quick Start

```bash
# Install dependencies
npm install

# Start dev server
npm run dev

# Type-check and build for production
npm run build

# Preview production build
npm run preview
```

---

## Project Structure

```text
online-photobooth/
├── src/
│   ├── App.tsx          # 5-step workspace orchestration
│   ├── main.tsx         # React entry point
│   ├── index.css        # Tailwind CSS v4 styles
│   ├── components/      # Step views, camera, canvas, stickers & controls
│   ├── data/            # Templates, filters, stickers & pose prompt packs
│   ├── hooks/           # Webcam, PeerJS room & timer hooks
│   ├── types/           # TypeScript definitions
│   └── utils/           # Canvas compositing & GIF export helpers
├── public/              # Static assets & templates
├── scripts/             # Asset generation scripts
├── vite.config.ts       # Vite configuration
└── package.json
```

---

## Tech Stack

- **React 18 + TypeScript + Vite 6 + Tailwind CSS v4**
- **PeerJS (WebRTC)** — remote video streaming, synced countdowns, and live multiplayer cursors
- **HTML5 Canvas & `gifenc`** — crisp strip compositing and animated GIF export
- **Lucide React** — UI icons
