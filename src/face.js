// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
/**
 * The face as something that waits: its three strokes are swept up into a ring, turn, and are thrown back to their places.
 * They are soft. Every point runs on its own way round the middle, the front end first and the tail after it, so a stroke bends as it is flung.
 * Drawn on a square of 18.
 */
const MIDDLE = [8.6, 9.2], RADIUS = 6.1, DEG = 180 / Math.PI;

// The round, in seconds: he leans back, sweeps the strokes up, turns them, lets go of one after the other, and looks at you.
const LEAN = 0.2, SWEEP = 0.3, WHIRL = 0.86, APART = 0.035, SWING = 0.4, REST = 0.55;
const TAIL = 0.07;     // how much later the tail does what the front end did
const LATE = 0.1;      // the right eye is swept up last, so that no stroke runs into another
const BACK = -24;
/** The ring in degrees and degrees a second: when it is complete, and when it lets go of the first stroke. */
const CAUGHT = { at: 120, speed: 900 }, THROWN = { at: 1245, speed: 1300 };
const READY = LEAN + SWEEP, LET_GO = READY + LATE + WHIRL;

const clamp01 = (x) => Math.min(1, Math.max(0, x));
const smooth = (x) => { const y = clamp01(x); return y * y * (3 - 2 * y); };
const easeOut = (x) => 1 - (1 - clamp01(x)) ** 3;
/** From one place and speed to another place and speed, without a jerk at either end. */
function carry(a, va, b, vb, long, t) {
  const x = clamp01(t / long), y = x * x, z = y * x;
  return a * (2 * z - 3 * y + 1) + va * long * (z - 2 * y + x) + b * (3 * y - 2 * z) + vb * long * (z - y);
}
const ring = (t) => (t < LET_GO ? carry(CAUGHT.at, CAUGHT.speed, THROWN.at, THROWN.speed, LET_GO - READY, t - READY) : THROWN.at + THROWN.speed * (t - LET_GO));

/** One point of a stroke: its place in the face and in the ring, both as an angle round the middle, and its turn to move. */
function makePoint([x, y], onRing, behind, order) {
  const a = Math.atan2(y - MIDDLE[1], x - MIDDLE[0]) * DEG;
  const home = a + Math.round((onRing - a) / 360) * 360, leaves = LET_GO + order * APART + behind * TAIL;
  return {
    home, ring: onRing, behind, leaves, far: Math.hypot(x - MIDDLE[0], y - MIDDLE[1]),
    starts: LEAN + (order === 2 ? 0.07 * behind : order === 1 ? 0.08 + 0.02 * behind : 0.02 + 0.02 * behind),
    // It keeps its speed for most of the way and is caught at the end: slowing down evenly looked hesitant.
    lands: leaves + (1.5 * (1440 + home - onRing - ring(leaves))) / THROWN.speed,
  };
}

function place(p, t) {
  const caught = p.starts + SWEEP;
  let angle = p.home, far = p.far;
  if (t < p.starts) angle += BACK * easeOut(t / LEAN);
  else if (t < caught) {
    const speed = (ring(caught + 0.001) - ring(caught)) / 0.001;
    angle = carry(p.home + BACK * easeOut(p.starts / LEAN), 0, p.ring + ring(caught), speed, SWEEP, t - p.starts);
    far += (RADIUS - far) * smooth((t - p.starts) / SWEEP);
  } else if (t < p.leaves) { angle = p.ring + ring(t); far = RADIUS; }
  else if (t < p.lands) {
    const x = (t - p.leaves) / (p.lands - p.leaves);
    angle = carry(p.ring + ring(p.leaves), THROWN.speed, 1440 + p.home, 0, p.lands - p.leaves, t - p.leaves);
    far = RADIUS + (far - RADIUS) * smooth(x) + 0.5 * Math.sin(x * Math.PI);   // flung a little wide before it comes in
  } else {                                                                      // the front end holds, the tail swings on
    const x = Math.min(1, (t - p.lands) / SWING);
    angle += (4 + 9 * p.behind) * Math.sin(x * 2 * Math.PI) * (1 - x) ** 1.7;
  }
  return [MIDDLE[0] + far * Math.cos(angle / DEG), MIDDLE[1] + far * Math.sin(angle / DEG)];
}

