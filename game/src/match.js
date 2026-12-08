// Harbor Derby match engine: possession, passing, pressing, shooting,
// stamina, goalkeepers, set-piece restarts and the match clock.
// Team 0 is the player's Harbor City (attacks right); team 1 is Ember United.

import {
  PITCH, createSquads, formationSpot, keeperSpot, nearestPlayer,
  supportRunSpot, goalMouthX, ownGoalX, attackDirection,
  pitchWidth, pitchHeight, pitchCenterY,
} from "./teams.js";
import { pickLine, minuteLabel, TEAM_NAMES } from "./commentary.js";

export const MATCH_LENGTH = 120; // two real minutes shown as ninety
const EXTRA_LENGTH = 20;

function clamp(v, lo, hi) { return Math.max(lo, Math.min(hi, v)); }
function dist(ax, ay, bx, by) { return Math.hypot(bx - ax, by - ay); }
function norm(x, y) {
  const len = Math.hypot(x, y) || 1;
  return { x: x / len, y: y / len };
}

export class Match {
  constructor(audio) {
    this.audio = audio;
    this.players = createSquads();
    this.ball = { x: 640, y: 400, vx: 0, vy: 0, z: 0, vz: 0, owner: null, spin: 0 };
    this.state = "title"; // title | kickoff | play | goal | fulltime
    this.paused = false;
    this.difficulty = 1; // 0 Amateur, 1 Pro, 2 Legend
    this.score = [0, 0];
    this.elapsed = 0;
    this.extraTime = false;
    this.stateTimer = 0;
    this.kickoffTeam = 0;
    this.selectedId = 5;
    this.charge = 0;
    this.charging = false;
    this.banner = "";
    this.bannerSub = "";
    this.feed = [];
    this.particles = [];
    this.stats = [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    ];
    this.lastTouch = 0;
    this.passTargetId = null;
    this.pickupImmuneId = null;
    this.pickupImmuneTimer = 0;
    this.decisionTimer = 0;
    this.seed = 1234567;
    this.demo = true;
    this.resetKickoff(0, true);
    this.state = "title";
  }

  random() {
    this.seed = (this.seed * 1664525 + 1013904223) >>> 0;
    return this.seed / 4294967296;
  }

  cpuSkill() {
    return [0.86, 1.0, 1.1][this.difficulty];
  }

  playerById(id) { return this.players[id]; }
  carrier() { return this.ball.owner === null ? null : this.players[this.ball.owner]; }
  selected() { return this.players[this.selectedId]; }
  clockLabel() {
    if (this.extraTime) return "ET " + minuteLabel(this.elapsed, MATCH_LENGTH);
    return minuteLabel(this.elapsed, MATCH_LENGTH);
  }

  say(kind) {
    const line = pickLine(kind, this.random());
    this.feed.unshift({ text: line, at: this.clockLabel() });
    this.feed = this.feed.slice(0, 4);
    return line;
  }

  startMatch(difficulty) {
    this.difficulty = difficulty;
    this.demo = false;
    this.score = [0, 0];
    this.elapsed = 0;
    this.extraTime = false;
    this.stats = [
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
      { shots: 0, onTarget: 0, passes: 0, tackles: 0, possession: 0 },
    ];
    this.feed = [];
    for (const p of this.players) p.stamina = 1;
    this.resetKickoff(0, false);
    this.say("kickoff");
    this.audio.ensureStarted();
    this.audio.whistle(1);
  }

  resetKickoff(team, quiet) {
    this.kickoffTeam = team;
    for (const p of this.players) {
      const spot = formationSpot(p.team, p.slot, 0.5, 0.5, p.team === team);
      p.x = spot.x; p.y = spot.y; p.vx = 0; p.vy = 0; p.stun = 0; p.celebrate = 0;
      p.faceX = attackDirection(p.team); p.faceY = 0;
    }
    const taker = this.players[team * 6 + 5];
    taker.x = 640 - attackDirection(team) * 14;
    taker.y = pitchCenterY();
    const partner = this.players[team * 6 + 4];
    partner.x = 640 - attackDirection(team) * 64;
    partner.y = pitchCenterY() + 44;
    this.ball.x = 640; this.ball.y = pitchCenterY();
    this.ball.vx = 0; this.ball.vy = 0; this.ball.z = 0; this.ball.vz = 0;
    this.ball.owner = taker.id;
    this.lastTouch = team;
    this.passTargetId = null;
    this.charge = 0; this.charging = false;
    this.selectedId = team === 0 ? taker.id : 5;
    this.state = "kickoff";
    this.stateTimer = quiet ? 0 : 1.15;
    this.banner = quiet ? "" : "KICK OFF";
    this.bannerSub = quiet ? "" : `${TEAM_NAMES[team]} to restart`;
  }

