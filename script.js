const canvas = document.getElementById("scene");
const ctx = canvas.getContext("2d");
const greetingEl = document.getElementById("greeting");
const recipientEl = document.getElementById("recipient");
const replayBtn = document.getElementById("replay");
const audioBtn = document.getElementById("audioToggle");

function getRecipientName() {
  const params = new URLSearchParams(window.location.search);
  const fromQuery = params.get("para") || params.get("nombre") || params.get("to");
  const fromHash = window.location.hash ? decodeURIComponent(window.location.hash.slice(1)) : "";
  const raw = (fromQuery || fromHash || "").replace(/[-_+]+/g, " ").trim();
  if (!raw) return "";
  return raw
    .split(/\s+/)
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

const recipientName = getRecipientName();
const headingNode = greetingEl.querySelector("h1");
const greetingLabel = recipientName ? `Feliz Navidad ${recipientName}` : "Feliz Navidad";

if (headingNode) {
  headingNode.textContent = greetingLabel;
} else {
  const firstTextNode = Array.from(greetingEl.childNodes).find(
    (n) => n.nodeType === Node.TEXT_NODE && n.textContent.trim()
  );
  if (firstTextNode) {
    firstTextNode.textContent = greetingLabel;
  } else {
    greetingEl.prepend(document.createTextNode(greetingLabel));
  }
}

recipientEl.innerHTML = `<span>•</span> Gracias por tu amistad!! <span>•</span>`;

let viewW = 0;
let viewH = 0;
let dpr = 1;

function resize() {
  dpr = Math.min(window.devicePixelRatio || 1, 2);
  viewW = window.innerWidth;
  viewH = window.innerHeight;
  canvas.width = Math.floor(viewW * dpr);
  canvas.height = Math.floor(viewH * dpr);
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
}

resize();
window.addEventListener("resize", resize);

// --- Solo "Feliz Navidad" (We Wish You a Merry Christmas) en piano suave ---
const FELIZ_NAVIDAD_PIANO = [
  [392.0, 0.46],
  [523.25, 0.46], [523.25, 0.23], [587.33, 0.23], [523.25, 0.23], [493.88, 0.23],
  [440.0, 0.46], [440.0, 0.46], [440.0, 0.46],
  [587.33, 0.46], [587.33, 0.23], [659.25, 0.23], [587.33, 0.23], [523.25, 0.23],
  [493.88, 0.46], [392.0, 0.46], [392.0, 0.46],
  [659.25, 0.46], [659.25, 0.23], [698.46, 0.23], [659.25, 0.23], [587.33, 0.23],
  [523.25, 0.46], [440.0, 0.46], [392.0, 0.23], [392.0, 0.23],
  [440.0, 0.46], [587.33, 0.46], [493.88, 0.46],
  [523.25, 1.05]
];

let audioCtx = null;
let masterGain = null;
let musicEnabled = true;
let pianoTimer = null;
let pianoIdx = 0;
let pianoEpoch = 0;
let pianoRunning = false;
let noiseBuffer = null;

// Audio real de Santa (coloca un MP3/OGG en ./assets/ho-ho-ho.mp3)
const SANTA_REAL_AUDIO_URL = "./assets/ho-ho-ho.mp3";
let santaAudioEl = null;
let santaRealReady = false;

function initSantaRealAudio() {
  if (santaAudioEl) return;
  const el = new Audio(SANTA_REAL_AUDIO_URL);
  el.preload = "auto";
  el.volume = 0.92;
  el.addEventListener("canplaythrough", () => {
    santaRealReady = true;
  });
  el.addEventListener("error", () => {
    santaRealReady = false;
  });
  santaAudioEl = el;
}
initSantaRealAudio();

function getNoiseBuffer() {
  if (!audioCtx) return null;
  if (noiseBuffer) return noiseBuffer;
  const len = audioCtx.sampleRate * 1.5;
  const buf = audioCtx.createBuffer(1, len, audioCtx.sampleRate);
  const data = buf.getChannelData(0);
  for (let i = 0; i < len; i++) {
    data[i] = Math.random() * 2 - 1;
  }
  noiseBuffer = buf;
  return buf;
}

function playPianoNote(freq, dur) {
  if (!audioCtx || !masterGain || !musicEnabled || audioCtx.state !== "running") return;
  const t0 = audioCtx.currentTime;

  const body = audioCtx.createOscillator();
  const hammer = audioCtx.createOscillator();
  const filter = audioCtx.createBiquadFilter();
  const env = audioCtx.createGain();
  const hammerGain = audioCtx.createGain();

  body.type = "triangle";
  body.frequency.setValueAtTime(freq, t0);

  hammer.type = "sine";
  hammer.frequency.setValueAtTime(freq * 2, t0);

  filter.type = "lowpass";
  filter.frequency.setValueAtTime(freq * 4.5, t0);
  filter.frequency.exponentialRampToValueAtTime(freq * 1.4, t0 + Math.min(dur, 0.7));

  hammerGain.gain.setValueAtTime(0.0001, t0);
  hammerGain.gain.linearRampToValueAtTime(0.18, t0 + 0.012);
  hammerGain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.16);

  env.gain.setValueAtTime(0.0001, t0);
  env.gain.linearRampToValueAtTime(0.32, t0 + 0.018);
  env.gain.exponentialRampToValueAtTime(0.0001, t0 + dur * 1.15);

  body.connect(filter);
  hammer.connect(hammerGain);
  hammerGain.connect(filter);
  filter.connect(env);
  env.connect(masterGain);

  body.start(t0);
  hammer.start(t0);
  body.stop(t0 + dur * 1.2);
  hammer.stop(t0 + dur * 1.2);
}

