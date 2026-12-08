// Harbor Derby rendering: floodlit pitch, crowd, kits, ball, HUD and screens.
// Everything is drawn on canvas; there are no image assets.

import { PITCH, KITS, pitchCenterY } from "./teams.js";
import { TEAM_SHORT, resultHeadline } from "./commentary.js";

const W = 1280;
const H = 800;

function roundRect(ctx, x, y, w, h, r) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.arcTo(x + w, y, x + w, y + h, r);
  ctx.arcTo(x + w, y + h, x, y + h, r);
  ctx.arcTo(x, y + h, x, y, r);
  ctx.arcTo(x, y, x + w, y, r);
  ctx.closePath();
}

function seededDots(count, seedStart) {
  const dots = [];
  let seed = seedStart;
  const next = () => {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    return seed / 4294967296;
  };
  for (let i = 0; i < count; i++) dots.push([next(), next(), next()]);
  return dots;
}

const CROWD_TOP = seededDots(520, 987654);
const CROWD_BOTTOM = seededDots(520, 192837);
const CROWD_COLORS = ["#f4d8a8", "#9fd8e8", "#e88f6a", "#dfe9f5", "#7fb069", "#f2c14e", "#c9b8e8"];

export function drawMatch(ctx, match, view) {
  ctx.clearRect(0, 0, W, H);
  drawStadium(ctx, match, view.time);
  drawPitch(ctx);
  drawGoals(ctx);
  drawAimGuide(ctx, match, view);
  const sorted = [...match.players].sort((a, b) => a.y - b.y);
  for (const p of sorted) drawPlayer(ctx, match, p, view.time);
  drawBall(ctx, match);
  drawParticles(ctx, match);
  drawScoreboard(ctx, match);
  drawCommentaryFeed(ctx, match);
  drawStaminaAndCharge(ctx, match);
  if (match.banner && match.state !== "title" && match.state !== "fulltime") drawBanner(ctx, match);
  if (match.state === "title") drawTitleScreen(ctx, match, view);
  if (match.state === "fulltime") drawFullTimeScreen(ctx, match);
  if (match.paused) drawPaused(ctx);
}

function drawStadium(ctx, match, time) {
  const sky = ctx.createLinearGradient(0, 0, 0, H);
  sky.addColorStop(0, "#0a2436");
  sky.addColorStop(0.55, "#0d3a4a");
  sky.addColorStop(1, "#071c28");
  ctx.fillStyle = sky;
  ctx.fillRect(0, 0, W, H);

  // Floodlight glow in the corners.
  for (const [x, y] of [[70, 46], [1210, 46], [70, 754], [1210, 754]]) {
    const glow = ctx.createRadialGradient(x, y, 4, x, y, 210);
    glow.addColorStop(0, "rgba(255,244,196,0.5)");
    glow.addColorStop(1, "rgba(255,244,196,0)");
    ctx.fillStyle = glow;
    ctx.fillRect(x - 210, y - 210, 420, 420);
    ctx.fillStyle = "#fff3c4";
    for (let r = 0; r < 2; r++) {
      for (let c = 0; c < 4; c++) {
        ctx.beginPath();
        ctx.arc(x - 18 + c * 12, y - 7 + r * 14, 4, 0, Math.PI * 2);
        ctx.fill();
      }
    }
  }

  drawCrowdBand(ctx, CROWD_TOP, 8, 44, 1264, 58, time, match);
  drawCrowdBand(ctx, CROWD_BOTTOM, 8, 700, 1264, 58, time + 2.4, match);

  // Advertising boards carry the invented derby sponsors.
  const boards = ["HARBOR DERBY", "TIDE & TIMBER", "EMBER ROAST CO.", "NORTH PIER FERRY", "LANTERN ALE"];
  ctx.font = "700 17px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  boards.forEach((text, i) => {
    const x = 84 + i * 222;
    ctx.fillStyle = i % 2 ? "#123c4e" : "#0e7c86";
    roundRect(ctx, x, 74, 212, 26, 6);
    ctx.fill();
    ctx.fillStyle = "#eaf6ff";
    ctx.fillText(text, x + 106, 92);
  });
}

