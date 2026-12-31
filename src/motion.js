// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
/** What he is doing. `idle` is rest, or waiting for you once he is awake. */
export const STATES = ["idle", "listening", "thinking", "answered", "yes", "no", "failed"];

const GREEN = [0.16, 0.95, 0.52], CORAL = [1, 0.3, 0.26], AMBER = [1, 0.66, 0.2];

/** Where he is heading in a state. `OrbMotion` eases towards it. */
function targetFor(state, level) {
  const rest = { speed: 0.35, swirl: 0.04, bright: 0.85, tint: null, tintMix: 0 };
  switch (state) {
    case "listening": return { ...rest, speed: 1.3, swirl: 0.05, bright: 0.95 + 0.25 * level };
    case "thinking": return { ...rest, speed: 2, swirl: 1.6, bright: 1 };
    // His own voice drives him while he talks.
    case "answered": return { ...rest, speed: 0.35 + 0.8 * level, bright: 1 + 0.25 * level };
    case "yes": case "no":
      return { ...rest, speed: 0.35 + 0.8 * level, bright: 1 + 0.25 * level, tint: state === "yes" ? GREEN : CORAL, tintMix: 0.86 };
    case "failed": return { ...rest, speed: 0.15, bright: 0.6, tint: AMBER, tintMix: 0.9 };
    default: return rest;
  }
}

const clamp = (x, low, high) => Math.min(high, Math.max(low, x));
/** 0 to 1, passing 1 slightly before it settles. */
function settle(x) {
  const t = clamp(x, 0, 1) - 1, over = 1.15;
  return 1 + (over + 1) * t * t * t + over * t * t;
}

/**
 * How far he has opened. At rest the data circles in one small eddy; when called, the currents open from the inside out.
 * Every layer is a function of one progress value, so a call that arrives halfway through closing simply turns it round.
 */
export class Unfold {
  born = 0;            // the heart growing out of its centre, once, when it first appears
  progress = 0;
  patience = 6;        // seconds without being needed before the layers close
  #velocity = 0;
  #unused = 0;

  get moving() { return this.born < 1 || Math.abs(this.#velocity) > 0.01; }
  get ball() { return settle(this.born); }
  layer(from, to) { return settle((this.progress - from) / (to - from)); }

  step(dt, wish, calm) {
    this.born = Math.min(1, this.born + dt / 0.7);
    this.#unused = wish === "rest" ? this.#unused + dt : 0;
    const opening = wish === "open" || (wish === "rest" && this.#unused < this.patience);
    if (this.born <= 0.55) return;
    if (calm) { this.progress = opening ? 1 : 0; this.#velocity = 0; return; }
    const speed = opening ? 1 / 1.3 : -1 / 1.5;
    this.#velocity += (speed - this.#velocity) * (1 - Math.exp(-dt * 12));
    this.progress += this.#velocity * dt;
    if (this.progress <= 0 || this.progress >= 1) { this.progress = clamp(this.progress, 0, 1); this.#velocity = 0; }
  }
}

/** How fast everything moves at rest, next to its usual speed. */
const DRIFT = 0.25;
/** Radians a second for the three inner rings at rest. The fastest goes once round in 48 seconds, and they never line up for long. */
const TURNING = [0.13, -0.09, 0.06];

/** Integrates every angle frame by frame, so a change of speed never makes the light jump. */
export class OrbMotion {
  phase = 1.4; spin = 0; level = 0; bright = 0.85;
  tint = [1, 1, 1]; tintMix = 0;
  built = 1;           // how much of the hologram has been assembled
  flow = 0;            // how far the data has run
  rings = [0, 0, 0];
  fold = new Unfold();
  /** Set while someone is using him. */
  awake = false;
  /** Nobody is there. Then he comes to a stop, and a still picture need not be drawn again. */
  alone = false;
  #speed = 0.35; #swirl = 0.04; #haste = 1; #life = 1;

  get still() { return this.#life === 0 && !this.fold.moving; }

  step(dt, state, voice, calm = false) {
    const ease = (x, to, rate) => x + (to - x) * (1 - Math.exp(-dt * rate));
    // Quick to rise and nearly as quick to fall, so every word is its own beat. Calmer with reduced motion.
    this.level = ease(this.level, calm ? voice * 0.3 : voice, voice > this.level ? 26 : 13);
    const to = targetFor(state, this.level), pace = calm ? 0.2 : 1;
    this.#speed = ease(this.#speed, to.speed * pace, 4);
    this.#swirl = ease(this.#swirl, calm ? 0 : to.swirl, 4);
    this.bright = ease(this.bright, to.bright, 6);
    this.tintMix = ease(this.tintMix, to.tintMix, 7);
    if (to.tint) this.tint = this.tintMix < 0.05 ? to.tint : this.tint.map((v, i) => ease(v, to.tint[i], 8));
    this.built = ease(this.built, state === "failed" ? 0.55 : 1, 2.2);
    this.fold.step(dt, state === "failed" ? "shut" : state === "idle" && !this.awake ? "rest" : "open", calm);

    // At rest he drifts. When called he is up to speed almost at once.
    const resting = state === "idle" && !this.awake, stops = resting && (this.alone || calm);
    this.#haste = ease(this.#haste, resting ? DRIFT : 1, resting ? 1.5 : 9);
    this.#life = ease(this.#life, stops ? 0 : 1, resting ? 1.2 : 12);
    if (stops && this.#life < 0.004) this.#life = 0;
    // The rings turn at rest. When he opens they go back the short way to where they belong in the larger picture.
    this.rings = this.rings.map((r, i) => (resting ? r + TURNING[i] * dt * this.#life : ease(r - Math.round(r / (2 * Math.PI)) * 2 * Math.PI, 0, 3)));
    this.phase += dt * this.#speed * this.#haste * this.#life;
    this.flow += dt * (0.4 + 0.6 * this.#speed) * pace * this.#haste * this.#life;
    this.spin += dt * this.#swirl * this.#life;
  }
}

/** One spring for everything that moves when he changes place. Critically damped: as fast as possible without passing the goal. */
export class Glide {
  #speed = 0;
  constructor(at, response = 0.5) { this.now = at; this.goal = at; this.response = response; }
  get resting() { return this.now === this.goal && this.#speed === 0; }
  step(dt) {
    const w = (2 * Math.PI) / this.response, off = this.now - this.goal, pull = this.#speed + w * off, fade = Math.exp(-w * dt);
    this.now = this.goal + (off + pull * dt) * fade;
    this.#speed = (this.#speed - w * dt * pull) * fade;
    if (Math.abs(this.now - this.goal) < 0.2 && Math.abs(this.#speed) < 4) { this.now = this.goal; this.#speed = 0; }
    return this.now;
  }
}