function playHoHoHoFallback() {
  if (!audioCtx || !masterGain || audioCtx.state !== "running") return;
  const t0 = audioCtx.currentTime;

  const syllables = [
    { offset: 0.00, dur: 0.25, fStart: 122, fPeak: 148, fEnd: 112, amp: 0.34 },
    { offset: 0.28, dur: 0.26, fStart: 132, fPeak: 162, fEnd: 120, amp: 0.38 },
    { offset: 0.58, dur: 0.54, fStart: 138, fPeak: 170, fEnd: 94,  amp: 0.44 }
  ];

  const nBuf = getNoiseBuffer();

  for (const s of syllables) {
    const start = t0 + s.offset;
    const end = start + s.dur;

    const lfo = audioCtx.createOscillator();
    const lfoGain = audioCtx.createGain();
    lfo.type = "sine";
    lfo.frequency.setValueAtTime(5.6, start);
    lfoGain.gain.setValueAtTime(4.2, start);
    lfo.connect(lfoGain);

    const pulse = audioCtx.createOscillator();
    const chest = audioCtx.createOscillator();
    pulse.type = "sawtooth";
    chest.type = "triangle";

    pulse.frequency.setValueAtTime(s.fStart, start);
    pulse.frequency.exponentialRampToValueAtTime(s.fPeak, start + s.dur * 0.22);
    pulse.frequency.exponentialRampToValueAtTime(s.fEnd, end);

    chest.frequency.setValueAtTime(s.fStart * 0.5, start);
    chest.frequency.exponentialRampToValueAtTime(s.fPeak * 0.5, start + s.dur * 0.22);
    chest.frequency.exponentialRampToValueAtTime(s.fEnd * 0.5, end);

    lfoGain.connect(pulse.frequency);

    const preLP = audioCtx.createBiquadFilter();
    preLP.type = "lowpass";
    preLP.frequency.setValueAtTime(980, start);

    const f1 = audioCtx.createBiquadFilter();
    f1.type = "bandpass";
    f1.frequency.setValueAtTime(490, start);
    f1.frequency.exponentialRampToValueAtTime(390, end);
    f1.Q.setValueAtTime(4.2, start);

    const f2 = audioCtx.createBiquadFilter();
    f2.type = "bandpass";
    f2.frequency.setValueAtTime(880, start);
    f2.frequency.exponentialRampToValueAtTime(720, end);
    f2.Q.setValueAtTime(5.0, start);

    const f1Gain = audioCtx.createGain();
    const f2Gain = audioCtx.createGain();
    f1Gain.gain.setValueAtTime(0.85, start);
    f2Gain.gain.setValueAtTime(0.32, start);

    const env = audioCtx.createGain();
    env.gain.setValueAtTime(0.0001, start);
    env.gain.linearRampToValueAtTime(s.amp, start + 0.055);
    env.gain.setValueAtTime(s.amp * 0.92, start + s.dur * 0.55);
    env.gain.exponentialRampToValueAtTime(0.0001, end);

    pulse.connect(preLP);
    chest.connect(preLP);
    preLP.connect(f1);
    preLP.connect(f2);
    f1.connect(f1Gain);
    f2.connect(f2Gain);
    f1Gain.connect(env);
    f2Gain.connect(env);
    env.connect(masterGain);

    if (nBuf) {
      const breath = audioCtx.createBufferSource();
      breath.buffer = nBuf;
      const bFilter = audioCtx.createBiquadFilter();
      bFilter.type = "bandpass";
      bFilter.frequency.setValueAtTime(1150, start);
      bFilter.Q.setValueAtTime(1.2, start);
      const bEnv = audioCtx.createGain();
      bEnv.gain.setValueAtTime(0.0001, start);
      bEnv.gain.linearRampToValueAtTime(s.amp * 0.22, start + 0.025);
      bEnv.gain.exponentialRampToValueAtTime(0.0001, start + 0.11);

      breath.connect(bFilter);
      bFilter.connect(bEnv);
      bEnv.connect(masterGain);
      breath.start(start);
      breath.stop(start + 0.13);
    }

    lfo.start(start);
    pulse.start(start);
    chest.start(start);

    lfo.stop(end + 0.03);
    pulse.stop(end + 0.03);
    chest.stop(end + 0.03);
  }
}

function playHoHoHo() {
  initSantaRealAudio();
  if (santaAudioEl && (santaRealReady || santaAudioEl.readyState >= 2)) {
    try {
      santaAudioEl.currentTime = 0;
      const p = santaAudioEl.play();
      if (p && typeof p.catch === "function") {
        p.catch(() => playHoHoHoFallback());
      }
      return;
    } catch {
      playHoHoHoFallback();
      return;
    }
  }
  playHoHoHoFallback();
}

function stopPianoLoop() {
  pianoEpoch += 1;
  pianoRunning = false;
  clearTimeout(pianoTimer);
  pianoTimer = null;
}

function schedulePianoNote(epoch = pianoEpoch) {
  if (epoch !== pianoEpoch || !musicEnabled || !audioCtx || audioCtx.state !== "running") {
    pianoRunning = false;
    return;
  }
  pianoRunning = true;

  const [freq, dur] = FELIZ_NAVIDAD_PIANO[pianoIdx % FELIZ_NAVIDAD_PIANO.length];
  playPianoNote(freq, dur);
  pianoIdx = (pianoIdx + 1) % FELIZ_NAVIDAD_PIANO.length;

  const pause = pianoIdx === 0 ? 1100 : dur * 1000;
  pianoTimer = setTimeout(() => schedulePianoNote(epoch), pause);
}

function syncAudioUi() {
  const running = Boolean(audioCtx && audioCtx.state === "running" && musicEnabled);
  audioBtn.classList.toggle("active", running);
  audioBtn.classList.toggle("muted", !running);
  audioBtn.title = running ? "Silenciar piano navideño" : "Activar piano navideño";
}

async function startPiano(resetSong = false) {
  const AudioContextClass = window.AudioContext || window.webkitAudioContext;
  if (!AudioContextClass) return;

  if (!audioCtx) {
    audioCtx = new AudioContextClass();
    masterGain = audioCtx.createGain();
    masterGain.gain.setValueAtTime(0.75, audioCtx.currentTime);
    masterGain.connect(audioCtx.destination);
    audioCtx.addEventListener("statechange", syncAudioUi);
  }

  if (audioCtx.state === "suspended") {
    await audioCtx.resume();
  }

  musicEnabled = true;
  masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
  masterGain.gain.setTargetAtTime(0.75, audioCtx.currentTime, 0.02);

  if (resetSong) {
    pianoIdx = 0;
  }

  stopPianoLoop();
  syncAudioUi();
  schedulePianoNote(pianoEpoch);
}

function toggleMusic() {
  if (musicEnabled && audioCtx && audioCtx.state === "running") {
    musicEnabled = false;
    stopPianoLoop();
    masterGain.gain.cancelScheduledValues(audioCtx.currentTime);
    masterGain.gain.setTargetAtTime(0.0001, audioCtx.currentTime, 0.03);
    syncAudioUi();
  } else {
    startPiano(false).catch(() => syncAudioUi());
  }
}

audioBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  toggleMusic();
});

startPiano(true).catch(() => syncAudioUi());

function unlockAudioOnGesture() {
  if (!musicEnabled) return;
  if (!audioCtx || audioCtx.state !== "running") {
    startPiano(false).catch(() => syncAudioUi());
  } else if (!pianoRunning) {
    schedulePianoNote(pianoEpoch);
  }
}

window.addEventListener("pointerdown", unlockAudioOnGesture, { passive: true });
window.addEventListener("keydown", unlockAudioOnGesture, { passive: true });

// --- Escena ---
const stars = Array.from({ length: 110 }, () => ({
  x: Math.random(),
  y: Math.random() * 0.68,
  r: 0.6 + Math.random() * 1.45,
  phase: Math.random() * Math.PI * 2
}));

const snow = Array.from({ length: 185 }, () => ({
  x: Math.random(),
  y: Math.random(),
  r: 1 + Math.random() * 2.5,
  vy: 0.038 + Math.random() * 0.078,
  phase: Math.random() * Math.PI * 2,
  alpha: 0.38 + Math.random() * 0.6
}));

const needles = Array.from({ length: 380 }, () => {
  const t = Math.pow(Math.random(), 0.85);
  const side = Math.random() < 0.5 ? -1 : 1;
  const edge = 0.66 + Math.random() * 0.34;
  return {
    t,
    side,
    edge,
    len: 4.5 + Math.random() * 6.5,
    angle: side * (0.45 + Math.random() * 0.5),
    shade: Math.random()
  };
});

const BULB_COLORS = ["#fff3b0", "#ff4d79", "#5cc8ff", "#ffb703", "#ff85b3", "#ffffff"];
const bulbs = Array.from({ length: 240 }, (_, i) => {
  const t = i / 240;
  const turns = 11.0;
  return {
    t,
    angle: t * Math.PI * 2 * turns + (Math.random() - 0.5) * 0.35,
    radius: (1 - t) * 0.9,
    color: BULB_COLORS[i % BULB_COLORS.length],
    size: 2.9 + Math.random() * 2.5,
    phase: Math.random() * Math.PI * 2,
    sparkle: i % 7 === 0
  };
});

const ORNAMENT_COLORS = ["#e11d48", "#facc15", "#38bdf8", "#f43f5e", "#e2e8f0", "#fb923c", "#a855f7"];
const ornaments = Array.from({ length: 112 }, (_, i) => {
  const t = 0.08 + (i / 112) * 0.85;
  const angle = i * 2.39996 + (Math.random() - 0.5) * 0.2;
  return {
    t,
    angle,
    radius: (1 - t) * 0.85,
    color: ORNAMENT_COLORS[i % ORNAMENT_COLORS.length],
    r: 4.6 + (i % 3) * 1.8
  };
});

