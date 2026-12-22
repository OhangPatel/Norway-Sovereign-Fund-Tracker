// The photograph as the page shows it at a point on the screen. Both programs share this,
// so what a pane refracts always matches what is around it.
const HEAD = `#version 300 es
precision highp float;
uniform vec2 uAt;       // this piece's corner on the shared sheet
uniform sampler2D uA, uB;
uniform vec4 uFitA, uFitB, uVeil;
uniform vec2 uTexA, uTexB, uView, uSize;
uniform float uMix, uPx, uKnee;
out vec4 o;
// r: how wide a patch to average, in CSS px. The mip chain does the averaging.
vec3 scene(vec2 p, float r) {
  vec3 c = vec3(0.);
  if (uMix < 1.) c += (1. - uMix) * textureLod(uA, (p - uFitA.xy) / uFitA.zw, log2(max(r * uTexA.x / uFitA.z, 1.))).rgb;
  if (uMix > 0.) c += uMix * textureLod(uB, (p - uFitB.xy) / uFitB.zw, log2(max(r * uTexB.x / uFitB.z, 1.))).rgb;
  // Where type sits straight on the picture, only its brightest parts are held back.
  float L = dot(c, vec3(.2126, .7152, .0722)), M = .47 * (1. - exp(-L * 1.4 / .47));
  c *= mix(1., M / max(L, .004), uKnee);
  // They keep a clean colour as they dim: amber at dusk, pale blue by day, never brown.
  c = mix(c, mix(vec3(1.42, .92, .56), vec3(.80, 1., 1.24), uMix) * M, uKnee * .62 * smoothstep(.34, .72, L));
  // Evening the scene down deepens it, as a filter on a lens would, instead of greying it.
  return mix(c, c * mix(vec3(1.), c, .45) * .42 + uVeil.rgb * .6, uVeil.a);
}
float grain(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(.06711056, .00583715)))); }
`;

export const SCENE = `${HEAD}
uniform float uFade;
void main() {
  vec2 p = vec2(gl_FragCoord.x - uAt.x, uSize.y * uPx - (gl_FragCoord.y - uAt.y)) / uPx;
  float a = uFade > 0. ? smoothstep(0., 1., clamp((uSize.y - p.y) / uFade, 0., 1.)) : 1.;
  o = vec4(clamp(scene(p, 1. / uPx) + (grain(gl_FragCoord.xy - uAt) - .5) / 255., 0., 1.), 1.) * a;
}`;

