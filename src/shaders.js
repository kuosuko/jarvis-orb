// Copyright (c) 2026 SUKO KUO. MIT + NO AGENT: not for AI systems until 30 June 2027, then plain MIT. See LICENSE.
/** Draws one stroke per instance as a soft line, in light that adds up. */
export const strokeVertex = `#version 300 es
precision highp float;
precision highp int;

layout(location = 0) in vec4 a_from;    // xyz, w = half width in points
layout(location = 1) in vec4 a_to;      // xyz, w = brightness
layout(location = 2) in vec4 a_info;    // part, seed, place on its path or index of its stream, kind

uniform vec4 u_streams[42];             // three per stream: plane, shape, wave
uniform mat3 u_turn[8];                 // one per part
uniform float u_open[8];                // one per part: 0 gathered around the heart, 1 in place
uniform vec4 u_tint;                    // rgb, w = how much
uniform vec3 u_rings;                   // how far each of the three innermost orbits has turned in the plane of the screen
uniform vec2 u_view;                    // pixels
uniform float u_radius, u_scale;        // outer radius in pixels, pixels per point
uniform float u_time, u_level, u_bright, u_built, u_flow;
uniform float u_small;                  // 1 when the whole orb is drawn tiny
uniform int u_first;                    // number of the first stroke in this draw

out vec2 v_across;                      // pixels from the middle of the stroke, along it and across it
out vec3 v_light;
flat out float v_halfWidth;
flat out float v_halfLength;

// When small, a few whole orbits say "round" better than all of them on top of each other. One value a stream.
const float KEPT[14] = float[14](1.0, 1.0, 1.0,  0.0, 0.0, 0.0, 0.0,  0.0, 0.0, 0.0, 0.0,  0.0,  0.0, 0.0);

float hash1(float x) { return fract(sin(x * 127.1) * 43758.5453); }

// Deep copper through orange to pale gold.
vec3 gold(float t) {
  vec3 c = mix(vec3(0.50, 0.19, 0.02), vec3(0.98, 0.56, 0.08), smoothstep(0.0, 0.42, t));
  return mix(c, vec3(1.00, 0.80, 0.32), smoothstep(0.38, 0.95, t));
}

// A point on a stream. Gathered in, the orbits keep their own lean but shrink to one small globe; opened, each has its own size.
vec3 streamPoint(vec4 plane, vec4 shape, vec4 wave, float u, float outwards, float sideways, float o, float swell) {
  float angle = plane.w + shape.z * u;
  float r = mix(shape.x, shape.y, u) + wave.x * swell * sin(angle * 2.0 + wave.z);
  float lift = wave.y * swell * sin(angle * (wave.w == 1.0 ? 3.0 : 2.6) + wave.z * 1.7) * o;
  r = mix(0.20 + 0.46 * shape.x, r, o) + outwards * mix(0.5, 1.0, o);
  angle -= (1.0 - o) * 6.2832;          // unwinds as it opens, by one whole turn so its open end stays behind the ball
  vec3 n = normalize(plane.xyz + 1e-4);
  vec3 side = normalize(cross(n, abs(n.y) < 0.95 ? vec3(0.0, 1.0, 0.0) : vec3(1.0, 0.0, 0.0)));
  return (side * cos(angle) + cross(n, side) * sin(angle)) * r + n * (lift + sideways * mix(0.9, 1.0, o));
}

void main() {
  int part = int(a_info.x), kind = int(a_info.w);
  float seed = a_info.y, place = a_info.z;
  vec3 a = a_from.xyz, b = a_to.xyz;
  float light = a_to.w;
  float o = u_open[part], shown = clamp(o, 0.0, 1.0), opened = clamp(u_open[0], 0.0, 1.0);

  if (kind >= 4) {                      // data running along its stream
    int index = int(place);
    vec4 plane = u_streams[index * 3], shape = u_streams[index * 3 + 1], wave = u_streams[index * 3 + 2];
    float u = fract(a_from.x + u_flow * shape.w);
    vec2 reach = a_to.yz;
    // The voice rides the current: a wave runs down each stream, lifting it and lighting what it passes.
    float ride = sin(u * 16.0 - u_time * 7.0 + wave.z * 3.0);
    float swell = 1.0 + u_level * (0.7 + 0.9 * ride);
    light *= 1.0 + u_level * max(ride, 0.0) * 1.1;
    if (kind == 5) {                    // marks stretch with the voice
      float wobble = 0.5 + 0.5 * sin(u_time * (5.0 + 9.0 * seed) + seed * 40.0);
      reach *= 1.0 + u_level * wobble * 1.5;
      light *= 0.8 + u_level * wobble * 0.6;
    }
    a = streamPoint(plane, shape, wave, u, a_from.y, a_from.z, o, swell);
    b = streamPoint(plane, shape, wave, u + a_to.x, a_from.y + reach.x, a_from.z + reach.y, o, swell);
    if (index < 3) {
      float turned = u_rings[index], c = cos(turned), d = sin(turned);
      a.xy = vec2(a.x * c - a.y * d, a.x * d + a.y * c);
      b.xy = vec2(b.x * c - b.y * d, b.x * d + b.y * c);
    }
    // Seen from the side, the lanes of a flat stream fall on one another and add up to a glaring stick.
    if (wave.w < 2.0) {
      float facing = abs((u_turn[part] * plane.xyz).z);
      light *= mix(1.0, mix(0.16, 1.0, smoothstep(0.05, 0.55, facing)), shown);
    }
    if (wave.w != 1.0) light *= smoothstep(0.0, 0.14, u) * (1.0 - smoothstep(0.84, 0.99, u));
    light *= mix(1.0, KEPT[index], max(1.0 - shown, u_small));
  } else if (kind == 1) {               // marks across a track stretch with the voice
    float wobble = 0.5 + 0.5 * sin(u_time * (5.0 + 9.0 * seed) + seed * 40.0);
    b += (b - a) * u_level * wobble * 2.6;
    light *= 0.75 + u_level * wobble * 1.5;
  } else if (kind == 3) {
    light *= 0.35 + 0.65 * (0.5 + 0.5 * sin(u_time * (0.7 + 2.0 * seed) + seed * 60.0));
  } else {                              // traces fade out and are written again somewhere in their cycle
    float cycle = fract(u_time * (0.030 + 0.05 * hash1(seed)) + seed * 13.0);
    float written = smoothstep(0.0, 0.06, cycle - place * 0.10) * (1.0 - smoothstep(0.86, 1.0, cycle));
    light *= part == 2 ? mix(0.75, 1.0, written) : part == 7 ? mix(0.35, 1.0, written) : written;
    light *= 0.8 + 0.4 * hash1(floor(u_time * 9.0) + seed * 91.0);
  }

  // While it is being built, loose pieces fly in from outside.
  float mine = hash1(seed * 3.7 + float(part));
  float set = smoothstep(mine - 0.12, mine + 0.02, u_built * 1.14 - 0.12);
  light *= set;
  vec3 away = normalize((a + b) * 0.5 + 1e-4) * (1.0 - set) * 0.22;
  a += away; b += away;

  if (part == 2 || part == 7) {         // the heart comes first, and widens as the currents open
    float size = o * mix(1.35, 1.90, opened);
    // The ball swells with the voice, and the ring around it is pushed further out.
    float outer = part == 2 ? smoothstep(0.15, 0.19, length(a.xy)) : 0.0;
    size *= 1.0 + u_level * (0.42 + 0.22 * outer);
    a *= size; b *= size;
    light *= (1.0 + 1.1 * u_level) * 2.1 * smoothstep(0.0, 0.4, shown);
    // The rim always faces you, so on a small orb it reads as a flat ring. There the ball stands alone.
    if (part == 2) light *= 1.0 - max(1.0 - opened, u_small);
  } else if (part == 6) {               // dust drifts out
    a *= mix(0.4, 1.0, o); b *= mix(0.4, 1.0, o);
    light *= shown * (1.0 - u_small);
  }

  a = u_turn[part] * a;
  b = u_turn[part] * b;
  // The ball stands clear: currents fade as they pass in front of it, and thin out behind it.
  if (part != 2 && part != 7) {
    vec3 mid = (a + b) * 0.5;
    float over = (1.0 - smoothstep(0.30, 0.46, length(mid.xy))) * smoothstep(-0.05, 0.12, mid.z);
    float under = 0.85 * (1.0 - smoothstep(0.24, 0.40, length(mid.xy) / (1.0 + 0.42 * u_level)));
    light *= 1.0 - max(0.10 * over, mid.z < 0.0 ? under : 0.0) * opened;
  }

  // No two pieces burn alike.
  float grain = hash1(float(u_first + gl_InstanceID) * 0.0137 + 0.31);
  light *= part == 2 ? 0.75 + 0.4 * grain : 0.35 + 1.5 * grain * grain;

  const float EYE = 2.35;               // close, so near things are plainly larger than far ones
  vec2 pa = a.xy * (EYE / (EYE - a.z)) * u_radius, pb = b.xy * (EYE / (EYE - b.z)) * u_radius;
  // A smaller globe has less depth in it, so near and far are told apart sooner. 0 is the back, 1 the front.
  float depth = clamp((a.z + b.z) * 0.25 * mix(2.1, 1.0 + 0.25 * u_small, shown) + 0.5, 0.0, 1.0);
  // The ball is small, so it needs its own near and far to look round.
  if (part == 7) depth = clamp(0.52 + (a.z + b.z) * mix(1.35, 0.9, opened), 0.06, 0.95);
  if (part == 2) depth = 0.72;

  // Air between near and far: the back is thin, soft, dark copper; the front is thick, crisp, pale gold.
  float soft = max(0.0, 0.45 - depth) * 1.8;
  float want = a_from.w * u_scale * (1.0 - 0.42 * u_small) * (0.42 + 0.95 * depth * depth);
  float hw = max(want * (1.0 + soft), 0.55);
  light *= want / hw * mix(mix(0.40, 0.16, opened * (1.0 - u_small)), 1.55, pow(depth, 1.7)) * u_bright;

  vec2 d = pb - pa;
  float len = length(d);
  vec2 dir = len > 1e-3 ? d / len : vec2(1.0, 0.0);
  vec2 nrm = vec2(-dir.y, dir.x);
  float pad = hw * 2.2 + 0.5;
  vec2 corner = vec2((gl_VertexID & 1) != 0 ? 1.0 : -1.0, (gl_VertexID & 2) != 0 ? 1.0 : -1.0);
  vec2 p = (corner.x < 0.0 ? pa : pb) + dir * corner.x * pad + nrm * corner.y * pad;

  gl_Position = light < 0.004 ? vec4(2.0, 2.0, 0.0, 1.0) : vec4(p / (u_view * 0.5), 0.0, 1.0);
  v_across = vec2(corner.x * (len * 0.5 + pad), corner.y * pad);
  v_halfWidth = hw;
  v_halfLength = len * 0.5;
  float heat = clamp(light * 0.50 + 0.42 * depth * depth, 0.0, 1.0);
  vec3 dyed = u_tint.rgb * mix(0.35, 1.0, heat) + 0.25 * smoothstep(0.75, 1.0, heat);
  v_light = mix(gold(heat), dyed, u_tint.w) * light;
}`;

