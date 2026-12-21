# Vesper Reel — Mood-Adaptive Birthday Film & Memory Studio

Zero-dependency birthday cinema website built for adding your own **photos, videos, music, story, timeline, time capsule promise, and friend wishes** — 100% private in your browser (IndexedDB + localStorage, zero backend required).

- **Live Demo (GitHub Pages):** https://adityanimbalkar9699-max.github.io/vesper-reel/
- **Repository:** https://github.com/adityanimbalkar9699-max/vesper-reel

## Open Locally
Double-click `index.html`, or serve this folder locally:
```powershell
python -m http.server 8080
```
Visit `http://localhost:8080` (append `?guest=1` for Guest Presentation Mode with edit controls hidden).

## Features Included
- **Birthday Film Theater:** Sunlit frosted opening curtain with SVG bunting garland, Ken Burns photo animations, real `<video>` playback with trim start-offset, chapter progress bars, Play/Pause/Prev/Next, speed (`0.75×` / `1×` / `1.25×`), fullscreen theater, optional film grain, and celebration confetti particles.
- **3D Scroll Cinema (Scroll-Driven Video Animation):** Sticky Apple-style 3D perspective stage where scrolling tilts and pushes in a beveled glass cinema frame with live **frame-by-frame `<video>` scrubbing** (upload a video clip and click *Use in 3D Scroll* in Customize → Media, or enjoy the built-in 3D photo sequence + golden sunbeams/tumbling confetti canvas), flanked by 4 orbiting Z-depth Polaroid cards, specular glare sweep, live timecode, and 4 cross-fading story beats. Includes interactive mouse-tilt on Polaroid cards and envelope, plus `prefers-reduced-motion` support and a Studio toggle.
- **Drag-and-Drop Photo & Video Studio (`Customize` / `E` key):** Upload JPG/PNG/WebP/GIF/MP4/WebM/MOV files into IndexedDB, edit captions/dates/locations/duration/motion, **drag-to-reorder scenes** (plus Up/Down buttons), and remove demo posters.
- **Interactive Birthday Cake & Wax-Sealed Letter:** Striped candles with flickering flames — click them, press `Blow Out Candles`, or enable optional **microphone blow detection** → smoke wisps + confetti burst + chime + wax-sealed letter reveal.
- **Next Birthday Time Capsule:** Seal a private promise for next year and peek/hide it anytime (`Story` tab → *Next Birthday Time Capsule Promise*).
- **Live Birthday Countdown & Chapter Timeline:** Automatically flips to a celebration banner on the birthday; add/edit/delete timeline chapters.
- **Memory Archive & Lightbox:** Polaroid-framed cards, filter (`All`, `Photos`, `Videos`, `Favorites`), favorite star toggle, keyboard-navigable fullscreen Lightbox.
- **Reasons Card & Guestbook Wish Wall:** Save wishes from friends locally.
- **Soundtrack:** Built-in Web Audio warm Happy Birthday music-box synthesizer OR upload your own MP3/M4A/WAV song.
- **4 Mood Themes:** **Golden Party** (warm sunlit default), **Confetti Cream** (crisp cobalt & citrus), **Sunset Polaroid** (terracotta dusk), and **Cinema Night** (optional moody screening mode).
- **Zero-Server Personalized Share Link (`#share=`):** Copy a link with the friend's name, age, date, letter, reasons, timeline, time capsule, and theme encoded safely in the URL hash — auto-opens in Guest Preview Mode so the receiver sees the finished gift right away.
- **`.webm` Birthday Reel Exporter + JSON Backup:** Renders a downloadable `1280×720` video right in the browser (opening title card + Ken Burns photo scenes + captions + closing card). Note: uploaded `<video>` clips play in the live Theater Reel; the `.webm` exporter renders image and title scenes.

## Keyboard Shortcuts
Press `?` anytime to open the shortcut sheet:
`Space` Play/Pause · `← / →` Previous/Next · `E` Customize Studio · `P` Guest Preview · `C` Confetti Burst · `?` Shortcut Help · `Esc` Close Modal/Drawer/Lightbox

## Hosting Real Photos & Videos on GitHub Pages
Photos/videos dropped into the UI stay strictly inside your browser's local IndexedDB (nothing leaves your device automatically). To share real media on the hosted link:
1. Copy your photos/videos into `assets/` (keep individual files under 100 MB for GitHub).
2. Add entries to `assets/manifest.json` (see `assets/manifest.example.json` for exact fields — relative `assets/...` paths and `https://` URLs are allowed).
3. Commit and push to `main`. GitHub Pages serves them automatically on the live URL.
4. Or skip hosting media entirely and send the exported `.webm` reel plus a `#share=` personalized link.