  update(dt, input) {
    if (this.paused) return;
    this.updateParticles(dt);
    if (this.state === "title") {
      this.updateDemo(dt);
      return;
    }
    if (this.state === "fulltime") {
      this.idleCelebration(dt);
      return;
    }
    if (this.state === "kickoff") {
      this.stateTimer -= dt;
      this.shapeTeams(dt, true);
      this.glueBallToCarrier();
      if (this.stateTimer <= 0) {
        this.state = "play";
        this.banner = "";
        if (!this.demo) this.audio.whistle(1);
      }
      return;
    }
    if (this.state === "goal") {
      this.stateTimer -= dt;
      this.celebrateGoal(dt);
      if (this.stateTimer <= 0) {
        if (this.extraTime || this.matchClockDone()) this.finishMatch();
        else this.resetKickoff(1 - this.lastScorer, false);
      }
      return;
    }
    this.updatePlay(dt, input);
  }

  matchClockDone() {
    const limit = MATCH_LENGTH + (this.extraTime ? EXTRA_LENGTH : 0);
    return this.elapsed >= limit;
  }

  updatePlay(dt, input) {
    this.elapsed += dt;
    if (!this.extraTime && this.elapsed >= MATCH_LENGTH && this.score[0] === this.score[1]) {
      this.extraTime = true;
      this.banner = "EXTRA TIME";
      this.bannerSub = "Next goal wins the derby";
      this.stateTimer = 1.6;
      this.audio.whistle(1);
    } else if (this.banner === "EXTRA TIME") {
      this.stateTimer -= dt;
      if (this.stateTimer <= 0) this.banner = "";
    }
    if (this.matchClockDone() && this.score[0] !== this.score[1] || this.elapsed >= MATCH_LENGTH + EXTRA_LENGTH) {
      this.finishMatch();
      return;
    }

    const carrier = this.carrier();
    if (carrier) this.stats[carrier.team].possession += dt;
    this.pickupImmuneTimer = Math.max(0, this.pickupImmuneTimer - dt);
    if (this.pickupImmuneTimer === 0) this.pickupImmuneId = null;

    this.handlePlayerInput(dt, input);
    this.updateAi(dt);
    this.movePlayers(dt);
    this.updateBall(dt);
    this.audio.setExcitement(this.excitementLevel());
  }

  excitementLevel() {
    const carrier = this.carrier();
    if (!carrier) return 0.25;
    const goalX = goalMouthX(carrier.team);
    const closeness = 1 - Math.abs(goalX - this.ball.x) / pitchWidth();
    return clamp(0.18 + closeness * 0.62, 0, 1);
  }

  handlePlayerInput(dt, input) {
    if (this.demo) return;
    const carrier = this.carrier();
    // Keep selection sensible: the carrier when attacking, nearest when defending.
    if (carrier && carrier.team === 0) this.selectedId = carrier.id;
    else if (input.switchPressed) this.switchPlayer();

    const me = this.selected();
    me.wantX = input.moveX;
    me.wantY = input.moveY;
    me.wantSprint = input.sprint && (input.moveX !== 0 || input.moveY !== 0);

    if (carrier && carrier.team === 0) {
      if (input.passPressed) this.passBall(carrier, input, false);
      else if (input.throughPressed) this.passBall(carrier, input, true);
      else if (input.shootHeld) {
        this.charging = true;
        this.charge = clamp(this.charge + dt * 1.45, 0, 1);
      } else if (input.shootReleased && this.charging) {
        this.shootBall(carrier, input, this.charge);
        this.charging = false;
        this.charge = 0;
      }
    } else {
      this.charging = false;
      this.charge = 0;
      if (input.tacklePressed) this.attemptTackle(me, true);
      if (input.passPressed && !carrier) this.switchPlayer();
    }
  }

  switchPlayer() {
    const sorted = this.players
      .filter((p) => p.team === 0 && p.role !== "GK")
      .sort((a, b) => dist(a.x, a.y, this.ball.x, this.ball.y) - dist(b.x, b.y, this.ball.x, this.ball.y));
    const current = sorted.findIndex((p) => p.id === this.selectedId);
    this.selectedId = sorted[(current + 1) % Math.min(3, sorted.length)].id;
    this.audio.uiClick();
  }

  aimDirection(player, input) {
    if (input && input.mouseAim && dist(player.x, player.y, input.aimX, input.aimY) > 24) {
      return norm(input.aimX - player.x, input.aimY - player.y);
    }
    if (input && (input.moveX !== 0 || input.moveY !== 0)) return norm(input.moveX, input.moveY);
    return norm(player.faceX, player.faceY);
  }

