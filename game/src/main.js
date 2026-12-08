// Harbor Derby boot: keyboard and mouse input, the frame loop and
// deterministic demo scenes used for the entry screenshots.

import { Match } from "./match.js";
import { drawMatch, TITLE_BUTTONS } from "./render.js";
import { DerbyAudio } from "./audio.js";

const canvas = document.getElementById("pitch");
const ctx = canvas.getContext("2d");
const audio = new DerbyAudio();
const match = new Match(audio);

const keys = new Set();
const pressed = new Set();
const view = { time: 0, mouseX: 900, mouseY: 400, mouseAim: false };
let shootWasHeld = false;
let lastMouseMoveAt = -10;

const scene = new URLSearchParams(location.hash.replace(/^#/, "")).get("scene");
if (scene) {
  match.stageDemoScene(scene);
  view.mouseAim = scene === "play";
  view.mouseX = 1085;
  view.mouseY = 352;
}

function canvasPoint(event) {
  const rect = canvas.getBoundingClientRect();
  return {
    x: ((event.clientX - rect.left) / rect.width) * canvas.width,
    y: ((event.clientY - rect.top) / rect.height) * canvas.height,
  };
}

canvas.addEventListener("mousemove", (event) => {
  const point = canvasPoint(event);
  view.mouseX = point.x;
  view.mouseY = point.y;
  view.mouseAim = true;
  lastMouseMoveAt = view.time;
});

canvas.addEventListener("mousedown", (event) => {
  audio.ensureStarted();
  const point = canvasPoint(event);
  view.mouseX = point.x;
  view.mouseY = point.y;
  if (match.state === "title") {
    for (const button of TITLE_BUTTONS) {
      const inside = point.x >= button.x && point.x <= button.x + button.w
        && point.y >= button.y && point.y <= button.y + button.h;
      if (!inside) continue;
      if (button.difficulty >= 0) {
        match.difficulty = button.difficulty;
        audio.uiClick();
      } else {
        match.startMatch(match.difficulty);
      }
      return;
    }
    return;
  }
  if (match.state === "fulltime") {
    match.startMatch(match.difficulty);
    return;
  }
  // A click during play passes toward the clicked point.
  pressed.add("MousePass");
});

window.addEventListener("keydown", (event) => {
  const code = event.code;
  if (["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)) {
    event.preventDefault();
  }
  if (!event.repeat) pressed.add(code);
  keys.add(code);
  audio.ensureStarted();
  if (code === "KeyM" && !event.repeat) audio.setMuted(!audio.muted);
  if (code === "KeyP" && !event.repeat && match.state !== "title") match.paused = !match.paused;
  if (code === "Enter" && !event.repeat) {
    if (match.state === "title" || match.state === "fulltime") match.startMatch(match.difficulty);
  }
  if (match.state === "title" && ["Digit1", "Digit2", "Digit3"].includes(code)) {
    match.difficulty = Number(code.slice(-1)) - 1;
  }
});

window.addEventListener("keyup", (event) => {
  keys.delete(event.code);
});

function readInput() {
  let moveX = 0;
  let moveY = 0;
  if (keys.has("KeyA") || keys.has("ArrowLeft")) moveX -= 1;
  if (keys.has("KeyD") || keys.has("ArrowRight")) moveX += 1;
  if (keys.has("KeyW") || keys.has("ArrowUp")) moveY -= 1;
  if (keys.has("KeyS") || keys.has("ArrowDown")) moveY += 1;
  const shootHeld = keys.has("KeyK") || keys.has("KeyX");
  const input = {
    moveX,
    moveY,
    sprint: keys.has("ShiftLeft") || keys.has("ShiftRight"),
    passPressed: pressed.has("KeyJ") || pressed.has("KeyZ") || pressed.has("MousePass"),
    throughPressed: pressed.has("KeyL") || pressed.has("KeyC"),
    tacklePressed: pressed.has("KeyL") || pressed.has("KeyC"),
    switchPressed: pressed.has("Space"),
    shootHeld,
    shootReleased: shootWasHeld && !shootHeld,
    aimX: view.mouseX,
    aimY: view.mouseY,
    mouseAim: view.mouseAim && view.time - lastMouseMoveAt < 6,
  };
  shootWasHeld = shootHeld;
  pressed.clear();
  return input;
}

let lastTimestamp = performance.now();
function frame(timestamp) {
  const dt = Math.min(0.05, (timestamp - lastTimestamp) / 1000);
  lastTimestamp = timestamp;
  view.time += dt;
  if (!scene) match.update(dt, readInput());
  else pressed.clear();
  drawMatch(ctx, match, view);
  requestAnimationFrame(frame);
}
requestAnimationFrame(frame);

// A small handle for automated play-testing in a real browser.
window.harborDerby = { match, audio, view };
