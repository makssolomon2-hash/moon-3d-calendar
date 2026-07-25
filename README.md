# 🌕 Live 3D Moon Calendar



A real-time, interactive 3D moon phase calendar built with React, Three.js, and GSAP. Displays the current moon phase with a live 3D rendering, shows the next 30 days of lunar phases, and lets you explore any future moon in a full interactive 3D viewer.

---

## ✨ Features

- **Live 3D Moon** — Realistic WebGL moon sphere with accurate phase lighting based on your current date and hemisphere. Auto-detects your location for correct southern-hemisphere mirroring.
- **30-Day Phase Strip** — Scrollable calendar of the next 30 days showing mini 3D moons with correct illumination for each day.
- **Interactive Moon Viewer** — Click any day's moon to open a full-screen 3D detail view. Drag to rotate freely (mouse & touch), with inertia and auto-rotation after 2.5 s idle. Press `Esc` or click the backdrop to close.
- **Smooth Return Animation** — Pressing "← Back to Default Moon" replays the original entry animations so the main view feels freshly loaded.
- **Ambient Space Audio** — Procedural ambient sound generated entirely with the Web Audio API: a beating low-frequency drone pair, harmonics, and a filtered noise layer for a deep-space atmosphere. Fade-in / fade-out on toggle.
- **Star Field & Nebulae** — Animated WebGL star field, drifting nebula layers, sparkle particles, and shooting-star animations.
- **Timezone & Location Aware** — Displays your timezone and coordinates (with permission), adjusts hemisphere factor for accurate phase lighting.

---

## 🛠 Tech Stack

| Layer | Library |
|-------|---------|
| UI Framework | [React 18](https://react.dev) + JSX |
| 3D Rendering | [Three.js](https://threejs.org) |
| Animation | [GSAP](https://gsap.com) |
| Audio | Web Audio API (no external files) |
| Build Tool | [Vite](https://vitejs.dev) |

---

## 🚀 Getting Started

```bash
# Install dependencies
npm install

# Start the dev server
npm run dev
```

Then open [http://localhost:5173](http://localhost:5173) in your browser.

```bash
# Build for production
npm run build

# Preview the production build
npm run preview
```

---

## 📁 Project Structure

```
├── index.html
├── vite.config.js
├── package.json
└── src/
    ├── main.jsx              # React entry point
    ├── App.jsx               # Main app component (scene, state, layout)
    ├── App.css               # All styles
    ├── components/
    │   ├── MiniMoon.jsx      # Small 3D moon for the 30-day strip
    │   └── MoonDetailModal.jsx # Full-screen interactive moon viewer
    └── utils/
        └── moonUtils.js      # Moon phase math & constants
```

---

## 🌙 Moon Phase Algorithm

Lunar phase is calculated from a known new moon epoch (Jan 6, 2000 18:14 UTC) using the synodic month (≈ 29.5306 days). The sun-light direction in Three.js is derived from the phase angle so the 3D shading always matches the real sky.

---

## 🤖 AI Authorship

This project was built entirely through conversation with **GitHub Copilot** powered by **Claude Sonnet 4.6**. The prompts covered:

1. Initial Vite + React JSX project scaffold
2. Three.js moon scene with accurate phase lighting
3. 30-day scrollable phase strip with mini 3D moons
4. Clickable full-screen interactive moon detail modal with drag-to-rotate
5. Procedural ambient space audio via Web Audio API
6. Return animations and UX polish

No human code was written — only natural-language instructions.

---

## 📄 License

MIT