  passBall(carrier, input, through) {
    const aim = this.aimDirection(carrier, input);
    const dir = attackDirection(carrier.team);
    let best = null;
    let bestScore = -Infinity;
    for (const mate of this.players) {
      if (mate.team !== carrier.team || mate.id === carrier.id || mate.role === "GK") continue;
      const to = norm(mate.x - carrier.x, mate.y - carrier.y);
      const d = dist(carrier.x, carrier.y, mate.x, mate.y);
      const forward = (mate.x - carrier.x) * dir / pitchWidth();
      const score = (to.x * aim.x + to.y * aim.y) * 2.4 - d / 720 + forward * (through ? 1.5 : 0.45);
      if (score > bestScore) { bestScore = score; best = mate; }
    }
    if (!best) return;
    const lead = through ? 0.62 : 0.22;
    const tx = clamp(best.x + best.vx * lead + (through ? dir * 120 : 0), PITCH.left + 18, PITCH.right - 18);
    const ty = clamp(best.y + best.vy * lead, PITCH.top + 18, PITCH.bottom - 18);
    const d = dist(carrier.x, carrier.y, tx, ty);
    const speed = clamp(300 + d * 1.15, 330, through ? 640 : 560);
    const v = norm(tx - carrier.x, ty - carrier.y);
    this.kickFree(carrier, v.x * speed, v.y * speed, through ? 26 : 0);
    this.passTargetId = best.id;
    this.stats[carrier.team].passes += 1;
    this.say(through ? "through" : "pass");
    this.audio.kick(through ? 0.45 : 0.3);
    if (carrier.team === 0) this.selectedId = best.id;
  }

  shootBall(carrier, input, charge) {
    const goalX = goalMouthX(carrier.team);
    const keeper = this.players[(1 - carrier.team) * 6];
    let targetY;
    if (input && input.mouseAim) {
      targetY = clamp(input.aimY, pitchCenterY() - PITCH.goalHalf + 8, pitchCenterY() + PITCH.goalHalf - 8);
    } else {
      targetY = pitchCenterY() + (keeper.y < pitchCenterY() ? 44 : -44);
    }
    const overhit = Math.max(0, charge - 0.86) * 260;
    targetY += (this.random() - 0.5) * (10 + overhit);
    const d = dist(carrier.x, carrier.y, goalX, targetY);
    const speed = 540 + charge * 430;
    const v = norm(goalX - carrier.x, targetY - carrier.y);
    this.kickFree(carrier, v.x * speed, v.y * speed, 120 + charge * 230);
    this.passTargetId = null;
    this.stats[carrier.team].shots += 1;
    if (Math.abs(targetY - pitchCenterY()) < PITCH.goalHalf) this.stats[carrier.team].onTarget += 1;
    this.say("shot");
    this.audio.kick(0.55 + charge * 0.45);
    this.sprayGrass(carrier.x, carrier.y, 10);
    void d;
  }

  kickFree(carrier, vx, vy, vz) {
    this.ball.owner = null;
    this.ball.x = carrier.x + carrier.faceX * 16;
    this.ball.y = carrier.y + carrier.faceY * 16;
    this.ball.vx = vx;
    this.ball.vy = vy;
    this.ball.vz = vz;
    this.ball.z = Math.max(this.ball.z, 2);
    this.lastTouch = carrier.team;
    this.pickupImmuneId = carrier.id;
    this.pickupImmuneTimer = 0.38;
    carrier.kickCooldown = 0.4;
  }

  attemptTackle(player, byHuman) {
    if (player.tackleCooldown > 0 || player.stun > 0) return false;
    const carrier = this.carrier();
    player.tackleCooldown = byHuman ? 0.72 : 1.55;
    if (!carrier || carrier.team === player.team) return false;
    const d = dist(player.x, player.y, carrier.x, carrier.y);
    const lunge = norm(carrier.x - player.x, carrier.y - player.y);
    player.vx += lunge.x * 190;
    player.vy += lunge.y * 190;
    if (d > 52) {
      player.stun = Math.max(player.stun, 0.32);
      return false;
    }
    const chance = byHuman ? 0.92 : (player.team === 1 ? 0.24 + this.difficulty * 0.11 : 0.26);
    if (this.random() < chance) {
      carrier.stun = 0.55;
      this.ball.owner = player.id;
      this.lastTouch = player.team;
      this.passTargetId = null;
      this.stats[player.team].tackles += 1;
      if (player.team === 0) this.selectedId = player.id;
      this.say("tackle");
      this.audio.tackle();
      this.sprayGrass(carrier.x, carrier.y, 12);
      return true;
    }
    player.stun = Math.max(player.stun, 0.4);
    this.audio.tackle();
    return false;
  }