const hangingOrnaments = Array.from({ length: 24 }, (_, i) => {
  const t = 0.14 + (i / 24) * 0.72;
  const angle = i * 2.25;
  const kinds = ["bell", "ball", "cane", "flake"];
  return {
    t,
    angle,
    radius: (1 - t) * 0.97,
    cordLen: 10 + (i % 3) * 3,
    kind: kinds[i % kinds.length],
    color: ORNAMENT_COLORS[i % ORNAMENT_COLORS.length],
    phase: i * 0.7
  };
});

const burstSparks = Array.from({ length: 95 }, (_, i) => {
  const angle = (i / 95) * Math.PI * 2 + (Math.random() - 0.5) * 0.14;
  return {
    angle,
    speed: 0.28 + Math.random() * 0.98,
    color: i % 2 === 0 ? "#fff3b0" : i % 3 === 0 ? "#ffd166" : "#ffffff",
    size: 1.8 + Math.random() * 3.4
  };
});

// Regalos en montículo orgánico bajo el árbol (sin fila recta, con capas y apilados)
const gifts = [
  { ox: -0.22, dy: -0.012, w: 0.098, h: 0.072, box: "#d91e36", ribbon: "#fde047", delay: 0.04, phase: 0.0, z: 0, baseTilt: -0.14 },
  { ox:  0.19, dy: -0.010, w: 0.104, h: 0.076, box: "#ea580c", ribbon: "#fffbeb", delay: 0.07, phase: 4.8, z: 0, baseTilt:  0.15 },
  { ox: -0.11, dy: -0.018, w: 0.088, h: 0.066, box: "#2563eb", ribbon: "#f8fafc", delay: 0.10, phase: 1.2, z: 1, baseTilt:  0.09 },
  { ox:  0.10, dy: -0.016, w: 0.090, h: 0.068, box: "#9333ea", ribbon: "#fef08a", delay: 0.13, phase: 3.6, z: 1, baseTilt: -0.11 },
  { ox: -0.29, dy:  0.014, w: 0.074, h: 0.056, box: "#0ea5e9", ribbon: "#fef08a", delay: 0.16, phase: 0.4, z: 2, baseTilt: -0.20 },
  { ox:  0.28, dy:  0.016, w: 0.078, h: 0.058, box: "#4f46e5", ribbon: "#fde047", delay: 0.18, phase: 5.8, z: 2, baseTilt:  0.19 },
  { ox: -0.02, dy:  0.020, w: 0.096, h: 0.070, box: "#16a34a", ribbon: "#fecdd3", delay: 0.20, phase: 2.4, z: 3, baseTilt: -0.04 },
  { ox: -0.17, dy:  0.024, w: 0.068, h: 0.050, box: "#f59e0b", ribbon: "#ffffff", delay: 0.23, phase: 1.8, z: 4, baseTilt:  0.16 },
  { ox:  0.17, dy:  0.023, w: 0.072, h: 0.052, box: "#e11d48", ribbon: "#e0f2fe", delay: 0.25, phase: 5.2, z: 4, baseTilt: -0.17 },
  { ox: -0.09, dy: -0.066, w: 0.060, h: 0.044, box: "#ec4899", ribbon: "#fde047", delay: 0.28, phase: 3.1, z: 5, baseTilt: -0.12 },
  { ox:  0.08, dy: -0.064, w: 0.062, h: 0.046, box: "#14b8a6", ribbon: "#fffbeb", delay: 0.30, phase: 4.1, z: 5, baseTilt:  0.13 }
];

let animStart = performance.now();
let lastFrameTime = animStart;
let resetLockFrames = 0;
let santaHitbox = null;
let santaPulse = 0;

function easeInOutCubic(x) {
  return x < 0.5 ? 4 * x * x * x : 1 - Math.pow(-2 * x + 2, 3) / 2;
}

function easeOutCubic(x) {
  return 1 - Math.pow(1 - x, 3);
}

function easeOutBounce(x) {
  const n1 = 7.5625;
  const d1 = 2.75;
  if (x < 1 / d1) return n1 * x * x;
  if (x < 2 / d1) return n1 * (x -= 1.5 / d1) * x + 0.75;
  if (x < 2.5 / d1) return n1 * (x -= 2.25 / d1) * x + 0.9375;
  return n1 * (x -= 2.625 / d1) * x + 0.984375;
}

function easeOutBack(x) {
  const c1 = 1.70158;
  const c3 = c1 + 1;
  return 1 + c3 * Math.pow(x - 1, 3) + c1 * Math.pow(x - 1, 2);
}

function roundRectPath(x, y, w, h, r) {
  const radius = Math.min(r, w / 2, h / 2);
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.arcTo(x + w, y, x + w, y + h, radius);
  ctx.arcTo(x + w, y + h, x, y + h, radius);
  ctx.arcTo(x, y + h, x, y, radius);
  ctx.arcTo(x, y, x + w, y, radius);
  ctx.closePath();
}

function fillCircle(x, y, r) {
  ctx.beginPath();
  ctx.arc(x, y, r, 0, Math.PI * 2);
  ctx.closePath();
  ctx.fill();
}

function getTimeline(elapsed) {
  const t = Math.max(0, elapsed);
  const treeBuild = Math.min(1, easeInOutCubic(t / 2.8));

  let orbP = -1;
  if (t >= 2.8 && t <= 6.0) {
    orbP = easeInOutCubic((t - 2.8) / 3.2);
  }

  let burstP = 0;
  if (t >= 6.0 && t <= 7.6) {
    burstP = 1 - (t - 6.0) / 1.6;
  }

  let starP = 0;
  if (t >= 6.0) {
    starP = Math.min(1, (t - 6.0) / 0.65);
  }

  let ribbonP = 0;
  if (t >= 6.3) {
    ribbonP = Math.min(1, easeOutCubic((t - 6.3) / 2.9));
  }

  const showGreeting = t >= 6.05;

  return { treeBuild, orbP, burstP, starP, ribbonP, showGreeting };
}

