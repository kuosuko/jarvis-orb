// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
import { FLOATS_PER_STROKE, makeGeometry } from "./geometry.js";
import { OrbMotion, STATES } from "./motion.js";
import { developFragment, screenVertex, strokeFragment, strokeVertex } from "./shaders.js";

/** Side of the picture over the diameter of the ball, with room for rings that swing close to the eye. */
export const ROOM = 1.7;
/** Pictures a second at rest, where nothing moves half a pixel in that time, and while he waits, awake, for you. */
const SLOW = 10, WAITING = 30;
/** Seconds without a key or the pointer after which nobody is watching. */
const LEAVE = 90;

// Rotations, column by column.
const rotX = (a) => { const c = Math.cos(a), s = Math.sin(a); return [1, 0, 0, 0, c, s, 0, -s, c]; };
const rotY = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, 0, -s, 0, 1, 0, s, 0, c]; };
const rotZ = (a) => { const c = Math.cos(a), s = Math.sin(a); return [c, s, 0, -s, c, 0, 0, 0, 1]; };
const mul = (...all) => all.reduce((m, n) => m.map((_, i) => {
  const row = i % 3, col = i - row;
  return m[row] * n[col] + m[row + 3] * n[col + 1] + m[row + 6] * n[col + 2];
}));

function compile(gl, vertex, fragment) {
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, vertex], [gl.FRAGMENT_SHADER, fragment]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS) && !gl.isContextLost()) {
    const log = gl.getAttachedShaders(program).map((s) => gl.getShaderInfoLog(s)).join("\n");
    throw new Error(`The orb's shader did not compile: ${gl.getProgramInfoLog(program)}\n${log}`);
  }
  const uniforms = {};
  for (let i = 0; i < gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS); i++) {
    const name = gl.getActiveUniform(program, i).name.replace("[0]", "");
    uniforms[name] = gl.getUniformLocation(program, name);
  }
  return { program, uniforms };
}

/**
 * The J.A.R.V.I.S. hologram on a canvas.
 *
 *   const orb = new JarvisOrb(canvas, { diameter: 172 });
 *   orb.awake = true;           // called: he opens
 *   orb.state = "listening";    // idle, listening, thinking, answered, yes, no, failed
 *   orb.level = 0.6;            // loudness of whoever is speaking, 0 to 1
 */