  updateAi(dt) {
    const carrier = this.carrier();
    const ballFracX = (this.ball.x - PITCH.left) / pitchWidth();
    const ballFracY = (this.ball.y - PITCH.top) / pitchHeight();
    this.decisionTimer -= dt;

    for (const p of this.players) {
      const humanControlled = !this.demo && p.id === this.selectedId && p.team === 0;
      const humanKeeperWithBall = humanControlled && p.role === "GK" && carrier && carrier.id === p.id;
      if (humanControlled && !humanKeeperWithBall) continue;
      p.wantSprint = false;
      if (p.role === "GK") {
        if (carrier && carrier.id === p.id) {
          // Keeper in possession: hold briefly, then launch a counter pass
          // toward a midfielder. The human's keeper distributes on J/click,
          // or automatically after a pause so play never stalls.
          p.holdTimer = (p.holdTimer || 0) + dt;
          p.wantX = 0; p.wantY = 0;
          const humanKeeper = p.team === 0 && !this.demo;
          if (p.holdTimer > (humanKeeper ? 2.6 : 0.8)) {
            p.holdTimer = 0;
            this.passBall(p, { moveX: attackDirection(p.team), moveY: 0, mouseAim: false }, false);
          }
          continue;
        }
        p.holdTimer = 0;
        const spot = keeperSpot(p.team, this.ball);
        this.steerToward(p, spot.x, spot.y, 0.92);
        continue;
      }
      if (carrier && carrier.id === p.id) {
        this.cpuCarrier(p, dt);
        continue;
      }
      if (this.passTargetId === p.id && !carrier) {
        this.steerToward(p, this.ball.x + this.ball.vx * 0.18, this.ball.y + this.ball.vy * 0.18, 1.02);
        p.wantSprint = true;
        continue;
      }
      const myTeamHasBall = carrier && carrier.team === p.team;
      const defending = carrier && carrier.team !== p.team;
      if (defending) {
        const presser = nearestPlayer(this.players, p.team, carrier.x, carrier.y);
        const second = this.secondNearest(p.team, carrier.x, carrier.y);
        if (presser && presser.id === p.id) {
          // Pressing: hunt the carrier, tackle in range.
          this.steerToward(p, carrier.x, carrier.y, 0.97);
          p.wantSprint = dist(p.x, p.y, carrier.x, carrier.y) > 90;
          if (dist(p.x, p.y, carrier.x, carrier.y) < 40) this.attemptTackle(p, false);
          continue;
        }
        if (second && second.id === p.id) {
          // Cover shadow between carrier and goal.
          const gx = ownGoalX(p.team);
          this.steerToward(p, (carrier.x + gx) / 2, (carrier.y + pitchCenterY()) / 2, 0.98);
          continue;
        }
      }
      if (!carrier) {
        const chaser = nearestPlayer(this.players, p.team, this.ball.x, this.ball.y);
        if (chaser && chaser.id === p.id && this.passTargetId === null) {
          this.steerToward(p, this.ball.x, this.ball.y, 1.03);
          p.wantSprint = true;
          continue;
        }
      }
      if (myTeamHasBall && (p.role === "FW" || p.role === "MF")) {
        const spot = supportRunSpot(p, this.ball);
        const home = formationSpot(p.team, p.slot, ballFracX, ballFracY, true);
        this.steerToward(p, (spot.x + home.x) / 2, (spot.y + home.y) / 2, 0.94);
        continue;
      }
      const home = formationSpot(p.team, p.slot, ballFracX, ballFracY, Boolean(myTeamHasBall));
      this.steerToward(p, home.x, home.y, 0.9);
    }
  }

  secondNearest(team, x, y) {
    const sorted = this.players
      .filter((p) => p.team === team && p.role !== "GK")
      .sort((a, b) => dist(a.x, a.y, x, y) - dist(b.x, b.y, x, y));
    return sorted[1] || null;
  }

  cpuCarrier(p, dt) {
    const dir = attackDirection(p.team);
    const goalX = goalMouthX(p.team);
    const skill = p.team === 1 ? this.cpuSkill() : 0.94;
    const nearestFoe = nearestPlayer(this.players, 1 - p.team, p.x, p.y, false);
    const foeDist = nearestFoe ? dist(p.x, p.y, nearestFoe.x, nearestFoe.y) : 999;
    const goalDist = Math.abs(goalX - p.x);

    if (this.decisionTimer <= 0) {
      this.decisionTimer = 0.32 / skill;
      if (goalDist < 300 && Math.abs(p.y - pitchCenterY()) < 210 && this.random() < 0.72) {
        this.shootBall(p, null, clamp(0.45 + (300 - goalDist) / 420, 0.4, 0.92));
        return;
      }
      if (foeDist < 86 && this.random() < 0.62) {
        const through = this.random() < 0.34;
        this.passBall(p, { moveX: dir, moveY: (this.random() - 0.5) * 1.4, mouseAim: false }, through);
        return;
      }
      if (this.random() < 0.16) {
        this.passBall(p, { moveX: dir, moveY: (this.random() - 0.5) * 2, mouseAim: false }, false);
        return;
      }
    }
    // Dribble at goal, veering away from the nearest defender.
    let tx = goalX;
    let ty = pitchCenterY() + Math.sin(this.elapsed * 0.7 + p.id) * 60;
    if (nearestFoe && foeDist < 130) {
      ty = p.y + (p.y < nearestFoe.y ? -150 : 150);
      tx = p.x + dir * 240;
    }
    this.steerToward(p, tx, clamp(ty, PITCH.top + 40, PITCH.bottom - 40), 0.98 * skill);
    p.wantSprint = foeDist > 120 && goalDist > 260;
    void dt;
  }