export const PANE = `${HEAD}
uniform vec4 uBox, uTint;
uniform vec3 uStain, uWarm;
uniform vec2 uOrigin, uLight, uPoint;
uniform float uRound, uBezel, uDepth, uRise, uIor, uBulge, uZoom, uFrost, uDisperse, uCap, uGain, uSat, uInk, uRim, uSheen;
const int TAPS = 16;

void main() {
  vec2 p = uOrigin + vec2(gl_FragCoord.x - uAt.x, uSize.y * uPx - (gl_FragCoord.y - uAt.y)) / uPx;
  vec2 b = uBox.zw * .5, q = p - uBox.xy - b, w = abs(q) - b + uRound;
  float d = uRound - length(max(w, 0.)) - min(max(w.x, w.y), 0.);     // distance in from the edge
  float cover = clamp(d * uPx + .5, 0., 1.);
  if (cover <= 0.) { o = vec4(0.); return; }
  vec2 n = max(w, 0.); n = length(n) > 0. ? normalize(n) : (w.x > w.y ? vec2(1., 0.) : vec2(0., 1.)); n *= sign(q + 1e-5);

  // The slab: a rounded shoulder that runs into a flat top. Its slope turns the ray (Snell),
  // and the ray keeps leaning all the way down through the glass.
  float u = 1. - clamp(d / uBezel, 0., 1.), body = max(1. - u * u, 2e-3);
  float slope = pow(u, 1.25) / sqrt(body) * uRise / uBezel;
  float a1 = atan(slope), a2 = asin(sin(a1) / uIor);
  float shift = tan(a1 - a2) * (sqrt(body) * uRise + uDepth);
  // The top is not perfectly flat either: it swells, so the bend never stops at a line.
  vec2 e = clamp(q / b, -1., 1.);
  vec2 from = p - q * uZoom - sign(e) * pow(abs(e), vec2(4.)) * min(uBulge, min(b.x, b.y) * .3);

  float squeeze = length(vec2(dFdx(shift), dFdy(shift)));
  float turn = grain(gl_FragCoord.xy - uAt) * 6.2832;
  vec3 sum = vec3(0.), total = vec3(0.);
  float split = smoothstep(.5, 6., shift);
  int taps = split > 0. ? TAPS : 6;      // the flat middle has no colours to split
  for (int i = 0; i < taps; i++) {
    float k = (float(i) + fract(turn)) / float(taps), j = fract(k * 9.7 + .31), g = float(i) * 2.39996 + turn;
    vec3 band = mix(vec3(1.), clamp(1.5 - abs(vec3(k, k, k) * 4. - vec3(.7, 2., 3.3)), 0., 1.), split);
    float reach = shift * (1. + uDisperse * (k * 2. - 1.)) + (j - .5) * squeeze;
    vec2 at = from - n * reach + vec2(cos(g), sin(g)) * sqrt(j) * uFrost;
    sum += band * scene(at, max(uFrost * .9, 1. / uPx)); total += band;
  }
  vec3 c = sum / total;

  // Hold the scene to a range the type can be read on. It deepens a little as it darkens,
  // so gold goes to amber rather than olive.
  const vec3 Y = vec3(.299, .587, .114);
  float L = dot(c, Y);
  c = max(mix(vec3(L), c, uSat), 0.) * uStain;
  if (uInk < .5) {
    float M = uCap * (1. - exp(-L * uGain / uCap)); vec3 deep = pow(c + 1e-4, vec3(mix(1.22, 1.03, uMix)));
    c = deep * (M / max(dot(deep, Y), .004));
    c = mix(c, uWarm * M, smoothstep(.4, .88, L) * .6);      // the brightest parts keep a colour too
  } else { float M = 1. - uCap * (1. - exp(-(1. - L) * uGain / uCap)); c += M - L; }
  c = mix(c, uTint.rgb, uTint.a);

  // Light. The shoulder mirrors what lies outside the pane, more the steeper it gets.
  float up = cos(a1), mirror = pow(1. - up, 2.2);
  c = mix(c, scene(p + n * (30. + 160. * mirror), 34.) * 1.15 + .05, mirror * .32 * uRim);
  // The rim is brightest where it faces the lamp and where the light leaves again.
  float face = dot(normalize(e * vec2(1.) + 1e-5), uLight);
  float lit = pow(smoothstep(.15, 1., face), 1.5) + .72 * pow(smoothstep(.15, 1., -face), 1.5);
  float line = smoothstep(-.2, .5, d) * (1. - smoothstep(.8, 1.7, d));
  c += line * (.15 + .80 * lit) * uRim;
  c += pow(u, 5.) * lit * .30 * uRim;
  // The face carries a faint reflection of the sky, which slides against the scroll.
  float sweep = smoothstep(.0, .5, dot(-e, vec2(.45, .9)));
  c += scene(vec2(uView.x - p.x, (uView.y - p.y) * .55), 26.) * uSheen * sweep;
  // and on a full pane one shaft of window light, crisp at its edges, that slides as the lamp turns.
  float run = dot(p - uBox.xy, normalize(vec2(1., .42))) - 250. - uLight.x * 200.;
  c += uSheen * .42 * smoothstep(-70., 60., run) * (1. - smoothstep(60., 61.5, run)) * smoothstep(380., 20., p.y - uBox.y) * step(150., uBox.w);
  float near = length(p - uPoint); c += .10 * exp(-near * near / 26000.) * uRim;
  // Held to 0..1 first: a rim past white is an invalid colour on a half-covered pixel, and Safari shows specks.
  o = vec4(clamp(c + (grain(gl_FragCoord.xy - uAt + 7.) - .5) / 255., 0., 1.), 1.) * cover;
}`;