function drawSantaSleigh(now) {
  santaHitbox = null;

  const period = 19000;
  const flyDur = 8600;
  const totalElapsed = now - animStart + 3500;
  const phase = totalElapsed % period;
  if (phase > flyDur) return;

  const p = phase / flyDur;
  const x = -380 + p * (viewW + 760);
  const baseY = viewH * 0.22 + Math.sin(p * Math.PI * 2.2) * 22;
  const angle = Math.cos(p * Math.PI * 2.2) * 0.06;

  santaHitbox = {
    x: x - 125,
    y: baseY - 68,
    w: 425,
    h: 120
  };

  ctx.save();
  ctx.translate(x, baseY);
  ctx.rotate(angle);
  ctx.scale(1.15, 1.15);

  if (santaPulse > 0.02) {
    const g = ctx.createRadialGradient(90, 0, 10, 90, 0, 190 * santaPulse);
    g.addColorStop(0, `rgba(255, 240, 165, ${0.42 * santaPulse})`);
    g.addColorStop(1, "rgba(255, 240, 165, 0)");
    ctx.fillStyle = g;
    fillCircle(90, 0, 190 * santaPulse);
  }

  const trail = ctx.createLinearGradient(-260, 0, 220, 0);
  trail.addColorStop(0, "rgba(255, 224, 130, 0)");
  trail.addColorStop(0.75, "rgba(255, 238, 185, 0.35)");
  trail.addColorStop(1, "rgba(255, 248, 220, 0.6)");
  ctx.strokeStyle = trail;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.moveTo(-260, 18);
  ctx.quadraticCurveTo(-50, 14, 230, 8);
  ctx.stroke();

  const sackGrad = ctx.createLinearGradient(-98, -24, -48, 14);
  sackGrad.addColorStop(0, "#b45309");
  sackGrad.addColorStop(1, "#5c2408");
  ctx.fillStyle = sackGrad;
  ctx.beginPath();
  ctx.ellipse(-72, 2, 22, 16, -0.32, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#fde047";
  roundRectPath(-58, -14, 9, 5, 2);
  ctx.fill();

  const sleighGrad = ctx.createLinearGradient(-88, -10, -8, 22);
  sleighGrad.addColorStop(0, "#ef4444");
  sleighGrad.addColorStop(0.6, "#b91c1c");
  sleighGrad.addColorStop(1, "#6b1111");
  ctx.fillStyle = sleighGrad;
  ctx.beginPath();
  ctx.moveTo(-90, 0);
  ctx.quadraticCurveTo(-48, 24, -4, 8);
  ctx.lineTo(-16, 20);
  ctx.lineTo(-78, 20);
  ctx.closePath();
  ctx.fill();

  ctx.strokeStyle = "#facc15";
  ctx.lineWidth = 2.6;
  ctx.beginPath();
  ctx.moveTo(-92, 25);
  ctx.lineTo(-4, 25);
  ctx.quadraticCurveTo(8, 23, 10, 12);
  ctx.moveTo(-70, 20); ctx.lineTo(-70, 25);
  ctx.moveTo(-30, 20); ctx.lineTo(-30, 25);
  ctx.stroke();

  ctx.fillStyle = "#dc2626";
  roundRectPath(-56, -18, 29, 28, 9);
  ctx.fill();
  ctx.fillStyle = "#f8fafc";
  ctx.fillRect(-55, 6, 27, 4);
  ctx.fillStyle = "#111827";
  ctx.fillRect(-56, -4, 29, 4.5);
  ctx.fillStyle = "#facc15";
  ctx.fillRect(-45, -5, 6.5, 6.5);

  const wave = Math.sin(now * 0.014) * 0.35;
  ctx.save();
  ctx.translate(-33, -10);
  ctx.rotate(-0.4 + wave);
  ctx.strokeStyle = "#dc2626";
  ctx.lineWidth = 6;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(16, -8);
  ctx.stroke();
  ctx.fillStyle = "#1f2937";
  fillCircle(17, -9, 3.8);
  ctx.restore();

  ctx.fillStyle = "#fed7aa";
  fillCircle(-36, -24, 8.2);
  ctx.fillStyle = "rgba(244, 114, 182, 0.55)";
  fillCircle(-32, -23, 2.2);
  ctx.fillStyle = "#0f172a";
  fillCircle(-32, -26, 1.3);
  ctx.fillStyle = "#fb923c";
  fillCircle(-28.5, -24, 1.8);
  ctx.fillStyle = "#ffffff";
  fillCircle(-34, -17, 6.5);
  fillCircle(-41, -18, 5.5);
  ctx.strokeStyle = "#991b1b";
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(-33, -21, 2.4, 0.15 * Math.PI, 0.85 * Math.PI);
  ctx.stroke();

  ctx.fillStyle = "#ef4444";
  ctx.beginPath();
  ctx.moveTo(-47, -29);
  ctx.lineTo(-26, -29);
  ctx.lineTo(-44, -47);
  ctx.closePath();
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  roundRectPath(-48, -31, 23, 5, 2.5);
  ctx.fill();
  fillCircle(-45, -48, 4.2);

  ctx.strokeStyle = "rgba(254, 240, 138, 0.78)";
  ctx.lineWidth = 1.1;
  ctx.beginPath();
  ctx.moveTo(-15, 5);
  ctx.lineTo(255, -2);
  ctx.stroke();

  const reindeerOffsets = [
    { x: 38,  y: 9, scale: 0.96, leader: false },
    { x: 86,  y: 0, scale: 1.02, leader: false },
    { x: 134, y: 9, scale: 0.98, leader: false },
    { x: 184, y: 1, scale: 1.04, leader: false },
    { x: 236, y: 4, scale: 1.08, leader: true }
  ];

  for (let i = 0; i < reindeerOffsets.length; i++) {
    const r = reindeerOffsets[i];
    const legSwing = Math.sin(now * 0.015 + i * 1.1) * 6.5;
    const bob = Math.sin(now * 0.012 + i * 0.9) * 2.8;

    ctx.save();
    ctx.translate(r.x, r.y + bob);
    ctx.scale(r.scale, r.scale);

    ctx.strokeStyle = "#451a03";
    ctx.lineWidth = 2.8;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(-10, 6); ctx.lineTo(-15 + legSwing, 19);
    ctx.moveTo(-4, 6);  ctx.lineTo(-2 - legSwing * 0.6, 18);
    ctx.moveTo(8, 6);   ctx.lineTo(13 - legSwing, 19);
    ctx.moveTo(3, 6);   ctx.lineTo(5 + legSwing * 0.6, 18);
    ctx.stroke();

    ctx.strokeStyle = "#facc15";
    ctx.lineWidth = 1.5;
    ctx.beginPath();
    ctx.moveTo(-8, -5); ctx.lineTo(-8, 7);
    ctx.moveTo(8, -5);  ctx.lineTo(8, 7);
    ctx.stroke();

    const rGrad = ctx.createLinearGradient(-16, -7, 16, 8);
    rGrad.addColorStop(0, "#b46d3d");
    rGrad.addColorStop(1, "#5c2d12");
    ctx.fillStyle = rGrad;
    roundRectPath(-16, -6, 30, 14, 6.5);
    ctx.fill();

    ctx.fillStyle = "#f8fafc";
    fillCircle(-17, -3, 2.5);

    ctx.fillStyle = "#854923";
    ctx.beginPath();
    ctx.moveTo(9, -3);
    ctx.lineTo(19, -15);
    ctx.lineTo(28, -11);
    ctx.lineTo(18, 4);
    ctx.closePath();
    ctx.fill();
    ctx.beginPath();
    ctx.ellipse(25, -12, 7.8, 5.4, -0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#6b3819";
    ctx.beginPath();
    ctx.ellipse(19, -17, 4.2, 2, -0.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = "#ead3b0";
    ctx.lineWidth = 2.1;
    ctx.beginPath();
    ctx.moveTo(21, -16); ctx.lineTo(16, -29); ctx.lineTo(10, -32);
    ctx.moveTo(19, -24); ctx.lineTo(25, -28);
    ctx.moveTo(26, -16); ctx.lineTo(32, -28); ctx.lineTo(37, -31);
    ctx.stroke();

    ctx.fillStyle = "#0f172a";
    fillCircle(26, -13, 1.3);

    if (r.leader) {
      ctx.save();
      ctx.fillStyle = "#ef4444";
      ctx.shadowColor = "#ff4d6d";
      ctx.shadowBlur = 14;
      fillCircle(33, -11, 3.4);
      ctx.restore();
    } else {
      ctx.fillStyle = "#111827";
      fillCircle(33, -11, 1.9);
    }

    ctx.restore();
  }

  ctx.restore();
}

function drawReindeerLeft(now) {
  const groundY = viewH * 0.888;
  const x = Math.max(88, viewW * 0.135);
  const scale = Math.min(1.52, Math.max(1.0, Math.min(viewW, viewH) / 580));
  const breathe = Math.sin(now * 0.0028) * 1.9;
  const headNod = Math.sin(now * 0.0024) * 0.09;
  const earTwitch = Math.sin(now * 0.007) * 0.08;

  const blinkPhase = (now % 3800) / 3800;
  const isBlinking = blinkPhase > 0.94;

  const shadow = ctx.createRadialGradient(x, groundY + 4, 6, x, groundY + 4, 66 * scale);
  shadow.addColorStop(0, "rgba(15, 23, 42, 0.36)");
  shadow.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(x, groundY + 4, 66 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, groundY - breathe);
  ctx.scale(scale, scale);

  const drawLeg = (x0, x1, back) => {
    ctx.strokeStyle = back ? "#4a2511" : "#6b3819";
    ctx.lineWidth = 9;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(x0, -29);
    ctx.lineTo(x1, -5);
    ctx.stroke();
    ctx.fillStyle = "#111827";
    roundRectPath(x1 - 5.5, -7, 11, 7, 2.5);
    ctx.fill();
  };
  drawLeg(-22, -25, true);
  drawLeg(21, 20, true);
  drawLeg(-27, -30, false);
  drawLeg(31, 35, false);

  const bodyGrad = ctx.createLinearGradient(-42, -64, 42, -16);
  bodyGrad.addColorStop(0, "#c27a48");
  bodyGrad.addColorStop(0.55, "#8c4e26");
  bodyGrad.addColorStop(1, "#4a240e");
  ctx.fillStyle = bodyGrad;
  ctx.beginPath();
  ctx.ellipse(0, -42, 43, 23, -0.04, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(255, 237, 213, 0.25)";
  ctx.beginPath();
  ctx.ellipse(-4, -33, 19, 9, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "#f8fafc";
  ctx.beginPath();
  ctx.ellipse(-44, -48, 6.5, 4.2, -0.35, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(28, -56);
  ctx.rotate(headNod);

  const neckGrad = ctx.createLinearGradient(-12, -34, 15, 16);
  neckGrad.addColorStop(0, "#a86235");
  neckGrad.addColorStop(1, "#6b3819");
  ctx.fillStyle = neckGrad;
  ctx.beginPath();
  ctx.moveTo(-12, 6);
  ctx.lineTo(-4, -32);
  ctx.lineTo(14, -28);
  ctx.lineTo(8, 18);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.ellipse(9, -31, 21, 14, -0.14, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = "rgba(245, 217, 190, 0.42)";
  ctx.beginPath();
  ctx.ellipse(22, -27, 8.5, 6.5, -0.1, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(-4, -42);
  ctx.rotate(-0.62 + earTwitch);
  ctx.fillStyle = "#783f1d";
  ctx.beginPath();
  ctx.ellipse(0, 0, 9.5, 4.6, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = "#f9a8d4";
  ctx.beginPath();
  ctx.ellipse(0, 0, 5.2, 2.1, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.strokeStyle = "#ead3b0";
  ctx.lineWidth = 4.2;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(2, -42); ctx.lineTo(-6, -65); ctx.lineTo(-17, -73);
  ctx.moveTo(-3, -55); ctx.lineTo(7, -63);
  ctx.moveTo(10, -42); ctx.lineTo(18, -64); ctx.lineTo(28, -71);
  ctx.moveTo(14, -54); ctx.lineTo(6, -62);
  ctx.stroke();

  if (isBlinking) {
    ctx.strokeStyle = "#3b1d0c";
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.arc(13, -35, 3.2, 0.1 * Math.PI, 0.9 * Math.PI);
    ctx.stroke();
  } else {
    ctx.fillStyle = "#0f172a";
    fillCircle(13, -35, 3.3);
    ctx.fillStyle = "#ffffff";
    fillCircle(14.2, -36.2, 1.2);
  }

  ctx.save();
  ctx.fillStyle = "#ef4444";
  ctx.shadowColor = "#ff4d6d";
  ctx.shadowBlur = 14;
  fillCircle(28, -28, 5.6);
  ctx.fillStyle = "rgba(255,255,255,0.65)";
  fillCircle(26.5, -29.8, 1.8);
  ctx.restore();

  ctx.fillStyle = "#dc2626";
  roundRectPath(-12, -11, 29, 9.5, 4);
  ctx.fill();
  ctx.fillStyle = "#fef08a";
  ctx.fillRect(-6, -11, 3, 9.5);
  ctx.fillRect(9, -11, 3, 9.5);
  ctx.fillStyle = "#991b1b";
  roundRectPath(-9, -3, 9, 24, 3);
  ctx.fill();

  ctx.restore();
  ctx.restore();
}

function drawSnowmanRight(now) {
  const groundY = viewH * 0.888;
  const x = Math.min(viewW - 88, viewW * 0.865);
  const scale = Math.min(1.52, Math.max(1.0, Math.min(viewW, viewH) / 580));
  const bodySway = Math.sin(now * 0.0022) * 0.024;
  const armWaveL = Math.sin(now * 0.0055) * 0.36;
  const armWaveR = Math.cos(now * 0.0055 + 0.8) * 0.45;

  const shadow = ctx.createRadialGradient(x, groundY + 4, 6, x, groundY + 4, 58 * scale);
  shadow.addColorStop(0, "rgba(15, 23, 42, 0.36)");
  shadow.addColorStop(1, "rgba(15, 23, 42, 0)");
  ctx.fillStyle = shadow;
  ctx.beginPath();
  ctx.ellipse(x, groundY + 4, 58 * scale, 11 * scale, 0, 0, Math.PI * 2);
  ctx.fill();

  ctx.save();
  ctx.translate(x, groundY);
  ctx.rotate(bodySway);
  ctx.scale(scale, scale);

  const snowBall = (cy, r) => {
    const g = ctx.createRadialGradient(-r * 0.36, cy - r * 0.36, r * 0.12, 0, cy, r);
    g.addColorStop(0, "#ffffff");
    g.addColorStop(0.68, "#eef5fc");
    g.addColorStop(0.94, "#c6d6e8");
    g.addColorStop(1, "#a7bdd8");
    ctx.fillStyle = g;
    fillCircle(0, cy, r);
  };

  snowBall(-36, 39);
  snowBall(-85, 28.5);
  snowBall(-128, 21);

  ctx.save();
  ctx.translate(-25, -88);
  ctx.rotate(-0.26 + armWaveL);
  ctx.strokeStyle = "#5c361d";
  ctx.lineWidth = 4.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(-30, -15);
  ctx.lineTo(-40, -27);
  ctx.moveTo(-24, -12);
  ctx.lineTo(-34, -7);
  ctx.stroke();
  ctx.restore();

  ctx.save();
  ctx.translate(25, -88);
  ctx.rotate(0.22 + armWaveR);
  ctx.strokeStyle = "#5c361d";
  ctx.lineWidth = 4.8;
  ctx.lineCap = "round";
  ctx.beginPath();
  ctx.moveTo(0, 0);
  ctx.lineTo(32, -19);
  ctx.lineTo(43, -35);
  ctx.moveTo(26, -15);
  ctx.lineTo(37, -12);
  ctx.stroke();
  ctx.restore();

  ctx.fillStyle = "#dc2626";
  roundRectPath(-19, -108, 38, 8.5, 4);
  ctx.fill();
  ctx.fillStyle = "#991b1b";
  roundRectPath(7, -101, 9.5, 23, 3);
  ctx.fill();

  ctx.fillStyle = "#111827";
  roundRectPath(-28, -148, 56, 6.5, 3);
  ctx.fill();
  roundRectPath(-16, -175, 32, 29, 4);
  ctx.fill();
  ctx.fillStyle = "#facc15";
  ctx.fillRect(-16, -154, 32, 4.5);

  ctx.fillStyle = "#0f172a";
  fillCircle(-7.5, -132, 2.6);
  fillCircle(7.5, -132, 2.6);
  fillCircle(-5.5, -121, 1.4);
  fillCircle(0, -119.5, 1.4);
  fillCircle(5.5, -121, 1.4);
  fillCircle(0, -90, 3.1);
  fillCircle(0, -76, 3.1);
  fillCircle(0, -62, 3.1);

  const noseGrad = ctx.createLinearGradient(0, -129, 22, -124);
  noseGrad.addColorStop(0, "#fb923c");
  noseGrad.addColorStop(1, "#c2410c");
  ctx.fillStyle = noseGrad;
  ctx.beginPath();
  ctx.moveTo(0, -130);
  ctx.lineTo(22, -126.5);
  ctx.lineTo(0, -123);
  ctx.closePath();
  ctx.fill();

  ctx.restore();
}

function drawSkyAndGround(now) {
  const groundY = viewH * 0.855;

  const sky = ctx.createLinearGradient(0, 0, 0, groundY);
  sky.addColorStop(0, "#030816");
  sky.addColorStop(0.55, "#0c2246");
  sky.addColorStop(1, "#1a4172");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, viewW, viewH);

  for (const s of stars) {
    const twinkle = 0.3 + 0.7 * Math.abs(Math.sin(now * 0.002 + s.phase));
    ctx.fillStyle = `rgba(255, 252, 240, ${twinkle * 0.78})`;
    fillCircle(s.x * viewW, s.y * viewH, s.r);
  }

  const moonR = Math.max(24, Math.min(viewW, viewH) * 0.07);
  const moonX = viewW * 0.79;
  const moonY = viewH * 0.23;

  const halo = ctx.createRadialGradient(moonX, moonY, moonR * 0.2, moonX, moonY, moonR * 4.4);
  halo.addColorStop(0, "rgba(255, 252, 235, 0.96)");
  halo.addColorStop(0.32, "rgba(205, 230, 255, 0.25)");
  halo.addColorStop(1, "rgba(205, 230, 255, 0)");
  ctx.fillStyle = halo;
  fillCircle(moonX, moonY, moonR * 4.4);

  ctx.fillStyle = "#fffdf6";
  fillCircle(moonX, moonY, moonR);

  drawSantaSleigh(now);

  const snowGrad = ctx.createLinearGradient(0, groundY - 24, 0, viewH);
  snowGrad.addColorStop(0, "#f5f9ff");
  snowGrad.addColorStop(0.55, "#dce8f6");
  snowGrad.addColorStop(1, "#b8cbe2");
  ctx.fillStyle = snowGrad;
  ctx.beginPath();
  ctx.moveTo(0, groundY + 10);
  ctx.quadraticCurveTo(viewW * 0.5, groundY - 30, viewW, groundY + 10);
  ctx.lineTo(viewW, viewH);
  ctx.lineTo(0, viewH);
  ctx.closePath();
  ctx.fill();

  drawReindeerLeft(now);
  drawSnowmanRight(now);
}

function drawGifts(tl, now) {
  const { treeBuild, burstP } = tl;
  const cx = viewW * 0.5;
  const groundY = viewH * 0.865;
  const scaleBase = Math.min(viewW * 0.95, viewH * 1.1);

  const orderedGifts = [...gifts].sort((a, b) => a.z - b.z);

  for (const g of orderedGifts) {
    const localP = Math.max(0, Math.min(1, (treeBuild - g.delay) / 0.36));
    if (localP <= 0) continue;

    const drop = 1 - easeOutBounce(localP);
    const w = g.w * scaleBase;
    const h = g.h * scaleBase;
    const baseX = cx + g.ox * scaleBase;
    const baseY = groundY + g.dy * scaleBase;

    const burstKick = burstP > 0 ? Math.sin(burstP * Math.PI) * 12 : 0;
    const idleHop = localP >= 1 ? Math.abs(Math.sin(now * 0.0038 + g.phase)) * 4 : 0;
    const liftY = drop * h * 2.2 + burstKick + idleHop;

    const landingSquash = localP > 0.78 && localP < 1 ? Math.sin(((localP - 0.78) / 0.22) * Math.PI) * 0.16 : 0;
    const scaleX = 1 + landingSquash;
    const scaleY = 1 - landingSquash * 0.75;
    const tilt = g.baseTilt + Math.sin(now * 0.004 + g.phase) * 0.035 * (1 + burstP * 1.6);

    const shadowScale = Math.max(0.45, 1 - liftY / 48);
    ctx.fillStyle = "rgba(15, 23, 42, 0.24)";
    ctx.beginPath();
    ctx.ellipse(baseX, baseY + 2, w * 0.56 * shadowScale, 4.5 * shadowScale, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.save();
    ctx.translate(baseX, baseY - liftY);
    ctx.rotate(tilt);
    ctx.scale(scaleX, scaleY);

    const x = -w / 2;
    const y = -h;

    const boxGrad = ctx.createLinearGradient(x, y, x + w, y);
    boxGrad.addColorStop(0, "rgba(255,255,255,0.22)");
    boxGrad.addColorStop(0.15, g.box);
    boxGrad.addColorStop(0.78, g.box);
    boxGrad.addColorStop(1, "rgba(0, 0, 0, 0.42)");
    ctx.fillStyle = boxGrad;
    roundRectPath(x, y, w, h, 5);
    ctx.fill();

    const lidLift = -burstP * 5;
    const lidH = Math.max(6, h * 0.25);
    ctx.fillStyle = g.box;
    roundRectPath(x - 3, y + lidLift, w + 6, lidH, 4);
    ctx.fill();

    ctx.fillStyle = g.ribbon;
    roundRectPath(-w * 0.07, y + lidLift, w * 0.14, h - lidLift, 2);
    ctx.fill();
    roundRectPath(x - 3, y + lidLift + lidH * 0.34, w + 6, Math.max(3.5, lidH * 0.44), 2);
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(-w * 0.11, y + lidLift - 3, w * 0.1, lidH * 0.42, -0.35, 0, Math.PI * 2);
    ctx.ellipse(w * 0.11, y + lidLift - 3, w * 0.1, lidH * 0.42, 0.35, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = "#fffbeb";
    fillCircle(0, y + lidLift - 2, Math.max(2.6, w * 0.055));

    ctx.restore();
  }
}

function drawTree(now, tl) {
  const { treeBuild, orbP, burstP, starP, ribbonP } = tl;
  const cx = viewW * 0.5;
  const baseY = viewH * 0.842;
  const treeH = Math.min(viewH * 0.52, viewW * 0.56);
  const maxHalfW = Math.min(viewW * 0.29, viewH * 0.31);
  const trunkW = maxHalfW * 0.17;
  const trunkH = treeH * 0.12;
  const topY = baseY - trunkH * 0.35 - treeH * 0.94;
  const rotY = (now - animStart) * 0.0005;

  if (starP > 0.05) {
    const aura = ctx.createRadialGradient(cx, baseY - treeH * 0.48, 20, cx, baseY - treeH * 0.48, maxHalfW * 1.45);
    aura.addColorStop(0, `rgba(255, 224, 140, ${0.14 * starP})`);
    aura.addColorStop(0.6, `rgba(56, 189, 248, ${0.06 * starP})`);
    aura.addColorStop(1, "rgba(0, 0, 0, 0)");
    ctx.fillStyle = aura;
    fillCircle(cx, baseY - treeH * 0.48, maxHalfW * 1.45);
  }

  ctx.fillStyle = "rgba(10, 22, 42, 0.24)";
  ctx.beginPath();
  ctx.ellipse(cx, baseY + 4, maxHalfW * 0.96, 11, 0, 0, Math.PI * 2);
  ctx.fill();

  const trunkGrad = ctx.createLinearGradient(cx - trunkW / 2, 0, cx + trunkW / 2, 0);
  trunkGrad.addColorStop(0, "#2d180c");
  trunkGrad.addColorStop(0.45, "#6b3f22");
  trunkGrad.addColorStop(1, "#241208");
  ctx.fillStyle = trunkGrad;
  ctx.fillRect(cx - trunkW / 2, baseY - trunkH * 0.35, trunkW, trunkH);

  const tiers = 10;
  for (let i = 0; i < tiers; i++) {
    const t0 = i / tiers;
    const tierP = Math.max(0, Math.min(1, (treeBuild - t0 * 0.72) / 0.28));
    if (tierP <= 0) continue;

    const yBase = baseY - trunkH * 0.25 - t0 * treeH * 0.85;
    const yTip = yBase - (treeH / tiers) * 2.2 * tierP;
    const halfW = (1 - t0 * 0.86) * maxHalfW * tierP;

    const grad = ctx.createLinearGradient(cx - halfW, yTip, cx + halfW, yBase);
    grad.addColorStop(0, "#227a4b");
    grad.addColorStop(0.55, "#0e492c");
    grad.addColorStop(1, "#052214");

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(cx, yTip);

    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const st = s / steps;
      const notch = s < steps ? (s % 2 === 0 ? 0.85 : 1.04) : 1;
      ctx.lineTo(cx - halfW * st * notch, yTip + (yBase - yTip) * st);
    }
    ctx.quadraticCurveTo(cx, yBase + 10 * tierP, cx + halfW, yBase);
    for (let s = steps - 1; s >= 1; s--) {
      const st = s / steps;
      const notch = s < steps ? (s % 2 === 0 ? 0.85 : 1.04) : 1;
      ctx.lineTo(cx + halfW * st * notch, yTip + (yBase - yTip) * st);
    }
    ctx.closePath();
    ctx.fill();
  }

  ctx.lineCap = "round";
  for (const n of needles) {
    if (n.t > treeBuild) continue;
    const y = baseY - trunkH * 0.25 - n.t * treeH * 0.9;
    const halfW = (1 - n.t * 0.92) * maxHalfW;
    const x = cx + n.side * halfW * n.edge;
    ctx.strokeStyle = n.shade > 0.5 ? "#207346" : "#0b3a23";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(x, y);
    ctx.lineTo(x + Math.cos(n.angle) * n.len, y + Math.sin(n.angle) * n.len);
    ctx.stroke();
  }

  if (ribbonP > 0.005) {
    const ribbons = [
      { color: "#e11d48", turns: 5.0, phase: 0, width: 0.024 },
      { color: "#fbbf24", turns: 4.3, phase: Math.PI, width: 0.012 }
    ];
    for (const r of ribbons) {
      ctx.save();
      ctx.strokeStyle = r.color;
      ctx.lineWidth = Math.max(2.2, maxHalfW * r.width);
      ctx.shadowColor = r.color;
      ctx.shadowBlur = 9;
      ctx.beginPath();
      let started = false;

      const steps = 130;
      for (let i = 0; i <= steps; i++) {
        const t = (i / steps) * ribbonP;
        const angle = t * Math.PI * 2 * r.turns + rotY + r.phase;
        const z = Math.sin(angle);
        if (z < -0.25) {
          started = false;
          continue;
        }
        const x = cx + Math.cos(angle) * (1 - t * 0.92) * maxHalfW * 0.93;
        const y = baseY - trunkH * 0.25 - t * treeH * 0.89;
        if (!started) {
          ctx.moveTo(x, y);
          started = true;
        } else {
          ctx.lineTo(x, y);
        }
      }
      ctx.stroke();
      ctx.restore();
    }
  }

  const drawables = [];
  for (const h of hangingOrnaments) {
    if (h.t > treeBuild) continue;
    const theta = h.angle + rotY;
    const z = Math.sin(theta);
    if (z < -0.1) continue;
    drawables.push({
      kind: "hanging",
      subKind: h.kind,
      z,
      x: cx + Math.cos(theta) * h.radius * maxHalfW,
      y: baseY - trunkH * 0.25 - h.t * treeH * 0.89,
      cordLen: h.cordLen * (0.75 + 0.25 * ((z + 0.1) / 1.1)),
      color: h.color,
      swing: Math.sin(now * 0.003 + h.phase) * 0.14
    });
  }

  for (const o of ornaments) {
    if (o.t > treeBuild) continue;
    const theta = o.angle + rotY;
    const z = Math.sin(theta);
    if (z < -0.15) continue;
    drawables.push({
      kind: "ornament",
      z,
      x: cx + Math.cos(theta) * o.radius * maxHalfW,
      y: baseY - trunkH * 0.25 - o.t * treeH * 0.89,
      r: o.r * (0.72 + 0.35 * ((z + 0.15) / 1.15)),
      color: o.color
    });
  }

  for (const b of bulbs) {
    if (b.t > treeBuild) continue;
    const theta = b.angle + rotY;
    const z = Math.sin(theta);
    if (z < -0.22) continue;
    const pulse = 0.55 + 0.45 * Math.sin(now * 0.0085 + b.phase);
    drawables.push({
      kind: "bulb",
      z,
      x: cx + Math.cos(theta) * b.radius * maxHalfW,
      y: baseY - trunkH * 0.25 - b.t * treeH * 0.89,
      r: b.size * (0.65 + 0.45 * ((z + 0.22) / 1.22)),
      color: b.color,
      alpha: ((z + 0.22) / 1.22) * pulse,
      sparkle: b.sparkle
    });
  }

  drawables.sort((a, b) => a.z - b.z);

  for (const d of drawables) {
    if (d.kind === "hanging") {
      const xBot = d.x + Math.sin(d.swing) * d.cordLen;
      const yBot = d.y + Math.cos(d.swing) * d.cordLen;
      ctx.strokeStyle = "rgba(255, 232, 163, 0.9)";
      ctx.lineWidth = 1.3;
      ctx.beginPath();
      ctx.moveTo(d.x, d.y);
      ctx.lineTo(xBot, yBot);
      ctx.stroke();

      ctx.save();
      ctx.translate(xBot, yBot);
      ctx.rotate(d.swing);
      if (d.subKind === "bell") {
        ctx.fillStyle = "#facc15";
        ctx.beginPath();
        ctx.arc(0, 4, 4.8, Math.PI, 0);
        ctx.lineTo(6.4, 9.5);
        ctx.lineTo(-6.4, 9.5);
        ctx.closePath();
        ctx.fill();
      } else if (d.subKind === "cane") {
        ctx.strokeStyle = "#ffffff";
        ctx.lineWidth = 3.4;
        ctx.beginPath();
        ctx.moveTo(0, 10.5);
        ctx.lineTo(0, 3);
        ctx.arc(3, 3, 3, Math.PI, 0);
        ctx.stroke();
        ctx.strokeStyle = "#ef4444";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.moveTo(0, 8.5);
        ctx.lineTo(0, 5);
        ctx.stroke();
      } else if (d.subKind === "flake") {
        ctx.strokeStyle = "#e0f2fe";
        ctx.lineWidth = 1.5;
        for (let k = 0; k < 3; k++) {
          const a = (k * Math.PI) / 3;
          ctx.beginPath();
          ctx.moveTo(Math.cos(a) * -5.2, 5 + Math.sin(a) * -5.2);
          ctx.lineTo(Math.cos(a) * 5.2, 5 + Math.sin(a) * 5.2);
          ctx.stroke();
        }
      } else {
        const gGrad = ctx.createRadialGradient(-1.6, 3.5, 1, 0, 5, 5.5);
        gGrad.addColorStop(0, "#ffffff");
        gGrad.addColorStop(0.3, d.color);
        gGrad.addColorStop(1, "rgba(15, 23, 42, 0.75)");
        ctx.fillStyle = gGrad;
        fillCircle(0, 5, 5.5);
      }
      ctx.restore();
    } else if (d.kind === "ornament") {
      ctx.fillStyle = "#fde68a";
      ctx.fillRect(d.x - 1.8, d.y - d.r - 2.4, 3.6, 3);

      const grad = ctx.createRadialGradient(d.x - d.r * 0.32, d.y - d.r * 0.32, d.r * 0.1, d.x, d.y, d.r);
      grad.addColorStop(0, "#ffffff");
      grad.addColorStop(0.28, d.color);
      grad.addColorStop(1, "rgba(10, 15, 25, 0.78)");
      ctx.fillStyle = grad;
      fillCircle(d.x, d.y, d.r);
    } else {
      ctx.save();
      ctx.globalAlpha = Math.min(1, d.alpha * 1.15);
      ctx.fillStyle = d.color;
      ctx.shadowColor = d.color;
      ctx.shadowBlur = d.r * 4.8;
      fillCircle(d.x, d.y, d.r);

      ctx.fillStyle = "#ffffff";
      fillCircle(d.x, d.y, d.r * 0.42);

      if (d.sparkle && d.alpha > 0.68) {
        const sp = d.r * 2.5 * d.alpha;
        ctx.strokeStyle = "rgba(255, 252, 232, 0.85)";
        ctx.lineWidth = 1.1;
        ctx.beginPath();
        ctx.moveTo(d.x - sp, d.y);
        ctx.lineTo(d.x + sp, d.y);
        ctx.moveTo(d.x, d.y - sp);
        ctx.lineTo(d.x, d.y + sp);
        ctx.stroke();
      }
      ctx.restore();
    }
  }

  if (orbP >= 0 && orbP <= 1) {
    const trailSteps = 45;
    for (let i = 0; i < trailSteps; i++) {
      const f = i / trailSteps;
      const p = orbP - f * 0.22;
      if (p < 0) continue;

      const angle = p * Math.PI * 2 * 4.5 - Math.PI * 0.5;
      const rad = (1 - p * 0.92) * maxHalfW * 1.05;
      const ox = cx + Math.cos(angle) * rad;
      const oy = baseY - trunkH * 0.3 - p * (baseY - trunkH * 0.3 - topY);

      ctx.save();
      ctx.globalAlpha = (1 - f) * 0.95;
      ctx.fillStyle = i < 4 ? "#ffffff" : "#ffe082";
      ctx.shadowColor = "#ffd166";
      ctx.shadowBlur = i < 4 ? 26 : 14;
      fillCircle(ox, oy, Math.max(1.5, (1 - f) * 7.5));
      ctx.restore();
    }
  }

  if (burstP > 0.01) {
    const progress = 1 - burstP;
    const spread = easeOutCubic(progress) * Math.min(viewW, viewH) * 0.34;

    ctx.save();
    for (const sp of burstSparks) {
      const sx = cx + Math.cos(sp.angle) * spread * sp.speed;
      const sy = topY + Math.sin(sp.angle) * spread * sp.speed * 0.72;
      ctx.globalAlpha = burstP * 0.95;
      ctx.fillStyle = sp.color;
      ctx.shadowColor = "#ffd166";
      ctx.shadowBlur = 16;
      fillCircle(sx, sy, sp.size * (0.4 + burstP * 0.8));
    }

    const flash = ctx.createRadialGradient(cx, topY, 2, cx, topY, 95 * burstP + 10);
    flash.addColorStop(0, `rgba(255, 250, 220, ${burstP * 0.95})`);
    flash.addColorStop(1, "rgba(255, 220, 130, 0)");
    ctx.fillStyle = flash;
    fillCircle(cx, topY, 95 * burstP + 10);
    ctx.restore();
  }

  if (starP > 0.01) {
    const s = easeOutBack(starP);
    const glow = 0.92 + 0.14 * Math.sin(now * 0.005);
    const starR = Math.max(13, maxHalfW * 0.12) * s;

    ctx.save();
    ctx.translate(cx, topY);
    ctx.fillStyle = "#fff4bd";
    ctx.shadowColor = "#ffd166";
    ctx.shadowBlur = 32 * glow;
    ctx.beginPath();
    for (let i = 0; i < 10; i++) {
      const r = i % 2 === 0 ? starR : starR * 0.43;
      const a = (i * Math.PI) / 5 - Math.PI / 2;
      if (i === 0) ctx.moveTo(Math.cos(a) * r, Math.sin(a) * r);
      else ctx.lineTo(Math.cos(a) * r, Math.sin(a) * r);
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }
}

function drawSnow(now, dt) {
  ctx.fillStyle = "#ffffff";
  for (const f of snow) {
    f.y += f.vy * dt;
    if (f.y > 1.05) {
      f.y = -0.05;
      f.x = Math.random();
    }
    const x = (f.x + Math.sin(now * 0.001 + f.phase) * 0.015) * viewW;
    ctx.globalAlpha = f.alpha;
    fillCircle(x, f.y * viewH, f.r);
  }
  ctx.globalAlpha = 1;
}

function isPointInSanta(px, py) {
  if (!santaHitbox) return false;
  return (
    px >= santaHitbox.x &&
    px <= santaHitbox.x + santaHitbox.w &&
    py >= santaHitbox.y &&
    py <= santaHitbox.y + santaHitbox.h
  );
}

canvas.addEventListener("pointermove", (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  canvas.style.cursor = isPointInSanta(px, py) ? "pointer" : "default";
});

canvas.addEventListener("pointerdown", (e) => {
  const rect = canvas.getBoundingClientRect();
  const px = e.clientX - rect.left;
  const py = e.clientY - rect.top;
  if (!isPointInSanta(px, py)) return;

  santaPulse = 1;
  const triggerHo = () => playHoHoHo();

  if (!audioCtx) {
    startPiano(false).then(triggerHo).catch(() => triggerHo());
  } else if (audioCtx.state === "suspended") {
    audioCtx.resume().then(triggerHo).catch(() => triggerHo());
  } else {
    triggerHo();
  }
});

function loop(now) {
  const dt = Math.min(0.05, Math.max(0.001, (now - lastFrameTime) / 1000));
  lastFrameTime = now;
  santaPulse = Math.max(0, santaPulse - dt * 1.8);

  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

  const elapsed = (now - animStart) / 1000;
  const tl = getTimeline(elapsed);

  drawSkyAndGround(now);
  drawGifts(tl, now);
  drawTree(now, tl);
  drawSnow(now, dt);

  if (resetLockFrames > 0) {
    resetLockFrames -= 1;
    greetingEl.classList.remove("visible");
    if (resetLockFrames === 0) {
      greetingEl.style.transition = "";
    }
  } else {
    greetingEl.classList.toggle("visible", tl.showGreeting);
  }

  requestAnimationFrame(loop);
}

function replayAnimation() {
  const now = performance.now();
  animStart = now;
  lastFrameTime = now;

  greetingEl.style.transition = "none";
  greetingEl.classList.remove("visible");
  resetLockFrames = 2;

  if (musicEnabled) {
    startPiano(true).catch(() => syncAudioUi());
  }
}

replayBtn.addEventListener("click", (e) => {
  e.stopPropagation();
  replayAnimation();
});

requestAnimationFrame(loop);