  steerToward(p, tx, ty, effort) {
    const dx = tx - p.x;
    const dy = ty - p.y;
    const d = Math.hypot(dx, dy);
    if (d < 8) { p.wantX = 0; p.wantY = 0; return; }
    const scale = clamp(d / 70, 0.25, 1) * effort;
    p.wantX = (dx / d) * scale;
    p.wantY = (dy / d) * scale;
  }

  shapeTeams(dt, gentle) {
    const ballFracX = (this.ball.x - PITCH.left) / pitchWidth();
    const ballFracY = (this.ball.y - PITCH.top) / pitchHeight();
    for (const p of this.players) {
      if (this.carrier() && this.carrier().id === p.id) { p.wantX = 0; p.wantY = 0; continue; }
      const home = p.role === "GK"
        ? keeperSpot(p.team, this.ball)
        : formationSpot(p.team, p.slot, ballFracX, ballFracY, p.team === this.kickoffTeam);
      this.steerToward(p, home.x, home.y, gentle ? 0.55 : 0.9);
      p.wantSprint = false;
    }
    this.movePlayers(dt);
  }

  movePlayers(dt) {
    for (const p of this.players) {
      p.kickCooldown = Math.max(0, p.kickCooldown - dt);
      p.tackleCooldown = Math.max(0, p.tackleCooldown - dt);
      p.stun = Math.max(0, p.stun - dt);
      const wantX = p.wantX || 0;
      const wantY = p.wantY || 0;
      const wantLen = Math.hypot(wantX, wantY);
      const sprinting = p.wantSprint && wantLen > 0.1 && p.stamina > 0.04;
      if (sprinting) p.stamina = clamp(p.stamina - dt * 0.16, 0, 1);
      else p.stamina = clamp(p.stamina + dt * (wantLen > 0.1 ? 0.035 : 0.075), 0, 1);

      let speed = 218 * p.pace * (0.76 + p.stamina * 0.24);
      if (sprinting) speed *= 1.38;
      if (this.ball.owner === p.id) speed *= 0.96;
      if (p.team === 1 && !this.demo) speed *= this.cpuSkill();
      if (p.stun > 0) speed *= 0.22;

      const targetVx = wantLen > 0.01 ? (wantX / Math.max(1, wantLen)) * speed * Math.min(1, wantLen) : 0;
      const targetVy = wantLen > 0.01 ? (wantY / Math.max(1, wantLen)) * speed * Math.min(1, wantLen) : 0;
      const blend = clamp(dt * 9, 0, 1);
      p.vx += (targetVx - p.vx) * blend;
      p.vy += (targetVy - p.vy) * blend;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.x = clamp(p.x, PITCH.left - 26, PITCH.right + 26);
      p.y = clamp(p.y, PITCH.top - 18, PITCH.bottom + 18);
      const moving = Math.hypot(p.vx, p.vy);
      if (moving > 24) {
        p.faceX = p.vx / moving;
        p.faceY = p.vy / moving;
        p.runPhase += dt * moving * 0.055;
      }
    }
    // Soft separation so bodies never stack into one blob.
    for (let i = 0; i < this.players.length; i++) {
      for (let j = i + 1; j < this.players.length; j++) {
        const a = this.players[i];
        const b = this.players[j];
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const d = Math.hypot(dx, dy);
        if (d > 0.01 && d < 30) {
          const push = (30 - d) / 2;
          a.x -= (dx / d) * push; a.y -= (dy / d) * push;
          b.x += (dx / d) * push; b.y += (dy / d) * push;
        }
      }
    }
    this.glueBallToCarrier();
  }

  glueBallToCarrier() {
    const carrier = this.carrier();
    if (!carrier) return;
    const dribble = 17 + Math.hypot(carrier.vx, carrier.vy) * 0.045;
    this.ball.x = carrier.x + carrier.faceX * dribble;
    this.ball.y = carrier.y + carrier.faceY * dribble;
    this.ball.z = 0;
    this.ball.vx = carrier.vx;
    this.ball.vy = carrier.vy;
    this.ball.spin += Math.hypot(carrier.vx, carrier.vy) * 0.002;
  }

