import assert from "node:assert/strict";
import { test } from "node:test";
import { FaceLoader, ROUND, facePath } from "../src/face.js";
import { FLOATS_PER_STROKE, STREAMS, makeGeometry } from "../src/geometry.js";
import { Glide, OrbMotion, STATES } from "../src/motion.js";

const run = (motion, seconds, state, voice = 0, calm = false) => { for (let i = 0; i < seconds * 60; i++) motion.step(1 / 60, state, voice, calm); };

test("the shape is the one the Swift original makes, on every launch", () => {
  const shape = makeGeometry();
  assert.equal(shape.strokes.length / FLOATS_PER_STROKE, 4287);
  assert.equal(shape.streams.length / 12, STREAMS);
  assert.deepEqual(shape.few, [[203, 910], [1110, 1598]]);
  assert.ok(shape.strokes.every(Number.isFinite));
  assert.deepEqual(makeGeometry().strokes, shape.strokes);
});

test("he opens when called, folds after a rest, and opens again", () => {
  const motion = new OrbMotion();
  motion.awake = true; run(motion, 3, "idle"); assert.equal(motion.fold.progress, 1);
  motion.awake = false; run(motion, 5, "idle"); assert.equal(motion.fold.progress, 1, "not before six seconds");
  run(motion, 4, "idle"); assert.equal(motion.fold.progress, 0);
  run(motion, 3, "listening"); assert.equal(motion.fold.progress, 1);
});

test("a call halfway through folding turns it round without a jump", () => {
  const motion = new OrbMotion();
  run(motion, 3, "listening"); motion.fold.patience = 0; run(motion, 0.8, "idle");
  const before = motion.fold.progress; assert.ok(before > 0.1 && before < 0.9);
  motion.step(1 / 60, "listening", 0); assert.ok(Math.abs(motion.fold.progress - before) < 0.02);
});

test("he comes to a stop when nobody is there, and moves on when somebody is back", () => {
  const motion = new OrbMotion();
  motion.alone = true; motion.fold.patience = 0; run(motion, 12, "idle"); assert.ok(motion.still);
  motion.alone = false; run(motion, 1, "idle"); assert.ok(!motion.still);
});

test("every state gives finite numbers, also with reduced motion", () => {
  for (const state of STATES) for (const calm of [false, true]) {
    const motion = new OrbMotion(); run(motion, 2, state, 0.8, calm);
    assert.ok([motion.phase, motion.spin, motion.flow, motion.level, motion.bright, motion.built, ...motion.tint, ...motion.rings].every(Number.isFinite), state);
  }
});

test("the spring arrives and never passes its goal", () => {
  const glide = new Glide(58); glide.goal = 212;
  for (let i = 0; i < 120; i++) assert.ok(glide.step(1 / 60) <= 212);
  assert.ok(glide.resting);
});

test("the face starts and ends as itself, and never leaves its square by much", () => {
  assert.equal(typeof FaceLoader, "function");
  const points = (time) => facePath(time).match(/-?[\d.]+/g).map(Number);
  points(0).forEach((v, i) => assert.ok(Math.abs(v - points(ROUND - 0.001)[i]) < 0.05));
  for (let t = 0; t < ROUND; t += 1 / 60) assert.ok(points(t).every((v) => v > 0 && v < 18.5), `at ${t}`);
});
