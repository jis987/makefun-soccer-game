// Harbor Derby commentary: short original lines for the event feed and banners.
// Every line names the teams invented for this game; nothing is borrowed.

export const TEAM_NAMES = ["Harbor City", "Ember United"];
export const TEAM_SHORT = ["HBR", "EMB"];

const LINES = {
  kickoff: [
    "The harbor lights are on and the derby is under way.",
    "A full house roars as the first pass rolls.",
    "Two neighborhoods, one ball, ninety minutes.",
  ],
  pass: [
    "Neat triangles in midfield.",
    "Harbor keep it moving, one touch at a time.",
    "The ball is doing the running now.",
  ],
  through: [
    "Threaded through the gap!",
    "A pass with eyes in the back of its head.",
    "Split the line — the runner is away!",
  ],
  tackle: [
    "Won cleanly in the tackle.",
    "That press pays off at last.",
    "Shoulder to shoulder, and the ball changes hands.",
  ],
  shot: [
    "Struck with real venom!",
    "The keeper is scrambling across.",
    "It rises, it bends, the crowd holds its breath…",
  ],
  save: [
    "Strong wrists from the keeper!",
    "Tipped away at full stretch.",
    "What a stop — the away end groans.",
  ],
  goal: [
    "GOAL! The net ripples and the stand erupts!",
    "GOAL! Buried beyond the keeper's reach!",
    "GOAL! The derby has its moment!",
  ],
  post: [
    "Off the woodwork! Inches from glory.",
    "The post is still shaking.",
  ],
  fulltime: [
    "The whistle goes — the derby is decided.",
    "Full time under the harbor lights.",
  ],
};

export function pickLine(kind, seed) {
  const pool = LINES[kind] || LINES.pass;
  const index = Math.abs(Math.floor(seed * 997)) % pool.length;
  return pool[index];
}

export function minuteLabel(matchSeconds, matchLength) {
  const minute = Math.min(90, Math.floor((matchSeconds / matchLength) * 90));
  return `${minute}'`;
}

export function resultHeadline(score) {
  if (score[0] > score[1]) return "Harbor City take the derby";
  if (score[1] > score[0]) return "Ember United take the derby";
  return "Honours even in the derby";
}