  updateBall(dt) {
    if (this.ball.owner !== null) return;
    const b = this.ball;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.vz -= 620 * dt;
    b.z += b.vz * dt;
    if (b.z <= 0) {
      b.z = 0;
      if (b.vz < -90) { b.vz = -b.vz * 0.42; this.audio.bounce(); }
      else b.vz = 0;
    }
    const friction = b.z > 2 ? 0.12 : 0.85;
    const keep = Math.max(0, 1 - friction * dt);
    b.vx *= keep;
    b.vy *= keep;
    b.spin += Math.hypot(b.vx, b.vy) * dt * 0.03;

    if (this.checkGoalOrPost()) return;
    this.checkKeeperSave();
    if (this.ball.owner !== null) return;
    if (this.checkOutOfBounds()) return;
    this.checkPickup();
  }

  checkGoalOrPost() {
    const b = this.ball;
    const inMouth = Math.abs(b.y - pitchCenterY()) < PITCH.goalHalf;
    for (const side of [0, 1]) {
      const lineX = side === 0 ? PITCH.left : PITCH.right;
      const crossed = side === 0 ? b.x < lineX - 8 : b.x > lineX + 8;
      if (!crossed) continue;
      if (inMouth && b.z < 92) {
        this.scoreGoal(1 - side);
        return true;
      }
      // Post clang: near a post, bounce back into play.
      const postDist = Math.abs(Math.abs(b.y - pitchCenterY()) - PITCH.goalHalf);
      if (postDist < 15 && b.z < 92) {
        b.x = lineX + (side === 0 ? 10 : -10);
        b.vx = -b.vx * 0.55;
        b.vy += (b.y < pitchCenterY() ? -1 : 1) * 90;
        this.say("post");
        this.audio.post();
        return true;
      }
    }
    return false;
  }

  checkKeeperSave() {
    const b = this.ball;
    for (const team of [0, 1]) {
      const keeper = this.players[team * 6];
      const towardGoal = team === 0 ? b.vx < -160 : b.vx > 160;
      if (!towardGoal || b.z > 74) continue;
      const d = dist(keeper.x, keeper.y, b.x, b.y);
      const speed = Math.hypot(b.vx, b.vy);
      const corner = Math.abs(b.y - pitchCenterY()) > 50;
      if (d < 36 && !(corner && speed > 760 && d > 20)) {
        const away = attackDirection(team);
        b.vx = away * (240 + this.random() * 160);
        b.vy = (b.y < pitchCenterY() ? -1 : 1) * (170 + this.random() * 150);
        b.vz = 150;
        b.z = Math.max(b.z, 8);
        keeper.celebrate = 0.5;
        this.passTargetId = null;
        this.say("save");
        this.audio.kick(0.5);
        this.sprayGrass(keeper.x, keeper.y, 8);
        return;
      }
    }
  }

  checkOutOfBounds() {
    const b = this.ball;
    const outSide = b.y < PITCH.top - 6 || b.y > PITCH.bottom + 6;
    const outEnd = b.x < PITCH.left - 26 || b.x > PITCH.right + 26;
    if (!outSide && !outEnd) return false;
    // Simplified restarts keep the derby flowing: throw-in on the side,
    // corner or goal kick at the ends, always to the team that did not
    // touch it last, placed where it left the pitch.
    const team = 1 - this.lastTouch;
    let x = clamp(b.x, PITCH.left + 34, PITCH.right - 34);
    let y = clamp(b.y, PITCH.top + 26, PITCH.bottom - 26);
    let label = "THROW-IN";
    if (outEnd && !outSide) {
      const defendingTeam = b.x < PITCH.left ? 0 : 1;
      if (team === defendingTeam) {
        label = "GOAL KICK";
        x = ownGoalX(team) + attackDirection(team) * 92;
        y = pitchCenterY();
      } else {
        label = "CORNER";
        x = goalMouthX(team) - attackDirection(team) * 30;
        y = b.y < pitchCenterY() ? PITCH.top + 30 : PITCH.bottom - 30;
      }
    }
    const taker = nearestPlayer(this.players, team, x, y);
    taker.x = x; taker.y = y; taker.vx = 0; taker.vy = 0;
    taker.faceX = attackDirection(team); taker.faceY = 0;
    b.owner = taker.id;
    b.vx = 0; b.vy = 0; b.z = 0; b.vz = 0;
    this.lastTouch = team;
    this.passTargetId = null;
    if (team === 0) this.selectedId = taker.id;
    this.banner = label;
    this.bannerSub = `${TEAM_NAMES[team]} ball`;
    this.stateTimer = 1.1;
    this.audio.whistle(1);
    // Banner clears in updatePlay via the extra-time branch pattern:
    this.bannerTimer = 1.1;
    return true;
  }

