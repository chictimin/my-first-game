const TOTAL_ROUNDS = 3;
const SHOW_DURATION_MS = 5000;
const MAX_DISTANCE = Math.sqrt(255 * 255 * 3);

const startScreen = document.getElementById("start-screen");
const pickerScreen = document.getElementById("picker-screen");
const resultScreen = document.getElementById("result-screen");
const finalScreen = document.getElementById("final-screen");

const roundInfo = document.getElementById("round-info");
const roundNumEl = document.getElementById("round-num");
const progressTrack = document.getElementById("progress-track");
const progressBar = document.getElementById("progress-bar");

const svSquare = document.getElementById("sv-square");
const svCursor = document.getElementById("sv-cursor");
const hueSlider = document.getElementById("hue-slider");
const hueCursor = document.getElementById("hue-cursor");
const pickerPreview = document.getElementById("picker-preview");
const targetSwatch = document.getElementById("target-swatch");
const chosenSwatch = document.getElementById("chosen-swatch");
const roundScoreEl = document.getElementById("round-score");
const finalScoreEl = document.getElementById("final-score");

const startBtn = document.getElementById("start-btn");
const submitBtn = document.getElementById("submit-btn");
const nextBtn = document.getElementById("next-btn");
const restartBtn = document.getElementById("restart-btn");

let currentRound = 0;
let scores = [];
let targetColor = null;
let hideTimer = null;

let hue = 0;
let saturation = 0;
let value = 50;
let isDraggingSV = false;
let isDraggingHue = false;

let audioCtx = null;
let tickIntervalId = null;

function randomColor() {
  return {
    r: Math.floor(Math.random() * 256),
    g: Math.floor(Math.random() * 256),
    b: Math.floor(Math.random() * 256),
  };
}

function rgbToHex({ r, g, b }) {
  return "#" + [r, g, b].map((v) => v.toString(16).padStart(2, "0")).join("");
}

function hsvToRgb(h, s, v) {
  s /= 100;
  v /= 100;
  const c = v * s;
  const x = c * (1 - Math.abs(((h / 60) % 2) - 1));
  const m = v - c;
  let r1 = 0;
  let g1 = 0;
  let b1 = 0;

  if (h < 60) [r1, g1, b1] = [c, x, 0];
  else if (h < 120) [r1, g1, b1] = [x, c, 0];
  else if (h < 180) [r1, g1, b1] = [0, c, x];
  else if (h < 240) [r1, g1, b1] = [0, x, c];
  else if (h < 300) [r1, g1, b1] = [x, 0, c];
  else [r1, g1, b1] = [c, 0, x];

  return {
    r: Math.round((r1 + m) * 255),
    g: Math.round((g1 + m) * 255),
    b: Math.round((b1 + m) * 255),
  };
}

function clamp(v, min, max) {
  return Math.max(min, Math.min(max, v));
}

function getContrastTextColor({ r, g, b }) {
  const brightness = (r * 299 + g * 587 + b * 114) / 1000;
  return brightness > 150 ? "#111111" : "#ffffff";
}

function applyRevealTheme(rgb) {
  const textColor = getContrastTextColor(rgb);
  const trackColor =
    textColor === "#111111" ? "rgba(17,17,17,0.25)" : "rgba(255,255,255,0.25)";
  document.body.style.backgroundColor = rgbToHex(rgb);
  document.body.style.color = textColor;
  progressTrack.style.background = trackColor;
  progressBar.style.background = textColor;
}

function clearRevealTheme() {
  document.body.style.backgroundColor = "";
  document.body.style.color = "";
  progressTrack.style.background = "";
  progressBar.style.background = "";
}

function ensureAudioContext() {
  if (!audioCtx) {
    audioCtx = new (window.AudioContext || window.webkitAudioContext)();
  }
  if (audioCtx.state === "suspended") {
    audioCtx.resume();
  }
}

function playTone(
  freq,
  { startOffset = 0, duration = 0.15, type = "sine", peakGain = 0.25, attack = 0.02 } = {}
) {
  if (!audioCtx) return;
  const now = audioCtx.currentTime + startOffset;
  const osc = audioCtx.createOscillator();
  const gain = audioCtx.createGain();
  osc.type = type;
  osc.frequency.value = freq;
  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(peakGain, now + attack);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
  osc.connect(gain);
  gain.connect(audioCtx.destination);
  osc.start(now);
  osc.stop(now + duration + 0.05);
}

function playTick(freq) {
  playTone(freq, { duration: 0.09, attack: 0.005 });
}

function playFanfare() {
  const notes = [523.25, 659.25, 783.99, 1046.5];
  notes.forEach((freq, i) => {
    playTone(freq, {
      startOffset: i * 0.12,
      duration: i === notes.length - 1 ? 0.5 : 0.15,
      type: "square",
      peakGain: 0.3,
    });
  });
}

function playDing() {
  playTone(1318.51, { duration: 0.25, peakGain: 0.2 });
  playTone(1046.5, { startOffset: 0.15, duration: 0.35, peakGain: 0.18 });
}

function playAww() {
  const notes = [392.0, 369.99, 349.23, 311.13];
  notes.forEach((freq, i) => {
    playTone(freq, {
      startOffset: i * 0.22,
      duration: 0.3,
      type: "sawtooth",
      peakGain: 0.22,
    });
  });
}

function playRoundSound(score) {
  if (score >= 90) playFanfare();
  else if (score >= 80) playDing();
  else if (score < 60) playAww();
}

