// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
import { Glide } from "./motion.js";
import { JarvisOrb } from "./orb.js";
import { Pill } from "./pill.js";
import { Voice } from "./voice.js";

/** Distance from the top of the screen to the middle of the orb: at rest, and when he has been called. */
const PERCH = 58, CALLED = 212;
/** Seconds an answer stays before he goes back to rest. */
const READING = 4;
/** Seconds he listens at most, so that the microphone is never left open. */
const PATIENCE = 30;

/**
 * Put your own assistant here. It is called when you have finished speaking, and he thinks until it returns.
 * Give back { state: "answered" | "yes" | "no" | "failed", text }.
 */
async function think() {
  await new Promise((done) => setTimeout(done, 2500));
  return { state: "yes", text: "At your service" };
}

const mover = document.getElementById("mover");
const orb = new JarvisOrb(document.getElementById("orb"), { diameter: 172 });
const pill = new Pill(document.getElementById("pill"));
const voice = new Voice();
const glide = new Glide(PERCH);
let round = 0, sinking = 0, idle = 0, last = 0, moving = 0;
orb.idleTime = () => idle;
orb.motion.fold.patience = 0;

function place() { mover.style.transform = `translate(0, ${glide.now}px)`; }
function move(to) {
  glide.goal = to;
  if (matchMedia("(prefers-reduced-motion: reduce)").matches) { glide.now = to; return place(); }
  if (moving) return;
  last = 0;
  const tick = (now) => {
    glide.step(last ? Math.min(0.05, (now - last) / 1000) : 1 / 60);
    last = now;
    place();
    moving = glide.resting ? 0 : requestAnimationFrame(tick);
  };
  moving = requestAnimationFrame(tick);
}
place();

function rest() {
  round++; clearTimeout(sinking); voice.stop();
  orb.state = "idle"; orb.awake = false; orb.level = 0;
  pill.hide(); document.body.classList.remove("up"); move(PERCH);
}

async function call() {
  const mine = ++round;
  clearTimeout(sinking); pill.hide();
  document.body.classList.add("up"); move(CALLED);
  orb.awake = true; orb.state = "listening";
  try { await voice.start(); } catch { if (mine === round) end({ state: "failed", text: "No microphone" }); return; }
  if (mine !== round) return;             // whatever came in between has seen to the microphone
  sinking = setTimeout(finish, PATIENCE * 1000);
  const listen = () => { if (mine !== round) return; orb.level = voice.level; requestAnimationFrame(listen); };
  listen();
}

async function finish() {
  const mine = ++round;
  clearTimeout(sinking); voice.stop(); orb.level = 0; orb.state = "thinking"; pill.show("Thinking", { tone: "thinking" });
  let answer;
  try { answer = await think(); } catch (problem) { answer = { state: "failed", text: problem.message }; }
  if (mine === round) end(answer);
}

function end({ state, text }) {
  orb.state = state; pill.show(text, { tone: state });
  sinking = setTimeout(rest, READING * 1000);
}

window.jarvis.onPress(() => { if (orb.state === "listening") finish(); else if (orb.state === "thinking") rest(); else call(); });
window.jarvis.onPointer(([x, y]) => orb.lookAt(x, y));
window.jarvis.onIdle((seconds) => { idle = seconds; if (seconds < 5) orb.wake(); });