  checkPickup() {
    const b = this.ball;
    const speed = Math.hypot(b.vx, b.vy);
    let best = null;
    let bestDist = Infinity;
    for (const p of this.players) {
      if (p.id === this.pickupImmuneId || p.kickCooldown > 0 || p.stun > 0) continue;
      const d = dist(p.x, p.y, b.x, b.y);
      const reach = p.role === "GK" ? 30 : (this.passTargetId === p.id ? 30 : 21);
      if (d < reach && b.z < 40 && d < bestDist) { bestDist = d; best = p; }
    }
    if (!best) return;
    if (speed > 620 && best.role !== "GK" && this.passTargetId !== best.id) {
      // A rocket deflects off a body instead of being trapped.
      b.vx *= -0.28;
      b.vy = b.vy * 0.4 + (this.random() - 0.5) * 220;
      this.lastTouch = best.team;
      this.audio.bounce();
      return;
    }
    b.owner = best.id;
    this.lastTouch = best.team;
    this.passTargetId = null;
    if (best.team === 0 && !this.demo) this.selectedId = best.id;
    if (best.role === "GK") {
      // Keeper gathers and launches a counter pass.
      this.decisionTimer = Math.min(this.decisionTimer, 0.55);
    }
  }

  scoreGoal(team) {
    this.score[team] += 1;
    this.lastScorer = team;
    this.state = "goal";
    this.stateTimer = 2.7;
    this.banner = "GOAL!";
    this.bannerSub = `${TEAM_NAMES[team]}  ${this.score[0]} — ${this.score[1]}`;
    this.say("goal");
    this.audio.goalRoar();
    this.audio.whistle(1);
    for (const p of this.players) {
      if (p.team === team) p.celebrate = 2.4;
    }
    this.confettiBurst(team);
  }

  celebrateGoal(dt) {
    for (const p of this.players) {
      p.celebrate = Math.max(0, p.celebrate - dt);
      if (p.celebrate > 0) {
        p.runPhase += dt * 9;
        p.y += Math.sin(p.runPhase * 2.2) * 26 * dt;
      }
    }
    // Ball settles in the net.
    this.ball.vx *= Math.max(0, 1 - dt * 5);
    this.ball.vy *= Math.max(0, 1 - dt * 5);
    this.ball.x += this.ball.vx * dt;
    this.ball.y += this.ball.vy * dt;
    this.ball.z = Math.max(0, this.ball.z - dt * 60);
  }

  finishMatch() {
    this.state = "fulltime";
    this.banner = "FULL TIME";
    this.bannerSub = `${TEAM_NAMES[0]} ${this.score[0]} — ${this.score[1]} ${TEAM_NAMES[1]}`;
    this.say("fulltime");
    this.audio.whistle(3);
    this.audio.setExcitement(0.85);
    const winner = this.score[0] === this.score[1] ? -1 : (this.score[0] > this.score[1] ? 0 : 1);
    for (const p of this.players) if (p.team === winner) p.celebrate = 999;
    if (winner >= 0) this.confettiBurst(winner);
  }

  idleCelebration(dt) {
    for (const p of this.players) {
      if (p.celebrate > 0) p.runPhase += dt * 7;
    }
  }

  updateDemo(dt) {
    // Attract mode behind the title: both sides play, clock held.
    this.elapsed = 0;
    const carrier = this.carrier();
    if (carrier) this.stats[carrier.team].possession += dt;
    this.pickupImmuneTimer = Math.max(0, this.pickupImmuneTimer - dt);
    if (this.pickupImmuneTimer === 0) this.pickupImmuneId = null;
    this.updateAi(dt);
    this.movePlayers(dt);
    if (this.state === "title") this.updateBall(dt);
    if (this.state === "goal") {
      // Demo goals reset quietly without touching the title score.
      this.score = [0, 0];
      this.resetKickoff(1 - this.lastScorer, true);
      this.state = "title";
    }
  }

  sprayGrass(x, y, count) {
    for (let i = 0; i < count; i++) {
      this.particles.push({
        kind: "grass",
        x, y,
        vx: (this.random() - 0.5) * 190,
        vy: -40 - this.random() * 130,
        life: 0.45 + this.random() * 0.3,
        age: 0,
        hue: 95 + this.random() * 40,
      });
    }
  }