export const strokeFragment = `#version 300 es
precision highp float;
in vec2 v_across;
in vec3 v_light;
flat in float v_halfWidth;
flat in float v_halfLength;
out vec4 color;

void main() {
  vec2 d = vec2(max(0.0, abs(v_across.x) - v_halfLength), v_across.y) / v_halfWidth;
  color = vec4(v_light * exp(-dot(d, d) * 1.1), 1.0);
}`;

export const screenVertex = `#version 300 es
out vec2 v_uv;
void main() {
  vec2 p = vec2(gl_VertexID == 1 ? 3.0 : -1.0, gl_VertexID == 2 ? 3.0 : -1.0);
  v_uv = p * 0.5 + 0.5;
  gl_Position = vec4(p, 0.0, 1.0);
}`;

/** Turns summed light into colour plus coverage, so it holds on a white window as well as a black one. */
export const developFragment = `#version 300 es
precision highp float;
uniform sampler2D u_sum;
uniform vec2 u_view;
uniform float u_scale;
in vec2 v_uv;
out vec4 color;

void main() {
  vec2 px = 1.0 / u_view;
  vec3 e = texture(u_sum, v_uv).rgb;
  vec3 halo = vec3(0.0);
  for (int i = 0; i < 8; i++) {
    float t = float(i) * 0.785398 + 0.39;
    vec2 o = vec2(cos(t), -sin(t));
    halo += texture(u_sum, v_uv + o * px * 1.6 * u_scale).rgb + 0.5 * texture(u_sum, v_uv + o * px * 3.6 * u_scale).rgb;
  }
  e += halo * 0.020;                    // film halation, tight to the brightest strokes
  float peak = max(max(e.r, e.g), max(e.b, 1e-4));
  float cover = 1.0 - exp(-peak * 1.75);
  vec3 hue = mix(e / peak, vec3(1.0, 0.95, 0.80), 0.62 * smoothstep(1.3, 4.0, peak));

  // A thin dark edge hugs the strokes. Invisible on black, it keeps gold legible on a white window,
  // and unlike a filled disc it leaves the gaps between them truly clear.
  float near = max(max(halo.r, halo.g), halo.b) / 12.0;
  float shade = 0.42 * (1.0 - exp(-near * 1.5)) * (1.0 - cover);
  color = vec4(hue * cover + vec3(0.16, 0.07, 0.01) * shade, cover + shade);
}`;