export class JarvisOrb {
  #gl; #canvas; #geometry = makeGeometry(); #stroke; #develop; #lines; #sum; #sumSide = 0;
  #state = "idle"; #diameter; #pointer = null; #look = [0, 0];
  #last = 0; #frame = 0; #timer = 0; #touched = performance.now(); #calm = matchMedia("(prefers-reduced-motion: reduce)");
  #end = new AbortController();
  motion = new OrbMotion();
  level = 0;
  /** Seconds since anybody touched the computer. A page only knows about itself; Electron can ask the system. */
  idleTime = () => (performance.now() - this.#touched) / 1000;

  constructor(canvas, { diameter = 172, running = true, preserve = false } = {}) {
    const gl = canvas.getContext("webgl2", { alpha: true, premultipliedAlpha: true, antialias: false, depth: false, preserveDrawingBuffer: preserve });
    if (!gl) throw new Error("This browser has no WebGL 2, which the orb is drawn with.");
    this.#gl = gl; this.#canvas = canvas;
    this.#build();
    this.diameter = diameter;
    const { signal } = this.#end;
    addEventListener("pointermove", (e) => { this.lookAt(e.clientX, e.clientY); this.#touched = performance.now(); this.#wakeIfStill(); }, { signal, passive: true });
    addEventListener("keydown", () => { this.#touched = performance.now(); this.#wakeIfStill(); }, { signal });
    canvas.addEventListener("webglcontextlost", (e) => { e.preventDefault(); this.stop(); }, { signal });
    canvas.addEventListener("webglcontextrestored", () => { this.#build(); this.start(); }, { signal });
    if (running) this.start();
  }

  get state() { return this.#state; }
  set state(state) {
    if (!STATES.includes(state)) throw new Error(`Unknown state "${state}". Use one of: ${STATES.join(", ")}.`);
    this.#state = state;
    this.#hurry();
  }
  /** Whether he has been called. Awake he stays open; otherwise he folds into a small globe after six seconds. */
  get awake() { return this.motion.awake; }
  set awake(awake) { this.motion.awake = awake; this.#hurry(); }

  /** Size of the ball in CSS pixels. The canvas is larger, because the rings swing outside it. */
  get diameter() { return this.#diameter; }
  set diameter(diameter) {
    this.#diameter = diameter;
    this.#canvas.style.width = this.#canvas.style.height = `${diameter * ROOM}px`;
    this.#hurry();
  }

  /** Called, he turns a little to face this point of the window. That shows his depth better than any shading. */
  lookAt(x, y) { this.#pointer = [x, y]; }

  start() { if (!this.#running) { this.#last = 0; this.#frame = requestAnimationFrame(this.#tick); } }
  stop() { cancelAnimationFrame(this.#frame); clearTimeout(this.#timer); this.#frame = this.#timer = 0; }
  destroy() { this.stop(); this.#end.abort(); this.#gl.getExtension("WEBGL_lose_context")?.loseContext(); }

  /** One step in time without drawing, for tests and for making films. */
  step(seconds) { this.motion.step(seconds, this.#state, this.level, this.#calm.matches); }

  draw() {
    const gl = this.#gl, scale = devicePixelRatio || 1, side = Math.floor(this.#diameter * ROOM * scale);
    if (gl.isContextLost()) return;
    if (this.#canvas.width !== side) this.#canvas.width = this.#canvas.height = side;
    this.#sumOf(side);
    gl.viewport(0, 0, side, side);

    gl.bindFramebuffer(gl.FRAMEBUFFER, this.#sum.frame);
    gl.clearColor(0, 0, 0, 0);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE);
    gl.useProgram(this.#stroke.program);
    this.#setScene(side, scale);
    gl.bindVertexArray(this.#lines.array);
    for (const [first, end] of this.motion.fold.progress === 0 ? this.#geometry.few : this.#geometry.all) {
      this.#pointAt(first);
      gl.uniform1i(this.#stroke.uniforms.u_first, first);
      gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, end - first);
    }
    gl.bindVertexArray(null);

    gl.bindFramebuffer(gl.FRAMEBUFFER, null);
    gl.disable(gl.BLEND);
    gl.clear(gl.COLOR_BUFFER_BIT);
    gl.useProgram(this.#develop.program);
    gl.bindTexture(gl.TEXTURE_2D, this.#sum.texture);
    gl.uniform2f(this.#develop.uniforms.u_view, side, side);
    gl.uniform1f(this.#develop.uniforms.u_scale, scale);
    gl.drawArrays(gl.TRIANGLES, 0, 3);
  }

  // The clock

  get #running() { return this.#frame !== 0 || this.#timer !== 0; }
  get #quiet() { return (this.#state === "idle" || this.#state === "failed") && !this.motion.fold.moving; }

  #tick = (now) => {
    const rate = !this.#quiet ? Infinity : this.motion.awake ? WAITING : SLOW;
    const dt = this.#last ? Math.min((now - this.#last) / 1000, 0.1) : 0;
    this.#last = now;
    this.motion.alone = this.idleTime() > LEAVE;
    this.step(dt);
    this.#follow(dt);
    this.draw();
    this.#frame = 0;
    // He stands still: the last picture stays up by itself and costs nothing.
    if (this.#quiet && !this.motion.awake && this.motion.still) { this.#timer = 0; return; }
    if (rate === Infinity) { this.#frame = requestAnimationFrame(this.#tick); return; }
    this.#timer = setTimeout(() => { this.#timer = 0; this.#frame = requestAnimationFrame(this.#tick); }, 1000 / rate - 6);
  };

  /** Something changed, so the next picture is due now rather than at the slow pace of rest. */
  #hurry() {
    if (this.#timer) { clearTimeout(this.#timer); this.#timer = 0; this.#frame = requestAnimationFrame(this.#tick); }
    else if (this.#last) this.start();
  }
  #wakeIfStill() { if (this.#last && !this.#running) this.start(); }
  /** For Electron: somebody is back at the computer. */
  wake() { this.#touched = performance.now(); this.#wakeIfStill(); }

  #follow(dt) {
    let goal = [0, 0];
    if (this.#pointer && !this.#calm.matches && (this.motion.awake || this.#state !== "idle")) {
      const box = this.#canvas.getBoundingClientRect();
      const x = this.#pointer[0] - (box.left + box.width / 2), y = box.top + box.height / 2 - this.#pointer[1], far = Math.hypot(x, y) + 420;
      goal = [(x / far) * 0.6, (y / far) * 0.42];
    }
    this.#look = this.#look.map((v, i) => v + (goal[i] - v) * (1 - Math.exp(-6 * dt)));
  }

  // The graphics card

  #build() {
    const gl = this.#gl;
    if (!gl.getExtension("EXT_color_buffer_float") && !gl.getExtension("EXT_color_buffer_half_float")) {
      throw new Error("This graphics card cannot add up light in 16 bits, which the orb needs.");
    }
    this.#stroke = compile(gl, strokeVertex, strokeFragment);
    this.#develop = compile(gl, screenVertex, developFragment);
    this.#sum = null; this.#sumSide = 0;
    const buffer = gl.createBuffer(), array = gl.createVertexArray();
    gl.bindVertexArray(array);
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.bufferData(gl.ARRAY_BUFFER, this.#geometry.strokes, gl.STATIC_DRAW);
    for (let i = 0; i < 3; i++) { gl.enableVertexAttribArray(i); gl.vertexAttribDivisor(i, 1); }
    this.#lines = { buffer, array };
    gl.bindVertexArray(null);
    gl.useProgram(this.#stroke.program);
    gl.uniform4fv(this.#stroke.uniforms.u_streams, this.#geometry.streams);
  }

  #pointAt(first) {
    const gl = this.#gl, stride = FLOATS_PER_STROKE * 4;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.#lines.buffer);
    for (let i = 0; i < 3; i++) gl.vertexAttribPointer(i, 4, gl.FLOAT, false, stride, first * stride + i * 16);
  }

  /** Where light is added up before it becomes colour: 16 bits, so that bright places do not clip. */
  #sumOf(side) {
    if (this.#sumSide === side) return;
    const gl = this.#gl;
    if (this.#sum) { gl.deleteTexture(this.#sum.texture); gl.deleteFramebuffer(this.#sum.frame); }
    const texture = gl.createTexture(), frame = gl.createFramebuffer();
    gl.bindTexture(gl.TEXTURE_2D, texture);
    gl.texStorage2D(gl.TEXTURE_2D, 1, gl.RGBA16F, side, side);
    for (const [key, value] of [[gl.TEXTURE_MIN_FILTER, gl.LINEAR], [gl.TEXTURE_MAG_FILTER, gl.LINEAR], [gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE], [gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE]]) gl.texParameteri(gl.TEXTURE_2D, key, value);
    gl.bindFramebuffer(gl.FRAMEBUFFER, frame);
    gl.framebufferTexture2D(gl.FRAMEBUFFER, gl.COLOR_ATTACHMENT0, gl.TEXTURE_2D, texture, 0);
    this.#sum = { texture, frame }; this.#sumSide = side;
  }

  #setScene(side, scale) {
    const gl = this.#gl, u = this.#stroke.uniforms, m = this.motion, t = m.phase, s = m.spin, heart = m.fold.ball;
    const layer = (from, to) => m.fold.layer(from, to) * heart, shut = 1 - m.fold.progress;
    // The few orbits that stay are the inner ones, so they are drawn larger to fill the same room.
    const small = Math.min(1, Math.max(0, (120 - this.#diameter) / 60));

    // Everything hangs in one space that leans, and turns a little towards the pointer.
    const gaze = mul(rotY(this.#look[0]), rotX(-this.#look[1]));
    const world = mul(gaze, rotZ(0.16), rotX(0.2 + 0.18 * shut));
    // The middle never leans: its rim is a true circle, and the ball inside turns on a tilted axis.
    const rim = rotZ(t * 0.25 + s);
    const ball = mul(gaze, rotZ(0.35), rotX(0.42), rotY(t * 0.9 + s));
    const plate = mul(world, rotZ(0.1), rotX(-(1.06 + 0.08 * Math.sin(t * 0.8)) * (1 - shut)));
    const sway = mul(world, rotY(0.26 * Math.sin(t + 0.5)), rotX(0.18 * Math.sin(t * 0.75)), rotZ(t * 0.2));
    // Orbits hold nearly still, so what the eye follows is the data running round them, not the paths sliding.
    const orbit = mul(gaze, rotX(0.05 * Math.sin(t * 0.6)), rotZ(t * 0.06 + s * 0.12));
    const dust = mul(world, rotY(t * 0.4));

    // Gold is his own colour. Only an answer may dye him.
    const dyed = this.#state === "yes" || this.#state === "no" || this.#state === "answered";
    gl.uniformMatrix3fv(u.u_turn, false, [orbit, orbit, rim, orbit, plate, sway, dust, ball].flat());
    gl.uniform1fv(u.u_open, [layer(0, 0.5), layer(0.1, 0.8), heart, 0, layer(0.22, 0.9), layer(0.38, 1), layer(0.3, 1), heart]);
    gl.uniform4f(u.u_tint, ...m.tint, dyed ? m.tintMix : 0);
    gl.uniform3f(u.u_rings, ...m.rings);
    gl.uniform2f(u.u_view, side, side);
    gl.uniform1f(u.u_radius, (this.#diameter / 2) * scale * (0.92 + 0.46 * small));
    gl.uniform1f(u.u_scale, scale);
    gl.uniform1f(u.u_time, t * 1.6);
    gl.uniform1f(u.u_level, m.level);
    gl.uniform1f(u.u_bright, Math.max(0.85, m.bright) * 1.15);
    gl.uniform1f(u.u_built, m.built);
    gl.uniform1f(u.u_flow, m.flow);
    gl.uniform1f(u.u_small, small);
  }
}
