/* Vesper Reel — Client-Side 1280x720 Canvas2D -> MediaRecorder (.webm) Video Exporter */
(function (global) {
  "use strict";

  function loadImage(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.crossOrigin = "anonymous";
      img.onload = () => resolve(img);
      img.onerror = (e) => reject(e);
      img.src = src;
    });
  }

  function drawCover(ctx, img, w, h, progress, motion) {
    const scaleBase = Math.max(w / (img.naturalWidth || w), h / (img.naturalHeight || h));
    let zoom = 1.0 + 0.08 * progress;
    let panX = 0;
    if (motion === "kb-zoom-out") zoom = 1.08 - 0.08 * progress;
    if (motion === "kb-pan-left") { zoom = 1.09; panX = (0.5 - progress) * w * 0.045; }
    if (motion === "kb-pan-right") { zoom = 1.09; panX = (progress - 0.5) * w * 0.045; }

    const dw = (img.naturalWidth || w) * scaleBase * zoom;
    const dh = (img.naturalHeight || h) * scaleBase * zoom;
    ctx.drawImage(img, (w - dw) / 2 + panX, (h - dh) / 2, dw, dh);
  }

  function wrapLines(ctx, text, maxWidth) {
    const words = String(text || "").split(/\s+/).filter(Boolean);
    const lines = [];
    let current = "";
    for (const word of words) {
      const next = current ? `${current} ${word}` : word;
      if (ctx.measureText(next).width > maxWidth && current) {
        lines.push(current);
        current = word;
      } else {
        current = next;
      }
    }
    if (current) lines.push(current);
    return lines.slice(0, 3);
  }

  function waitFrame(ms) {
    return new Promise((resolve) => global.setTimeout(resolve, ms));
  }

  async function exportReelWebM(config, mediaItems, onProgress) {
    if (typeof global.MediaRecorder === "undefined" || !HTMLCanvasElement.prototype.captureStream) {
      throw new Error("Video export requires Chrome, Edge, or Firefox with MediaRecorder support.");
    }

    const width = 1280;
    const height = 720;
    const fps = 30;
    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");

    const mimeCandidates = ["video/webm;codecs=vp9", "video/webm;codecs=vp8", "video/webm"];
    const mimeType = mimeCandidates.find((m) => MediaRecorder.isTypeSupported(m)) || "video/webm";
    const stream = canvas.captureStream(fps);
    const recorder = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 3_500_000 });
    const chunks = [];
    recorder.ondataavailable = (evt) => {
      if (evt.data && evt.data.size > 0) chunks.push(evt.data);
    };

    const done = new Promise((resolve) => {
      recorder.onstop = () => resolve(new Blob(chunks, { type: "video/webm" }));
    });

    const imageSlides = [];
    for (const item of mediaItems) {
      if (item.kind !== "image") continue;
      try {
        const img = await loadImage(item.displaySrc || item.src);
        imageSlides.push({ item, img });
      } catch {
        // Skip unreadable images cleanly
      }
    }

    const scenes = [
      { type: "title", durMs: 2800 },
      ...imageSlides.map((s) => ({ type: "image", durMs: Math.min(8000, Math.max(2500, (Number(s.item.duration) || 4) * 1000)), ...s })),
      { type: "outro", durMs: 3200 },
    ];
    const totalMs = scenes.reduce((acc, s) => acc + s.durMs, 0);
    let elapsedMs = 0;

    recorder.start();
    const frameMs = Math.round(1000 / fps);

    for (const scene of scenes) {
      const frames = Math.max(1, Math.round(scene.durMs / frameMs));
      for (let f = 0; f < frames; f += 1) {
        const p = f / frames;
        ctx.fillStyle = "#11100e";
        ctx.fillRect(0, 0, width, height);

        if (scene.type === "title") {
          const alpha = Math.min(1, p * 2.2) * Math.min(1, (1 - p) * 3.0);
          ctx.save();
          ctx.globalAlpha = Math.max(0, alpha);
          ctx.fillStyle = "#c8a45d";
          ctx.font = "600 18px system-ui, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText((config.eyebrow || "BIRTHDAY TRIBUTE").toUpperCase(), width / 2, height / 2 - 64);
          ctx.fillStyle = "#f4efe6";
          ctx.font = "400 72px Georgia, serif";
          ctx.fillText(`Happy Birthday, ${config.friendName}.`, width / 2, height / 2 + 12);
          ctx.fillStyle = "rgba(244,239,230,0.72)";
          ctx.font = "400 22px system-ui, Segoe UI, sans-serif";
          ctx.fillText(`From ${config.fromName}`, width / 2, height / 2 + 68);
          ctx.restore();
        } else if (scene.type === "image") {
          drawCover(ctx, scene.img, width, height, p, scene.item.motion || "kb-zoom-in");
          const grad = ctx.createLinearGradient(0, height * 0.45, 0, height);
          grad.addColorStop(0, "rgba(12,11,10,0)");
          grad.addColorStop(1, "rgba(12,11,10,0.78)");
          ctx.fillStyle = grad;
          ctx.fillRect(0, 0, width, height);

          ctx.fillStyle = "#d8b56f";
          ctx.font = "600 16px system-ui, Segoe UI, sans-serif";
          ctx.textAlign = "left";
          const meta = [scene.item.date, scene.item.location].filter(Boolean).join("  ·  ").toUpperCase();
          if (meta) ctx.fillText(meta, 64, height - 114);

          ctx.fillStyle = "#f4efe6";
          ctx.font = "400 34px Georgia, serif";
          const lines = wrapLines(ctx, scene.item.caption || scene.item.name, width - 140);
          lines.forEach((line, idx) => ctx.fillText(line, 64, height - 70 + idx * 40));

          const fade = p < 0.1 ? 1 - p / 0.1 : p > 0.9 ? (p - 0.9) / 0.1 : 0;
          if (fade > 0) {
            ctx.fillStyle = `rgba(17,16,14,${fade})`;
            ctx.fillRect(0, 0, width, height);
          }
        } else {
          const alpha = Math.min(1, p * 2.5);
          ctx.save();
          ctx.globalAlpha = alpha;
          ctx.strokeStyle = "#c8a45d";
          ctx.lineWidth = 1.5;
          ctx.strokeRect(80, 80, width - 160, height - 160);
          ctx.fillStyle = "#c8a45d";
          ctx.font = "600 17px system-ui, Segoe UI, sans-serif";
          ctx.textAlign = "center";
          ctx.fillText(`CHAPTER ${config.age || ""}`, width / 2, height / 2 - 64);
          ctx.fillStyle = "#f4efe6";
          ctx.font = "400 54px Georgia, serif";
          ctx.fillText("Here is to your best year yet.", width / 2, height / 2 + 8);
          ctx.fillStyle = "rgba(244,239,230,0.72)";
          ctx.font = "400 22px system-ui, Segoe UI, sans-serif";
          ctx.fillText(`With love, ${config.fromName}`, width / 2, height / 2 + 66);
          ctx.restore();
        }

        elapsedMs += frameMs;
        if (onProgress && f % 3 === 0) {
          onProgress(Math.min(0.99, elapsedMs / totalMs), `Rendering ${scene.type} scene...`);
        }
        await waitFrame(frameMs);
      }
    }

    recorder.stop();
    const blob = await done;
    if (onProgress) onProgress(1, "Complete! Downloading .webm video...");
    return blob;
  }

  global.VesperExporter = { exportReelWebM };
})(window);