const stroke = (drawn, from, to, order) => drawn.map((p, i) => {
  const x = i / (drawn.length - 1);
  return makePoint(p, from + (to - from) * x, to > from ? 1 - x : x, order);
});
const eye = (x) => Array.from({ length: 13 }, (_, i) => [x, 3.3 + (2.1 * i) / 12]);

/** Points of the smile, evenly apart, from its upper end by the right eye to the left corner. */
function smile() {
  const curve = (a, b, c, d) => Array.from({ length: 40 }, (_, i) => {
    const t = (i + 1) / 40, u = 1 - t;
    return [0, 1].map((k) => u * u * u * a[k] + 3 * u * u * t * b[k] + 3 * u * t * t * c[k] + t * t * t * d[k]);
  });
  const fine = [
    ...Array.from({ length: 13 }, (_, i) => [14, 8.9 + (1.9 * i) / 12]),
    ...curve([14, 10.8], [14, 13.5], [11.7, 15.3], [8.7, 15.3]),
    ...curve([8.7, 15.3], [6.2, 15.3], [4.3, 14.4], [3, 12.9]),
  ];
  const far = [0];
  for (let i = 1; i < fine.length; i++) far.push(far[i - 1] + Math.hypot(fine[i][0] - fine[i - 1][0], fine[i][1] - fine[i - 1][1]));
  return Array.from({ length: 33 }, (_, i) => {
    const want = (far.at(-1) * i) / 32, k = Math.max(1, far.findIndex((v) => v >= want - 1e-9)), part = (want - far[k - 1]) / Math.max(1e-9, far[k] - far[k - 1]);
    return [0, 1].map((j) => fine[k - 1][j] + (fine[k][j] - fine[k - 1][j]) * part);
  });
}

const STROKES = [stroke(eye(5), 245, 189, 0), stroke(eye(14), 274, 330, 1), stroke(smile(), 0, 160, 2)];
const SETTLED = Math.max(...STROKES.flat().map((p) => p.lands)) + SWING;
/** Length of one round in seconds. */
export const ROUND = SETTLED + REST;

/** The two eyes and the smile at a moment, as the `d` of an SVG path. He blinks once he has settled. */
export function facePath(time) {
  const t = time % ROUND, x = (t - SETTLED) / REST, lid = x > 0.2 && x < 0.55 ? Math.sin(((x - 0.2) / 0.35) * Math.PI) : 0;
  return STROKES.map((points, i) => {
    const line = points.map((p) => place(p, t)), level = (line[0][1] + line.at(-1)[1]) / 2;
    const shown = i < 2 && lid > 0 ? line.map(([a, b]) => [a, level + (b - level) * (1 - 0.95 * lid)]) : line;
    return "M" + shown.map(([a, b]) => `${a.toFixed(2)} ${b.toFixed(2)}`).join("L");
  }).join("");
}

/** Puts the face into an <svg> and plays it for as long as it is asked to. */
export class FaceLoader {
  #path; #start = 0; #frame = 0;
  constructor(svg) {
    svg.setAttribute("viewBox", "0 0 18 18");
    svg.setAttribute("aria-hidden", "true");
    this.#path = svg.appendChild(document.createElementNS("http://www.w3.org/2000/svg", "path"));
    for (const [k, v] of Object.entries({ fill: "none", stroke: "currentColor", "stroke-width": 2.1, "stroke-linecap": "round", "stroke-linejoin": "round" })) this.#path.setAttribute(k, v);
    this.show(0);
  }
  show(time) { this.#path.setAttribute("d", facePath(time)); }
  play() {
    if (this.#frame || matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    this.#start = performance.now();
    const tick = (now) => { this.show(Math.max(0, now - this.#start) / 1000); this.#frame = requestAnimationFrame(tick); };
    this.#frame = requestAnimationFrame(tick);
  }
  stop() { cancelAnimationFrame(this.#frame); this.#frame = 0; this.show(0); }
}
