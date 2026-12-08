// Harbor Derby squads: formations, invented player names and off-ball shape.
// Team 0 (Harbor City, teal) attacks right; team 1 (Ember United, ember) left.

export const PITCH = {
  left: 84,
  right: 1196,
  top: 122,
  bottom: 678,
  goalHalf: 66,
};

export const KITS = [
  { shirt: "#0e7c86", trim: "#e8fbff", shorts: "#07333d", socks: "#0e7c86", skin: ["#f2c79b", "#c98a5e", "#8a5a3b", "#f6d7b8", "#a06a42", "#e9b98d"] },
  { shirt: "#e4572e", trim: "#1d1d24", shorts: "#1d1d24", socks: "#e4572e", skin: ["#c98a5e", "#f2c79b", "#7c4f30", "#e9b98d", "#f6d7b8", "#96603c"] },
];

// x is measured from the team's own goal (0) toward the goal it attacks (1).
const FORMATION = [
  { role: "GK", x: 0.035, y: 0.50, pace: 0.82 },
  { role: "DF", x: 0.20, y: 0.28, pace: 0.94 },
  { role: "DF", x: 0.20, y: 0.72, pace: 0.94 },
  { role: "MF", x: 0.42, y: 0.38, pace: 1.00 },
  { role: "MF", x: 0.42, y: 0.64, pace: 1.00 },
  { role: "FW", x: 0.64, y: 0.50, pace: 1.06 },
];

const NAMES = [
  ["Marsh", "Quill", "Tidewell", "Sorrel", "Bracken", "Vale"],
  ["Cinder", "Rook", "Ashford", "Flint", "Marlow", "Emberly"],
];

export function pitchWidth() { return PITCH.right - PITCH.left; }
export function pitchHeight() { return PITCH.bottom - PITCH.top; }
export function pitchCenterY() { return (PITCH.top + PITCH.bottom) / 2; }

export function goalMouthX(team) {
  // The goal a team attacks.
  return team === 0 ? PITCH.right : PITCH.left;
}

export function ownGoalX(team) {
  return team === 0 ? PITCH.left : PITCH.right;
}

export function attackDirection(team) {
  return team === 0 ? 1 : -1;
}

export function createSquads() {
  const players = [];
  for (let team = 0; team < 2; team++) {
    FORMATION.forEach((slot, i) => {
      const spot = formationSpot(team, slot, 0.5, 0.5, false);
      players.push({
        id: team * 6 + i,
        team,
        index: i,
        role: slot.role,
        name: NAMES[team][i],
        number: [1, 4, 5, 8, 10, 9][i],
        slot,
        pace: slot.pace,
        x: spot.x,
        y: spot.y,
        vx: 0,
        vy: 0,
        faceX: attackDirection(team),
        faceY: 0,
        stamina: 1,
        kickCooldown: 0,
        tackleCooldown: 0,
        stun: 0,
        runPhase: i * 1.37 + team * 2.1,
        celebrate: 0,
      });
    });
  }
  return players;
}

export function formationSpot(team, slot, ballFracX, ballFracY, teamHasBall) {
  // The whole shape slides toward the ball; with possession it pushes up,
  // without it the line drops and squeezes toward the ball side.
  const push = teamHasBall ? 0.10 : -0.045;
  const slide = (ballFracX - 0.5) * (slot.role === "GK" ? 0.05 : 0.30);
  const squeeze = (ballFracY - slot.y) * (slot.role === "GK" ? 0.34 : 0.16);
  let fracX = slot.x + slide + (slot.role === "GK" ? 0 : push);
  let fracY = slot.y + squeeze;
  fracX = Math.max(0.02, Math.min(0.94, fracX));
  fracY = Math.max(0.06, Math.min(0.94, fracY));
  const along = team === 0 ? fracX : 1 - fracX;
  return {
    x: PITCH.left + along * pitchWidth(),
    y: PITCH.top + fracY * pitchHeight(),
  };
}

export function keeperSpot(team, ball) {
  // Keeper guards the line, tracking the ball's height and stepping out
  // a little when play is far away.
  const gx = ownGoalX(team);
  const dir = attackDirection(team);
  const ballDist = Math.abs(ball.x - gx) / pitchWidth();
  const stepOut = 16 + Math.min(46, ballDist * 70);
  const y = pitchCenterY() + (ball.y - pitchCenterY()) * 0.52;
  return {
    x: gx + dir * stepOut,
    y: Math.max(pitchCenterY() - PITCH.goalHalf - 6, Math.min(pitchCenterY() + PITCH.goalHalf + 6, y)),
  };
}

export function nearestPlayer(players, team, x, y, excludeGoalkeeper = true) {
  let best = null;
  let bestDist = Infinity;
  for (const p of players) {
    if (p.team !== team) continue;
    if (excludeGoalkeeper && p.role === "GK") continue;
    const d = (p.x - x) ** 2 + (p.y - y) ** 2;
    if (d < bestDist) { bestDist = d; best = p; }
  }
  return best;
}

export function supportRunSpot(player, ball) {
  // A teammate of the carrier offers an angle ahead of the ball.
  const dir = attackDirection(player.team);
  const lane = player.slot.y < 0.5 ? -1 : 1;
  return {
    x: Math.max(PITCH.left + 30, Math.min(PITCH.right - 30, ball.x + dir * 190)),
    y: Math.max(PITCH.top + 36, Math.min(PITCH.bottom - 36, pitchCenterY() + lane * 165)),
  };
}
