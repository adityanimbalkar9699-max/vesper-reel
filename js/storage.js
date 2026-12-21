/* Vesper Reel — IndexedDB Blob Storage + Local Config Persistence */
(function (global) {
  "use strict";

  const DB_NAME = "vesper_reel_db_v1";
  const DB_VERSION = 1;
  const MEDIA_STORE = "media_blobs";
  const AUDIO_STORE = "custom_audio";
  const CONFIG_KEY = "vesper_reel_config_v1";
  const WISHES_KEY = "vesper_reel_wishes_v1";

  function makePosterSvg(title, kicker, palette) {
    const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1280 720">
      <defs>
        <linearGradient id="g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0%" stop-color="${palette[0]}"/>
          <stop offset="55%" stop-color="${palette[1]}"/>
          <stop offset="100%" stop-color="${palette[2]}"/>
        </linearGradient>
        <radialGradient id="orb" cx="76%" cy="32%" r="48%">
          <stop offset="0%" stop-color="${palette[3]}" stop-opacity="0.46"/>
          <stop offset="100%" stop-color="${palette[3]}" stop-opacity="0"/>
        </radialGradient>
      </defs>
      <rect width="1280" height="720" fill="url(#g)"/>
      <rect width="1280" height="720" fill="url(#orb)"/>
      <rect x="64" y="58" width="1152" height="604" rx="18" fill="none" stroke="rgba(42,30,23,0.14)" stroke-width="1.4"/>
      <circle cx="980" cy="240" r="118" fill="${palette[3]}" fill-opacity="0.18"/>
      <circle cx="980" cy="240" r="175" fill="none" stroke="rgba(42,30,23,0.1)" stroke-width="1.2"/>
      <text x="108" y="142" fill="${palette[4]}" font-family="system-ui,Segoe UI,sans-serif" font-size="18" font-weight="700" letter-spacing="4">${kicker}</text>
      <text x="108" y="346" fill="#2a1e17" font-family="Georgia,serif" font-size="84" font-weight="400">${title}</text>
      <line x1="108" y1="398" x2="290" y2="398" stroke="${palette[4]}" stroke-width="3"/>
      <text x="108" y="446" fill="#5e4a3d" font-family="system-ui,Segoe UI,sans-serif" font-size="22">Demo Poster — replace with your real photo or video in Customize</text>
    </svg>`;
    return "data:image/svg+xml;charset=utf-8," + encodeURIComponent(svg);
  }

  function nextDefaultBirthDate() {
    const now = new Date();
    const y = now.getFullYear();
    const m = String(now.getMonth() + 1).padStart(2, "0");
    const d = String(now.getDate()).padStart(2, "0");
    return `${y}-${m}-${d}`;
  }

  const DEFAULT_CONFIG = {
    friendName: "Kabir",
    age: 21,
    birthDate: nextDefaultBirthDate(),
    fromName: "Your Best Friend",
    eyebrow: "Birthday Tribute · Directed With Care",
    subtitle: "A short film of the nights we laughed too loud, the plans that somehow worked out, and the chapter waiting next.",
    toastHeadline: "Another orbit around the sun, still effortlessly making everyone feel at home.",
    toastBody: "Hit Play above for the tribute reel, drop your own photos and video clips in Customize, and blow out the candles before you leave.",
    letter:
      "I wanted to build you something that lasts longer than a text message buried in a group chat.\n\nThank you for being the person who shows up without being asked, who turns ordinary evenings into stories we keep retelling, and who always tells me the truth even when it is inconvenient.\n\nHere is to a year full of loud laughter, quiet confidence, good health, and memories we have not even photographed yet. Whenever you want to swap in new trips or videos, just hit Customize and keep adding to our film.",
    reasons: [
      "You remember the tiny details other people forget five minutes later.",
      "Every stressful day turns calmer within ten minutes of talking to you.",
      "You celebrate your friends' wins as loudly as your own.",
      "No terrible playlist or wrong turn has ever survived your sense of humor.",
      "You stay loyal even when it is not the easy option.",
    ],
    capsule: "Next birthday, let's take that trip we kept postponing — and open this film again to see how much changed.",
    timeline: [
      { id: "tl-1", year: "Chapter 01", title: "The day we first started talking", body: "What started as a random conversation quickly turned into an everyday habit.", tag: "Origin" },
      { id: "tl-2", year: "Chapter 02", title: "The chaotic trip that went off-script", body: "Zero sleep, bad directions, and somehow still one of the best days we have had.", tag: "Adventure" },
      { id: "tl-3", year: "Chapter 03", title: "Late-night talks and big ambitions", body: "Hours spent figuring out life, laughing at old mistakes, and backing each other's dreams.", tag: "Milestone" },
      { id: "tl-4", year: "Chapter 04", title: "Everything waiting ahead", body: "More cities, better photos, stronger friendships, and your best year yet.", tag: "Next" },
    ],
    theme: "golden-party",
    grain: false,
    particles: true,
    scroll3d: true,
    scrollVideoId: "",
    loop: true,
    musicMode: "synth",
    volume: 0.45,
    audioName: "",
  };

  const DEFAULT_MEDIA = [
    {
      id: "demo-1",
      kind: "image",
      isDemo: true,
      name: "Opening Frame",
      caption: "To the friend who turns every ordinary day into a favorite memory.",
      date: "Prologue",
      location: "Where it began",
      duration: 6,
      motion: "kb-zoom-in",
      startSec: 0,
      favorite: true,
      src: makePosterSvg("First Laughs", "SCENE 01 · FRIENDSHIP FILM", ["#fff3df", "#fde2be", "#f8d3b2", "#f0b23e", "#b83a22"]),
      order: 0,
    },
    {
      id: "demo-2",
      kind: "image",
      isDemo: true,
      name: "Golden Hour",
      caption: "Long drives, terrible singing, and playlists nobody else understands.",
      date: "Scene 02",
      location: "On the road",
      duration: 6,
      motion: "kb-pan-left",
      startSec: 0,
      favorite: false,
      src: makePosterSvg("Late Drives", "SCENE 02 · ON THE ROAD", ["#e8f5ee", "#cde9dc", "#bce0d4", "#4f8e7c", "#1e5c4a"]),
      order: 1,
    },
    {
      id: "demo-3",
      kind: "image",
      isDemo: true,
      name: "Big Wins",
      caption: "Always proud of the work you put in when nobody else is watching.",
      date: "Scene 03",
      location: "Every milestone",
      duration: 6,
      motion: "kb-zoom-out",
      startSec: 0,
      favorite: true,
      src: makePosterSvg("All The Wins", "SCENE 03 · PROUD OF YOU", ["#ffeae4", "#fbd2c4", "#f8c0aa", "#e05a3e", "#9e2d1a"]),
      order: 2,
    },
    {
      id: "demo-4",
      kind: "image",
      isDemo: true,
      name: "Next Chapter",
      caption: "May this next year give you everything you have quietly been working toward.",
      date: "Epilogue",
      location: "Still unfolding",
      duration: 6,
      motion: "kb-pan-right",
      startSec: 0,
      favorite: false,
      src: makePosterSvg("Next Chapter", "SCENE 04 · HAPPY BIRTHDAY", ["#eaf1fc", "#d4e3f9", "#c7dcf8", "#5080d8", "#2553b8"]),
      order: 3,
    },
  ];

  const DEFAULT_WISHES = [
    { id: "w-1", author: "Your Crew", tag: "Day ones", message: "Happy Birthday! Here is to another year of unforgettable plans and zero regrets.", date: "Today" },
  ];

  let dbPromise = null;

  function openDb() {
    if (dbPromise) return dbPromise;
    dbPromise = new Promise((resolve, reject) => {
      if (!global.indexedDB) {
        reject(new Error("IndexedDB unavailable"));
        return;
      }
      const req = global.indexedDB.open(DB_NAME, DB_VERSION);
      req.onupgradeneeded = (evt) => {
        const db = evt.target.result;
        if (!db.objectStoreNames.contains(MEDIA_STORE)) {
          db.createObjectStore(MEDIA_STORE, { keyPath: "id" });
        }
        if (!db.objectStoreNames.contains(AUDIO_STORE)) {
          db.createObjectStore(AUDIO_STORE, { keyPath: "id" });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
    return dbPromise;
  }

  function loadConfig() {
    try {
      const raw = global.localStorage.getItem(CONFIG_KEY);
      if (!raw) return structuredClone(DEFAULT_CONFIG);
      const parsed = JSON.parse(raw);
      return { ...structuredClone(DEFAULT_CONFIG), ...parsed };
    } catch {
      return structuredClone(DEFAULT_CONFIG);
    }
  }

  function saveConfig(cfg) {
    try {
      global.localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg));
    } catch {
      // Ignore quota failures cleanly
    }
  }

  function loadWishes() {
    try {
      const raw = global.localStorage.getItem(WISHES_KEY);
      return raw ? JSON.parse(raw) : structuredClone(DEFAULT_WISHES);
    } catch {
      return structuredClone(DEFAULT_WISHES);
    }
  }

  function saveWishes(list) {
    try {
      global.localStorage.setItem(WISHES_KEY, JSON.stringify(list));
    } catch {
      // Ignore storage failures
    }
  }

  async function listMedia() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(MEDIA_STORE, "readonly");
        const req = tx.objectStore(MEDIA_STORE).getAll();
        req.onsuccess = () => {
          const items = (req.result || []).sort((a, b) => (a.order ?? 0) - (b.order ?? 0));
          resolve(items);
        };
        req.onerror = () => reject(req.error);
      });
    } catch {
      return [];
    }
  }

  async function putMedia(record) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).put(record);
      tx.oncomplete = () => resolve(record);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function deleteMedia(id) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).delete(id);
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function clearAllMedia() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(MEDIA_STORE, "readwrite");
      tx.objectStore(MEDIA_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function saveCustomAudio(blob, fileName) {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).put({ id: "track", blob, fileName });
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function loadCustomAudio() {
    try {
      const db = await openDb();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(AUDIO_STORE, "readonly");
        const req = tx.objectStore(AUDIO_STORE).get("track");
        req.onsuccess = () => resolve(req.result || null);
        req.onerror = () => reject(req.error);
      });
    } catch {
      return null;
    }
  }

  async function clearCustomAudio() {
    const db = await openDb();
    return new Promise((resolve, reject) => {
      const tx = db.transaction(AUDIO_STORE, "readwrite");
      tx.objectStore(AUDIO_STORE).clear();
      tx.oncomplete = () => resolve(true);
      tx.onerror = () => reject(tx.error);
    });
  }

  async function resetAll() {
    try {
      global.localStorage.removeItem(CONFIG_KEY);
      global.localStorage.removeItem(WISHES_KEY);
      await clearAllMedia();
      await clearCustomAudio();
    } catch {
      // ignore
    }
  }

  global.VesperStorage = {
    DEFAULT_CONFIG,
    DEFAULT_MEDIA,
    DEFAULT_WISHES,
    loadConfig,
    saveConfig,
    loadWishes,
    saveWishes,
    listMedia,
    putMedia,
    deleteMedia,
    clearAllMedia,
    saveCustomAudio,
    loadCustomAudio,
    clearCustomAudio,
    resetAll,
  };
})(window);
