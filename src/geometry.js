// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
/**
 * Every stroke of light in the hologram, written once at the start.
 *
 * A fixed stroke runs from `a` to `b`. A flowing one lives on a stream instead:
 * a = (place along it, offset outwards, offset sideways), b = (length along it, then how far it reaches across).
 * The fourth number of `a` is half the width in points, of `b` the brightness.
 * info = (part, seed, place on its path or index of its stream, kind).
 *
 * Sizes are in units of the outer radius. All sums are rounded to 32 bits, so the shape matches the Swift original stroke for stroke.
 */

/** Each part turns, and opens, on its own. The numbers are used in the shader. */
export const Part = { near: 0, through: 1, heart: 2, disc: 4, arcs: 5, motes: 6, globe: 7 };
const Kind = { trace: 0, tick: 1, mote: 3, flow: 4, mark: 5 };

export const FLOATS_PER_STROKE = 12;
export const STREAMS = 14;

/** Size of the ball in the very middle, before the shader widens it. */
const CORE = 0.118;
const f = Math.fround;
const int = Math.trunc;

/** Small seeded generator, so he looks the same on every launch. */
function splitMix(seed) {
  const mask = (1n << 64n) - 1n;
  let state = seed;
  return () => {
    state = (state + 0x9e3779b97f4a7c15n) & mask;
    let z = state;
    z = ((z ^ (z >> 30n)) * 0xbf58476d1ce4e5b9n) & mask;
    z = ((z ^ (z >> 27n)) * 0x94d049bb133111ebn) & mask;
    return Number((z ^ (z >> 31n)) >> 40n) / (1 << 24);
  };
}

const polar = (r, t, z) => [r * Math.cos(t), r * Math.sin(t), z];

/** A plane tipped by `angle` from facing the viewer, each to a different side. */
function lean(i, angle) {
  const side = i * 2.39996 + 0.6;
  return [Math.sin(angle) * Math.cos(side), Math.sin(angle) * Math.sin(side), Math.cos(angle)];
}

/** Where an orbit should begin so that its open end is at the far side and never in front of the ball. */
const behind = (n, sweep) => Math.atan2(n[1] * n[2], n[0]) + Math.PI + (2 * Math.PI - sweep) / 2;