  confettiBurst(team) {
    const colors = team === 0
      ? ["#18b7c4", "#e8fbff", "#ffd166", "#0e7c86"]
      : ["#ff7a45", "#1d1d24", "#ffd166", "#e4572e"];
    for (let i = 0; i < 150; i++) {
      this.particles.push({
        kind: "confetti",
        x: 180 + this.random() * 920,
        y: 60 + this.random() * 120,
        vx: (this.random() - 0.5) * 90,
        vy: 55 + this.random() * 130,
        life: 2.2 + this.random() * 1.4,
        age: 0,
        color: colors[i % colors.length],
        spin: this.random() * Math.PI * 2,
      });
    }
  }

  updateParticles(dt) {
    for (const part of this.particles) {
      part.age += dt;
      part.x += part.vx * dt;
      part.y += part.vy * dt;
      if (part.kind === "grass") part.vy += 520 * dt;
      if (part.kind === "confetti") {
        part.vx += Math.sin(part.age * 6 + part.spin) * 26 * dt;
        part.spin += dt * 7;
      }
    }
    this.particles = this.particles.filter((part) => part.age < part.life);
    if (this.bannerTimer !== undefined && this.bannerTimer > 0 && this.state === "play") {
      this.bannerTimer -= dt;
      if (this.bannerTimer <= 0 && this.banner !== "EXTRA TIME") this.banner = "";
    }
  }

  possessionShare() {
    const total = this.stats[0].possession + this.stats[1].possession;
    if (total <= 0) return [50, 50];
    const home = Math.round((this.stats[0].possession / total) * 100);
    return [home, 100 - home];
  }

  // Deterministic demo scenes for the entry screenshots: real match states
  // arranged at a readable moment, rendered by the same code as live play.
  stageDemoScene(name) {
    this.demo = false;
    this.paused = false;
    if (name === "title") {
      this.demo = true;
      this.resetKickoff(0, true);
      this.state = "title";
      this.score = [0, 0];
      this.elapsed = 0;
      return;
    }
    this.startMatch(1);
    this.state = "play";
    this.banner = "";
    if (name === "play") {
      this.score = [2, 1];
      this.elapsed = MATCH_LENGTH * (67 / 90);
      this.stats[0].possession = 58; this.stats[1].possession = 42;
      this.stats[0].shots = 7; this.stats[1].shots = 5;
      this.placeForAttack();
      this.feed = [
        { text: "Harbor keep it moving, one touch at a time.", at: "67'" },
        { text: "That press pays off at last.", at: "64'" },
      ];
    } else if (name === "goal") {
      this.score = [3, 1];
      this.elapsed = MATCH_LENGTH * (78 / 90);
      this.placeForAttack();
      const scorer = this.players[5];
      scorer.x = 1010; scorer.y = 430; scorer.celebrate = 2.4;
      for (const p of this.players) if (p.team === 0) p.celebrate = 2.4;
      this.ball.owner = null;
      this.ball.x = PITCH.right + 22;
      this.ball.y = pitchCenterY() - 26;
      this.ball.z = 26;
      this.state = "goal";
      this.stateTimer = 2.7;
      this.lastScorer = 0;
      this.banner = "GOAL!";
      this.bannerSub = "Harbor City  3 — 1";
      this.feed = [{ text: "GOAL! The net ripples and the stand erupts!", at: "78'" }];
      this.confettiBurst(0);
      this.updateParticles(0.55);
    } else if (name === "fulltime") {
      this.score = [3, 2];
      this.elapsed = MATCH_LENGTH;
      this.stats[0].possession = 54; this.stats[1].possession = 46;
      this.stats[0].shots = 11; this.stats[0].onTarget = 6;
      this.stats[1].shots = 9; this.stats[1].onTarget = 5;
      this.stats[0].passes = 148; this.stats[1].passes = 131;
      this.stats[0].tackles = 9; this.stats[1].tackles = 11;
      this.placeForAttack();
      this.ball.owner = null;
      this.ball.x = 640; this.ball.y = pitchCenterY(); this.ball.z = 0;
      this.finishMatch();
      this.updateParticles(0.4);
    }
  }

  placeForAttack() {
    // Harbor build an attack down the right: carrier, support, pressers.
    const spots = [
      [150, 400], [430, 300], [455, 505], [700, 330], [760, 470], [905, 405],
      [1132, 392], [965, 300], [985, 500], [845, 360], [820, 455], [735, 400],
    ];
    this.players.forEach((p, i) => {
      p.x = spots[i][0]; p.y = spots[i][1];
      p.vx = 0; p.vy = 0;
      p.faceX = attackDirection(p.team); p.faceY = 0;
      p.stamina = 0.55 + ((i * 37) % 40) / 100;
      p.runPhase = i * 1.13;
    });
    const carrier = this.players[4];
    carrier.faceX = 0.92; carrier.faceY = -0.18;
    this.ball.owner = carrier.id;
    this.selectedId = carrier.id;
    this.lastTouch = 0;
    this.glueBallToCarrier();
  }
}