function startTickTock() {
  let tickCount = 0;
  const tick = () => {
    playTick(tickCount % 2 === 0 ? 1200 : 850);
    tickCount += 1;
  };
  tick();
  tickIntervalId = setInterval(tick, 1000);
}

function stopTickTock() {
  clearInterval(tickIntervalId);
  tickIntervalId = null;
}

function colorDistanceScore(a, b) {
  const dr = a.r - b.r;
  const dg = a.g - b.g;
  const db = a.b - b.b;
  const distance = Math.sqrt(dr * dr + dg * dg + db * db);
  return Math.round(100 * (1 - distance / MAX_DISTANCE));
}

function setScreen(screen) {
  [startScreen, pickerScreen, resultScreen, finalScreen].forEach((el) => {
    el.classList.toggle("hidden", el !== screen);
  });
}

function startGame() {
  currentRound = 0;
  scores = [];
  roundInfo.classList.remove("hidden");
  progressTrack.classList.remove("hidden");
  startRound();
}

function startRound() {
  currentRound += 1;
  roundNumEl.textContent = currentRound;

  targetColor = randomColor();
  applyRevealTheme(targetColor);

  setScreen(null);

  progressBar.classList.remove("animate");
  progressBar.style.width = "100%";
  // force reflow so the width reset applies before the transition starts
  void progressBar.offsetWidth;
  progressBar.classList.add("animate");
  progressBar.style.width = "0%";

  startTickTock();
  hideTimer = setTimeout(showPicker, SHOW_DURATION_MS);
}

function getChosenColor() {
  return hsvToRgb(hue, saturation, value);
}

function updateSVCursor() {
  svCursor.style.left = `${saturation}%`;
  svCursor.style.top = `${100 - value}%`;
}

function updateHueCursor() {
  hueCursor.style.left = `${(hue / 360) * 100}%`;
}

function updateSVBackground() {
  svSquare.style.backgroundColor = rgbToHex(hsvToRgb(hue, 100, 100));
}

function updatePickerPreview() {
  pickerPreview.style.background = rgbToHex(getChosenColor());
}

function updateSVFromEvent(e) {
  const rect = svSquare.getBoundingClientRect();
  const x = clamp(e.clientX - rect.left, 0, rect.width);
  const y = clamp(e.clientY - rect.top, 0, rect.height);
  saturation = (x / rect.width) * 100;
  value = (1 - y / rect.height) * 100;
  updateSVCursor();
  updatePickerPreview();
}

function updateHueFromEvent(e) {
  const rect = hueSlider.getBoundingClientRect();
  const x = clamp(e.clientX - rect.left, 0, rect.width);
  hue = (x / rect.width) * 360;
  updateHueCursor();
  updateSVBackground();
  updatePickerPreview();
}

function showPicker() {
  stopTickTock();
  clearRevealTheme();
  hue = 0;
  saturation = 0;
  value = 50;
  updateSVBackground();
  updateSVCursor();
  updateHueCursor();
  updatePickerPreview();
  setScreen(pickerScreen);
}

function submitGuess() {
  const chosenColor = getChosenColor();
  const score = Math.max(0, colorDistanceScore(targetColor, chosenColor));
  scores.push(score);
  playRoundSound(score);

  targetSwatch.style.background = rgbToHex(targetColor);
  chosenSwatch.style.background = rgbToHex(chosenColor);
  roundScoreEl.textContent = `이번 라운드 점수: ${score}점`;

  setScreen(resultScreen);
}

function nextRound() {
  if (currentRound < TOTAL_ROUNDS) {
    startRound();
  } else {
    showFinal();
  }
}

function showFinal() {
  const average = Math.round(
    scores.reduce((sum, s) => sum + s, 0) / scores.length
  );
  roundInfo.classList.add("hidden");
  progressTrack.classList.add("hidden");
  finalScoreEl.textContent = `평균 점수: ${average}점 (${scores.join(", ")}점)`;
  setScreen(finalScreen);
}

function restartGame() {
  clearTimeout(hideTimer);
  stopTickTock();
  clearRevealTheme();
  roundInfo.classList.add("hidden");
  progressTrack.classList.add("hidden");
  setScreen(startScreen);
}

svSquare.addEventListener("pointerdown", (e) => {
  isDraggingSV = true;
  svSquare.setPointerCapture(e.pointerId);
  updateSVFromEvent(e);
});
svSquare.addEventListener("pointermove", (e) => {
  if (isDraggingSV) updateSVFromEvent(e);
});
svSquare.addEventListener("pointerup", () => {
  isDraggingSV = false;
});
svSquare.addEventListener("pointercancel", () => {
  isDraggingSV = false;
});

hueSlider.addEventListener("pointerdown", (e) => {
  isDraggingHue = true;
  hueSlider.setPointerCapture(e.pointerId);
  updateHueFromEvent(e);
});
hueSlider.addEventListener("pointermove", (e) => {
  if (isDraggingHue) updateHueFromEvent(e);
});
hueSlider.addEventListener("pointerup", () => {
  isDraggingHue = false;
});
hueSlider.addEventListener("pointercancel", () => {
  isDraggingHue = false;
});

startBtn.addEventListener("click", () => {
  ensureAudioContext();
  startGame();
});
submitBtn.addEventListener("click", submitGuess);
nextBtn.addEventListener("click", nextRound);
restartBtn.addEventListener("click", restartGame);