export function makeGeometry() {
  const unit = splitMix(0x4a4152564953n);
  const strokes = [];
  const streams = [];
  const count = () => strokes.length / FLOATS_PER_STROKE;

  // Writing strokes

  const flow = (part, stream, u, at, length, light, seed, width) =>
    strokes.push(u, at[0], at[1], width, length, 0, 0, light, part, seed, stream, Kind.flow);
  const mark = (part, stream, u, at, reach, light) =>
    strokes.push(u, at[0], at[1], 0.55, 0, reach[0], reach[1], light, part, unit(), stream, Kind.mark);
  const add = (part, a, b, width, light, seed, place = 0, kind = Kind.trace) =>
    strokes.push(...a, width, ...b, light, part, seed - Math.floor(seed), place, kind);

  // The ball

  function circle(part, r, gap, light) {
    const steps = 104, seed = unit();
    for (let i = 0; i < steps; i++) {
      if (unit() < gap) continue;
      const t = (6.283 * i) / steps;
      add(part, polar(r, t, 0), polar(r, t + 6.283 / steps, 0), 0.85, light, seed + int(i / 5) * 0.17, i / steps);
    }
  }

  /** The rim of the ball: true circles that always face the viewer and share one centre. */
  function heart() {
    circle(Part.heart, CORE * 1.02, 0.15, 0.24);
    circle(Part.heart, CORE * 1.5, 0.5, 0.15);
    for (let i = 0; i < 72; i++) {
      const t = (i / 72) * 6.283, long = i % 6 === 0;
      add(Part.heart, polar(CORE * 1.2, t, 0), polar(CORE * (long ? 1.4 : 1.28), t, 0), 0.5, long ? 0.2 : 0.09, unit(), 0, Kind.tick);
    }
  }

  /** The ball itself, drawn only by data running around it. However it turns, its outline is a circle. */
  function globe() {
    for (let k = 1; k < 12; k++) {
      const tilt = f(f(k / 12) * f(3.1415925)), r = CORE * Math.sin(tilt), y = CORE * Math.cos(tilt);
      const steps = Math.max(14, int(f(76 * f(Math.sin(tilt))))), seed = unit();
      for (let i = 0; i < steps; i++) {
        if (unit() >= 0.8) continue;
        const t = (6.283 * i) / steps, n = t + (6.283 / steps) * 0.8;
        add(Part.globe, [r * Math.cos(t), y, r * Math.sin(t)], [r * Math.cos(n), y, r * Math.sin(n)], 0.48, 0.4, seed + int(i / 4) * 0.17, i / steps);
      }
    }
    for (let k = 0; k < 6; k++) {
      const turn = (k / 6) * Math.PI, seed = unit();
      const at = (t) => [CORE * Math.sin(t) * Math.cos(turn), CORE * Math.cos(t), CORE * Math.sin(t) * Math.sin(turn)];
      for (let i = 0; i < 72; i++) {
        if (unit() >= 0.55) continue;
        const t = (6.283 * i) / 72;
        add(Part.globe, at(t), at(t + 0.07), 0.4, 0.26, seed + int(i / 4) * 0.17, i / 72);
      }
    }
  }

  /** Dust. */
  function motes() {
    for (let i = 0; i < 200; i++) {
      const y = unit() * 2 - 1, t = unit() * 6.283, ring = Math.sqrt(1 - y * y), far = 0.35 + 0.9 * unit();
      const p = [ring * Math.cos(t) * far, y * far, ring * Math.sin(t) * far];
      const c = [p[1] * 0.05 - p[2], p[2] * 0.1 - p[0] * 0.05, p[0] - p[1] * 0.1];
      const drift = (0.004 + 0.035 * unit() ** 5) / Math.hypot(...c);
      const width = 0.6 + 0.5 * unit() ** 6;
      add(Part.motes, p, p.map((v, j) => v + c[j] * drift), width, 0.6, unit(), 0, Kind.mote);
    }
  }

  // The currents

  /** Writes data onto a new stream: packets of dashes across its lanes, bright at the head and thinning out behind. */
  function stream(part, { normal, r, sweep, start, lanes, gap, upright = false, light, closed = false }) {
    const index = streams.length / FLOATS_PER_STROKE;
    // Everything runs at a similar pace along its path, so long paths take longer to cross.
    streams.push(...normal, start ?? unit() * 6.283);
    streams.push(r, r, sweep, ((0.75 + 0.5 * unit()) * 1.15) / (sweep * Math.max(r, 0.45)));
    streams.push(...(closed ? [0.015, 0.035, int(unit() * 6), 1] : [0.006, 0.012, unit() * 6, upright ? 2 : 0]));

    const cell = f(f(0.02) / f(f(sweep) * f(r)));      // one character of data, as a share of the path
    const across = (lane) => {
      const d = (lane - (lanes - 1) / 2) * gap;
      return upright ? [0, d] : [d, 0];
    };
    let u = 0;
    while (u < 1) {
      const cells = 12 + int(unit() * 34), seed = unit(), strength = light * (0.55 + 0.9 * unit());
      for (let lane = 0; lane < lanes; lane++) {
        if (unit() >= 0.88) continue;
        const at = across(lane), late = int(unit() * 5);
        for (let c = 0; c < cells - late; ) {
          const run = 1 + int(f(f(f(unit()) ** f(1.6)) * 9));
          if (unit() < 0.76) {
            const head = c / cells;
            flow(part, index, u + c * cell, at, (run - 0.35) * cell, strength * (0.22 + 1.2 * head * head), seed, 0.4 + 0.26 * head);
          }
          c += run;
        }
      }
      // Marks across the lanes: where one packet ends and the next begins, and steps between lanes.
      for (let i = 0; i < 1 + int(cells / 24); i++) {
        const c = int(unit() * cells), from = int(unit() * lanes), at = across(from), to = across(from + 1);
        mark(part, index, u + c * cell, at, [to[0] - at[0], to[1] - at[1]], strength * (0.3 + (0.8 * c) / cells));
      }
      for (let i = 0; i < 2; i++) flow(part, index, u + cells * cell, across(int(unit() * lanes)), 0.3 * cell, strength * 2.2, seed, 1.05);
      u = f(u + f(f(cells * cell) + f(cell * f(1 + f(5 * unit())))));
    }
    // Fine marks along the outer edge. These are what the voice moves.
    const edge = across(lanes - 0.5), fine = part === Part.arcs ? 14 : part === Part.disc ? 5 : 0;
    for (let i = 0; i < int(sweep * r * fine); i++) mark(part, index, unit(), edge, [0.012 + 0.018 * unit(), 0], light * 0.5);
  }

  /** The three innermost orbits, which stay when he is folded away. */
  function innerOrbits() {
    for (let i = 0; i < 3; i++) {
      const normal = lean(i, 1.4 - 0.1 * i);
      stream(Part.near, { normal, r: 0.46 + 0.075 * i, sweep: 5.8, start: behind(normal, 5.8), lanes: 5, gap: 0.016, upright: true, light: 1 });
    }
  }

  /**
   * Every current is an orbit about the ball: same centre, same direction round, whatever its lean. Steep ones pass in front of
   * the ball, large and bright, and go back behind it. They stop short of standing on edge, where an orbit becomes a straight line.
   */
  function outerOrbits() {
    for (let i = 0; i < 4; i++) {
      const normal = lean(i * 2 + 1, 1.22 - 0.1 * i);
      stream(Part.through, { normal, r: 0.74 + 0.08 * i, sweep: 5.8, start: behind(normal, 5.8), lanes: 6 + (i % 3), gap: 0.018, upright: true, light: 1.15 });
    }
    // Flatter rounds between them hold the circle together.
    for (let i = 0; i < 4; i++) {
      stream(Part.through, { normal: lean(i, 0.28 + 0.1 * i), r: 0.66 + 0.11 * i, sweep: 3.4 + 2 * unit(), lanes: 4, gap: 0.016, light: 0.75 });
    }
    // The disc that cuts through the middle, wide as a river, and the broken outer rings.
    stream(Part.disc, { normal: [0, 0, 1], r: 0.98, sweep: 6.2832, lanes: 9, gap: 0.024, light: 0.7, closed: true });
    stream(Part.arcs, { normal: lean(1, 0.18), r: 1.2, sweep: 3.3, start: -0.9, lanes: 6, gap: 0.018, light: 1.05 });
    stream(Part.arcs, { normal: lean(3, 0.42), r: 1.1, sweep: 2.6, start: 2.2, lanes: 5, gap: 0.018, light: 0.95 });
  }

  heart();
  const ball = [count()];
  globe();
  ball.push(count());
  motes();
  const inner = [count()];
  innerOrbits();
  inner.push(count());
  outerOrbits();

  return {
    strokes: new Float32Array(strokes),
    streams: new Float32Array(streams),
    all: [[0, count()]],
    /** All there is to see of him at rest: the ball and the three innermost orbits. The rest need not be drawn then. */
    few: [ball, inner],
  };
}