function drawCrowdBand(ctx, dots, x, y, w, h, time, match) {
  ctx.fillStyle = "#102f42";
  roundRect(ctx, x, y, w, h, 10);
  ctx.fill();
  const excitement = match.state === "goal" || match.state === "fulltime" ? 1 : 0.35;
  dots.forEach(([fx, fy, pick], i) => {
    const bounce = Math.abs(Math.sin(time * (2.2 + excitement * 3) + i * 0.7)) * (2 + excitement * 5);
    ctx.fillStyle = CROWD_COLORS[Math.floor(pick * CROWD_COLORS.length)];
    ctx.beginPath();
    ctx.arc(x + 8 + fx * (w - 16), y + 8 + fy * (h - 16) - bounce, 3.1, 0, Math.PI * 2);
    ctx.fill();
  });
}

function drawPitch(ctx) {
  const { left, right, top, bottom } = PITCH;
  const stripes = 12;
  for (let i = 0; i < stripes; i++) {
    ctx.fillStyle = i % 2 ? "#1d8a4c" : "#177245";
    const x = left - 34 + (i * (right - left + 68)) / stripes;
    ctx.fillRect(x, top - 22, (right - left + 68) / stripes + 1, bottom - top + 44);
  }
  const shade = ctx.createLinearGradient(0, top - 22, 0, bottom + 22);
  shade.addColorStop(0, "rgba(255,255,255,0.10)");
  shade.addColorStop(0.5, "rgba(255,255,255,0)");
  shade.addColorStop(1, "rgba(0,0,0,0.16)");
  ctx.fillStyle = shade;
  ctx.fillRect(left - 34, top - 22, right - left + 68, bottom - top + 44);

  ctx.strokeStyle = "rgba(248,255,248,0.92)";
  ctx.lineWidth = 3;
  ctx.strokeRect(left, top, right - left, bottom - top);
  ctx.beginPath();
  ctx.moveTo(640, top);
  ctx.lineTo(640, bottom);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(640, pitchCenterY(), 74, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = "#f8fff8";
  ctx.beginPath();
  ctx.arc(640, pitchCenterY(), 4, 0, Math.PI * 2);
  ctx.fill();

  for (const side of [0, 1]) {
    const lineX = side === 0 ? left : right;
    const dir = side === 0 ? 1 : -1;
    // Penalty box, six-yard box, spot and arc.
    ctx.strokeRect(
      side === 0 ? lineX : lineX - 150, pitchCenterY() - 132, 150, 264,
    );
    ctx.strokeRect(
      side === 0 ? lineX : lineX - 58, pitchCenterY() - 66, 58, 132,
    );
    ctx.beginPath();
    ctx.arc(lineX + dir * 108, pitchCenterY(), 4, 0, Math.PI * 2);
    ctx.fill();
    ctx.beginPath();
    ctx.arc(lineX + dir * 108, pitchCenterY(), 62, dir > 0 ? -0.94 : Math.PI - 0.94, dir > 0 ? 0.94 : Math.PI + 0.94);
    ctx.stroke();
    // Corner arcs.
    for (const cy of [top, bottom]) {
      const start = cy === top
        ? (dir > 0 ? 0 : Math.PI / 2)
        : (dir > 0 ? -Math.PI / 2 : Math.PI);
      ctx.beginPath();
      ctx.arc(lineX, cy, 14, start, start + Math.PI / 2);
      ctx.stroke();
    }
  }
}

function drawGoals(ctx) {
  for (const side of [0, 1]) {
    const lineX = side === 0 ? PITCH.left : PITCH.right;
    const dir = side === 0 ? -1 : 1;
    const depth = 34;
    const topY = pitchCenterY() - PITCH.goalHalf;
    const botY = pitchCenterY() + PITCH.goalHalf;
    // Net box with a simple mesh.
    ctx.fillStyle = "rgba(240,248,255,0.16)";
    ctx.fillRect(Math.min(lineX, lineX + dir * depth), topY, depth, botY - topY);
    ctx.strokeStyle = "rgba(240,248,255,0.35)";
    ctx.lineWidth = 1;
    for (let i = 1; i < 5; i++) {
      const x = lineX + (dir * depth * i) / 5;
      ctx.beginPath(); ctx.moveTo(x, topY); ctx.lineTo(x, botY); ctx.stroke();
    }
    for (let i = 1; i < 9; i++) {
      const y = topY + ((botY - topY) * i) / 9;
      ctx.beginPath();
      ctx.moveTo(lineX, y); ctx.lineTo(lineX + dir * depth, y); ctx.stroke();
    }
    ctx.strokeStyle = "#ffffff";
    ctx.lineWidth = 5;
    ctx.beginPath();
    ctx.moveTo(lineX, topY);
    ctx.lineTo(lineX + dir * depth, topY + 8);
    ctx.lineTo(lineX + dir * depth, botY - 8);
    ctx.lineTo(lineX, botY);
    ctx.stroke();
    ctx.fillStyle = "#ffffff";
    for (const y of [topY, botY]) {
      ctx.beginPath(); ctx.arc(lineX, y, 5, 0, Math.PI * 2); ctx.fill();
    }
  }
}

function drawAimGuide(ctx, match, view) {
  const carrier = match.carrier();
  if (!carrier || carrier.team !== 0 || match.state !== "play" || match.demo) return;
  const aim = view.mouseAim
    ? { x: view.mouseX, y: view.mouseY }
    : { x: carrier.x + carrier.faceX * 150, y: carrier.y + carrier.faceY * 150 };
  ctx.save();
  ctx.strokeStyle = match.charging ? "rgba(255,209,102,0.95)" : "rgba(255,255,255,0.55)";
  ctx.lineWidth = match.charging ? 4 : 2.5;
  ctx.setLineDash([8, 8]);
  ctx.beginPath();
  ctx.moveTo(match.ball.x, match.ball.y);
  ctx.lineTo(aim.x, aim.y);
  ctx.stroke();
  ctx.setLineDash([]);
  ctx.beginPath();
  ctx.arc(aim.x, aim.y, 9, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
}

function drawPlayer(ctx, match, p, time) {
  const kit = KITS[p.team];
  const speed = Math.hypot(p.vx, p.vy);
  const stride = Math.sin(p.runPhase) * Math.min(1, speed / 180);
  const celebrating = p.celebrate > 0;
  const bob = celebrating ? Math.abs(Math.sin(time * 9 + p.id)) * 9 : Math.abs(stride) * 2.2;

  // Shadow and selection ring.
  ctx.fillStyle = "rgba(0,0,0,0.28)";
  ctx.beginPath();
  ctx.ellipse(p.x, p.y + 17, 15, 5, 0, 0, Math.PI * 2);
  ctx.fill();
  if (!match.demo && match.state !== "title" && p.id === match.selectedId) {
    ctx.strokeStyle = "#ffd166";
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 17, 21 + Math.sin(time * 6) * 2, 8, 0, 0, Math.PI * 2);
    ctx.stroke();
    ctx.fillStyle = "#ffd166";
    ctx.beginPath();
    ctx.moveTo(p.x - 7, p.y - 46 - bob);
    ctx.lineTo(p.x + 7, p.y - 46 - bob);
    ctx.lineTo(p.x, p.y - 36 - bob);
    ctx.closePath();
    ctx.fill();
  }
  if (match.ball.owner === p.id) {
    ctx.strokeStyle = "rgba(255,255,255,0.75)";
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.ellipse(p.x, p.y + 17, 17, 6.5, 0, 0, Math.PI * 2);
    ctx.stroke();
  }

  const lean = clamp(p.vx * 0.012, -4, 4);
  const hipY = p.y + 4 - bob;
  const shoulderY = p.y - 17 - bob;

  // Legs with socks and boots, swinging with the run cycle.
  for (const sideSign of [-1, 1]) {
    const swing = stride * 11 * sideSign;
    const footX = p.x + sideSign * 6 + swing + lean;
    const footY = p.y + 17 - Math.max(0, stride * sideSign) * 5;
    ctx.strokeStyle = kit.skin[p.index];
    ctx.lineWidth = 6;
    ctx.lineCap = "round";
    ctx.beginPath();
    ctx.moveTo(p.x + sideSign * 5, hipY);
    ctx.lineTo(footX, footY - 6);
    ctx.stroke();
    ctx.strokeStyle = kit.socks;
    ctx.lineWidth = 6.5;
    ctx.beginPath();
    ctx.moveTo(footX, footY - 7);
    ctx.lineTo(footX, footY - 1);
    ctx.stroke();
    ctx.fillStyle = "#14181d";
    ctx.beginPath();
    ctx.ellipse(footX + p.faceX * 3, footY, 6, 3.2, 0, 0, Math.PI * 2);
    ctx.fill();
  }

  // Shorts and shirt with trim stripe and number.
  ctx.fillStyle = kit.shorts;
  roundRect(ctx, p.x - 10 + lean * 0.4, hipY - 5, 20, 13, 5);
  ctx.fill();
  ctx.fillStyle = p.role === "GK" ? (p.team === 0 ? "#f2c14e" : "#7c5cbf") : kit.shirt;
  roundRect(ctx, p.x - 12 + lean * 0.7, shoulderY, 24, 24, 8);
  ctx.fill();
  ctx.fillStyle = kit.trim;
  ctx.fillRect(p.x - 12 + lean * 0.7, shoulderY + 15, 24, 4);
  ctx.fillStyle = p.team === 0 ? "#ffffff" : "#ffffff";
  ctx.font = "800 11px 'Trebuchet MS', sans-serif";
  ctx.textAlign = "center";
  ctx.fillText(String(p.number), p.x + lean * 0.7, shoulderY + 13);

  // Arms: pumping when running, raised when celebrating.
  ctx.strokeStyle = kit.skin[p.index];
  ctx.lineWidth = 5.5;
  for (const sideSign of [-1, 1]) {
    const handX = celebrating
      ? p.x + sideSign * 17
      : p.x + sideSign * 14 - stride * 8 * sideSign + lean;
    const handY = celebrating ? shoulderY - 17 : shoulderY + 15;
    ctx.beginPath();
    ctx.moveTo(p.x + sideSign * 11 + lean * 0.7, shoulderY + 5);
    ctx.lineTo(handX, handY);
    ctx.stroke();
  }

  // Head and hair.
  ctx.fillStyle = kit.skin[p.index];
  ctx.beginPath();
  ctx.arc(p.x + lean, shoulderY - 9, 8.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.fillStyle = ["#2b2118", "#14100c", "#5a3d22", "#201812", "#3d2b18", "#100d0a"][p.index];
  ctx.beginPath();
  ctx.arc(p.x + lean, shoulderY - 12, 8.5, Math.PI * 1.02, Math.PI * 1.98);
  ctx.fill();

  // Name tag for the carrier and the controlled player.
  if (match.ball.owner === p.id || (!match.demo && p.id === match.selectedId && match.state === "play")) {
    ctx.font = "700 12px 'Trebuchet MS', sans-serif";
    const label = `${p.number} ${p.name}`;
    const w = ctx.measureText(label).width + 14;
    ctx.fillStyle = "rgba(4,26,36,0.78)";
    roundRect(ctx, p.x - w / 2, p.y - 68 - bob, w, 19, 9);
    ctx.fill();
    ctx.fillStyle = "#ffffff";
    ctx.fillText(label, p.x, p.y - 54 - bob);
  }
}

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }

function drawBall(ctx, match) {
  const b = match.ball;
  const lift = b.z;
  ctx.fillStyle = "rgba(0,0,0,0.32)";
  ctx.beginPath();
  ctx.ellipse(b.x, b.y + 6, 10 - Math.min(4, lift * 0.03), 4, 0, 0, Math.PI * 2);
  ctx.fill();
  const r = 9 + Math.min(5, lift * 0.045);
  const cy = b.y - lift * 0.72;
  const grad = ctx.createRadialGradient(b.x - 3, cy - 4, 2, b.x, cy, r + 2);
  grad.addColorStop(0, "#ffffff");
  grad.addColorStop(0.72, "#eef3f6");
  grad.addColorStop(1, "#b9c6cf");
  ctx.fillStyle = grad;
  ctx.beginPath();
  ctx.arc(b.x, cy, r, 0, Math.PI * 2);
  ctx.fill();
  ctx.strokeStyle = "rgba(20,30,40,0.35)";
  ctx.lineWidth = 1;
  ctx.stroke();
  // Pentagon patches rotate with the spin.
  ctx.fillStyle = "#17202a";
  for (let i = 0; i < 5; i++) {
    const a = b.spin + (i * Math.PI * 2) / 5;
    const px = b.x + Math.cos(a) * r * 0.58;
    const py = cy + Math.sin(a) * r * 0.58;
    ctx.beginPath();
    ctx.arc(px, py, r * 0.24, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.beginPath();
  ctx.arc(b.x, cy, r * 0.3, 0, Math.PI * 2);
  ctx.fill();
}

function drawParticles(ctx, match) {
  for (const part of match.particles) {
    const fade = 1 - part.age / part.life;
    if (part.kind === "grass") {
      ctx.fillStyle = `hsla(${part.hue}, 55%, 38%, ${fade})`;
      ctx.fillRect(part.x, part.y, 4, 3);
    } else {
      ctx.save();
      ctx.translate(part.x, part.y);
      ctx.rotate(part.spin);
      ctx.globalAlpha = fade;
      ctx.fillStyle = part.color;
      ctx.fillRect(-5, -2.5, 10, 5);
      ctx.restore();
      ctx.globalAlpha = 1;
    }
  }
}

function drawScoreboard(ctx, match) {
  const x = 398;
  const y = 16;
  ctx.fillStyle = "rgba(4,26,36,0.88)";
  roundRect(ctx, x, y, 484, 64, 14);
  ctx.fill();
  ctx.strokeStyle = "rgba(174,226,255,0.35)";
  ctx.lineWidth = 1.5;
  ctx.stroke();

  ctx.textAlign = "center";
  ctx.fillStyle = "#18b7c4";
  roundRect(ctx, x + 14, y + 11, 58, 32, 8);
  ctx.fill();
  ctx.fillStyle = "#e4572e";
  roundRect(ctx, x + 412, y + 11, 58, 32, 8);
  ctx.fill();
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 19px 'Trebuchet MS', sans-serif";
  ctx.fillText(TEAM_SHORT[0], x + 43, y + 34);
  ctx.fillText(TEAM_SHORT[1], x + 441, y + 34);
  ctx.font = "700 14px 'Trebuchet MS', sans-serif";
  ctx.fillText("Harbor City", x + 138, y + 34);
  ctx.fillText("Ember United", x + 348, y + 34);
  ctx.font = "900 30px 'Trebuchet MS', sans-serif";
  ctx.fillText(`${match.score[0]} — ${match.score[1]}`, x + 242, y + 36);
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 15px 'Trebuchet MS', sans-serif";
  const clock = match.state === "title" ? "DERBY DAY" : match.clockLabel();
  ctx.fillText(clock, x + 242, y + 57);
}

function drawCommentaryFeed(ctx, match) {
  if (match.state === "title" || match.feed.length === 0) return;
  ctx.textAlign = "left";
  match.feed.slice(0, 3).forEach((item, i) => {
    const y = 724 + i * 24;
    ctx.fillStyle = `rgba(4,26,36,${0.92 - i * 0.14})`;
    const text = `${item.at}  ${item.text}`;
    ctx.font = "600 15px 'Trebuchet MS', sans-serif";
    const w = ctx.measureText(text).width + 24;
    roundRect(ctx, 26, y - 17, w, 23, 11);
    ctx.fill();
    ctx.fillStyle = i === 0 ? "#ffffff" : "rgba(234,246,255,0.75)";
    ctx.fillText(text, 38, y);
  });
}

function drawStaminaAndCharge(ctx, match) {
  if (match.demo || match.state === "title" || match.state === "fulltime") return;
  const me = match.selected();
  const x = 1032;
  const y = 724;
  ctx.fillStyle = "rgba(4,26,36,0.78)";
  roundRect(ctx, x, y - 20, 222, 58, 12);
  ctx.fill();
  ctx.textAlign = "left";
  ctx.fillStyle = "#ffffff";
  ctx.font = "700 13px 'Trebuchet MS', sans-serif";
  ctx.fillText(`${me.number} ${me.name} · stamina`, x + 12, y - 2);
  ctx.fillStyle = "rgba(255,255,255,0.22)";
  roundRect(ctx, x + 12, y + 6, 198, 9, 5);
  ctx.fill();
  ctx.fillStyle = me.stamina > 0.3 ? "#37d67a" : "#ffcf4d";
  roundRect(ctx, x + 12, y + 6, 198 * me.stamina, 9, 5);
  ctx.fill();
  if (match.charging) {
    ctx.fillStyle = "rgba(255,255,255,0.22)";
    roundRect(ctx, x + 12, y + 21, 198, 9, 5);
    ctx.fill();
    ctx.fillStyle = match.charge > 0.86 ? "#ff5a4d" : "#ffd166";
    roundRect(ctx, x + 12, y + 21, 198 * match.charge, 9, 5);
    ctx.fill();
  }
  // Controls reminder, bottom centre.
  ctx.textAlign = "center";
  ctx.fillStyle = "rgba(234,246,255,0.82)";
  ctx.font = "600 14px 'Trebuchet MS', sans-serif";
  ctx.fillText("WASD move · Shift sprint · J pass · K hold to shoot · L through / tackle · Space switch · mouse aims", 640, 788);
}

function drawBanner(ctx, match) {
  ctx.save();
  ctx.textAlign = "center";
  const scale = match.banner === "GOAL!" ? 1.25 : 1;
  ctx.font = `900 ${Math.round(64 * scale)}px 'Trebuchet MS', sans-serif`;
  ctx.shadowColor = "rgba(0,0,0,0.55)";
  ctx.shadowBlur = 18;
  ctx.fillStyle = match.banner === "GOAL!" ? "#ffd166" : "#ffffff";
  ctx.fillText(match.banner, 640, 330);
  ctx.font = "800 25px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#eaf6ff";
  ctx.fillText(match.bannerSub, 640, 368);
  ctx.restore();
}

export const TITLE_BUTTONS = [
  { label: "AMATEUR", difficulty: 0, x: 372, y: 512, w: 150, h: 52 },
  { label: "PRO", difficulty: 1, x: 542, y: 512, w: 150, h: 52 },
  { label: "LEGEND", difficulty: 2, x: 712, y: 512, w: 150, h: 52 },
  { label: "KICK OFF", difficulty: -1, x: 502, y: 582, w: 276, h: 62 },
];

function drawTitleScreen(ctx, match, view) {
  ctx.fillStyle = "rgba(3,20,30,0.58)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 16;
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 26px 'Trebuchet MS', sans-serif";
  ctx.fillText("THE NORTH PIER DERBY", 640, 196);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 92px 'Trebuchet MS', sans-serif";
  ctx.fillText("HARBOR DERBY", 640, 282);
  ctx.shadowBlur = 0;
  ctx.font = "800 27px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#18b7c4";
  ctx.fillText("Harbor City", 492, 332);
  ctx.fillStyle = "#ffffff";
  ctx.fillText("vs", 640, 332);
  ctx.fillStyle = "#ff7a45";
  ctx.fillText("Ember United", 800, 332);
  ctx.fillStyle = "#eaf6ff";
  ctx.font = "600 19px 'Trebuchet MS', sans-serif";
  ctx.fillText("Six a side under the floodlights. Pass, press, shoot — ninety minutes in two.", 640, 378);
  ctx.fillText("WASD / arrows move · Shift sprint · J pass · K hold & release to shoot", 640, 424);
  ctx.fillText("L through ball or tackle · Space switch player · mouse aims the pass and shot", 640, 452);
  ctx.fillText("P pause · M mute · Enter kick off", 640, 480);

  for (const button of TITLE_BUTTONS) {
    const isKickoff = button.difficulty === -1;
    const chosen = button.difficulty === match.difficulty;
    const hover = view.mouseX >= button.x && view.mouseX <= button.x + button.w
      && view.mouseY >= button.y && view.mouseY <= button.y + button.h;
    ctx.fillStyle = isKickoff ? "#ffd166" : chosen ? "#0e7c86" : "rgba(8,42,56,0.9)";
    if (hover && !isKickoff) ctx.fillStyle = "#128b96";
    roundRect(ctx, button.x, button.y, button.w, button.h, 14);
    ctx.fill();
    ctx.strokeStyle = chosen || isKickoff ? "#ffffff" : "rgba(174,226,255,0.4)";
    ctx.lineWidth = 2;
    ctx.stroke();
    ctx.fillStyle = isKickoff ? "#12303c" : "#ffffff";
    ctx.font = `900 ${isKickoff ? 27 : 20}px 'Trebuchet MS', sans-serif`;
    ctx.fillText(button.label, button.x + button.w / 2, button.y + button.h / 2 + (isKickoff ? 9 : 7));
  }
}

function drawFullTimeScreen(ctx, match) {
  ctx.fillStyle = "rgba(3,20,30,0.55)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.shadowColor = "rgba(0,0,0,0.6)";
  ctx.shadowBlur = 14;
  ctx.fillStyle = "#ffd166";
  ctx.font = "900 58px 'Trebuchet MS', sans-serif";
  ctx.fillText("FULL TIME", 640, 238);
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 76px 'Trebuchet MS', sans-serif";
  ctx.fillText(`${match.score[0]} — ${match.score[1]}`, 640, 322);
  ctx.font = "800 28px 'Trebuchet MS', sans-serif";
  ctx.fillText(resultHeadline(match.score), 640, 366);
  ctx.shadowBlur = 0;

  const share = match.possessionShare();
  const rows = [
    ["Possession", `${share[0]}%`, `${share[1]}%`],
    ["Shots (on target)", `${match.stats[0].shots} (${match.stats[0].onTarget})`, `${match.stats[1].shots} (${match.stats[1].onTarget})`],
    ["Passes", String(match.stats[0].passes), String(match.stats[1].passes)],
    ["Tackles won", String(match.stats[0].tackles), String(match.stats[1].tackles)],
  ];
  ctx.fillStyle = "rgba(4,26,36,0.86)";
  roundRect(ctx, 420, 396, 440, 196, 16);
  ctx.fill();
  ctx.font = "800 17px 'Trebuchet MS', sans-serif";
  ctx.fillStyle = "#18b7c4";
  ctx.fillText("HBR", 500, 428);
  ctx.fillStyle = "#ff7a45";
  ctx.fillText("EMB", 780, 428);
  rows.forEach(([label, home, away], i) => {
    const y = 464 + i * 34;
    ctx.fillStyle = "#ffffff";
    ctx.font = "800 18px 'Trebuchet MS', sans-serif";
    ctx.fillText(home, 500, y);
    ctx.fillText(away, 780, y);
    ctx.fillStyle = "rgba(234,246,255,0.8)";
    ctx.font = "600 16px 'Trebuchet MS', sans-serif";
    ctx.fillText(label, 640, y);
  });
  ctx.fillStyle = "#ffd166";
  ctx.font = "800 20px 'Trebuchet MS', sans-serif";
  ctx.fillText("Press Enter or click for a rematch", 640, 646);
}

function drawPaused(ctx) {
  ctx.fillStyle = "rgba(3,20,30,0.55)";
  ctx.fillRect(0, 0, W, H);
  ctx.textAlign = "center";
  ctx.fillStyle = "#ffffff";
  ctx.font = "900 56px 'Trebuchet MS', sans-serif";
  ctx.fillText("PAUSED", 640, 392);
  ctx.font = "700 20px 'Trebuchet MS', sans-serif";
  ctx.fillText("Press P to resume · M mute", 640, 432);
}
