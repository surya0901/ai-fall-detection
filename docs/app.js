import * as THREE from "./three.module.min.js";
import { Figure, HIP_HEIGHT, I, PACE, Rag, landings, perform, pose, toward, walk } from "./figure.js";
import { FallRules } from "./rules.js";

const $ = (id) => document.getElementById(id);
const calm = matchMedia("(prefers-reduced-motion: reduce)").matches;
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
const smooth = (t) => t * t * (3 - 2 * t);

/* ── What it says ── */

let rules = new FallRules();
let calledAt = null;
let clock = 0;
let flatSince = null;
function say(seen, now) {
  // Everybody is flat for a moment on the way down. It only counts as lying after half a second.
  flatSince = seen?.status === "Person Lying Down" ? (flatSince ?? now) : null;
  if (seen?.call) calledAt = now;
  if (!seen || seen.remaining === null) calledAt = null;
  const mood = seen?.fallen ? "down" : flatSince !== null && now - flatSince > 0.5 ? "rest" : "fine";
  let [word, more] = ["Fine", "on their feet"];
  if (!seen) [word, more] = ["Nobody", "in the picture"];
  else if (seen.fallen && calledAt !== null) [word, more] = ["Calling", you ? "The real one would phone somebody now. This page does not." : "They did not get up in five seconds."];
  else if (seen.fallen) [word, more] = ["Fell", "The phone rings when this gets to zero."];
  else if (mood === "rest") [word, more] = ["Lying down", "That was slow, so it is not a fall."];
  else if (act === "sit" && !you) more = "sitting down";
  else if (seen.angle < 60) more = act === "fall" && !you ? "" : "bending over";
  const count = seen?.fallen && calledAt === null ? String(seen.remaining) : "";
  for (const [id, text] of [["word", word], ["more", more], ["count", count], ["angle", seen ? `${Math.round(seen.angle)}°` : "–"], ["drop", seen ? `${Math.max(0, Math.round(seen.drop))} px` : "–"]]) if ($(id).textContent !== text) $(id).textContent = text;
  $("count").classList.toggle("ringing", calledAt !== null);
  if (document.body.dataset.mood !== mood) document.body.dataset.mood = mood;
}

/* ── The room ── */

let renderer = null;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $("room"), antialias: true, alpha: true });
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
} catch {
  // No WebGL. The points are still drawn, and so is the camera.
}
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(24, 1, 0.1, 60);
scene.add(new THREE.HemisphereLight("#fff6e0", "#c98b3a", 1.7));
const sun = new THREE.DirectionalLight("#ffffff", 2.4);
sun.position.set(-2.2, 5.4, 3.6);
sun.castShadow = true;
sun.shadow.mapSize.set(2048, 2048);
sun.shadow.radius = 4;
sun.shadow.normalBias = 0.01;
Object.assign(sun.shadow.camera, { left: -3.4, right: 3.4, top: 3, bottom: -3, near: 1, far: 14 });
scene.add(sun);
const floor = new THREE.Mesh(new THREE.PlaneGeometry(40, 40).rotateX(-Math.PI / 2), new THREE.ShadowMaterial({ color: "#3a1500", opacity: 0.3 }));
floor.receiveShadow = true;
scene.add(floor);
const figure = new Figure();
scene.add(figure);

const board = new THREE.Group();
{
  const deck = new THREE.Shape();
  // From the side: flat in the middle, up at both ends.
  const line = [[-0.36, 0.055], [-0.27, 0], [0.27, 0], [0.36, 0.055]];
  const curve = new THREE.CatmullRomCurve3(line.map(([x, y]) => new THREE.Vector3(x, y, 0)), false, "catmullrom", 0.35).getPoints(30);
  curve.forEach((v, i) => (i ? deck.lineTo(v.x, v.y) : deck.moveTo(v.x, v.y)));
  [...curve].reverse().forEach((v) => deck.lineTo(v.x, v.y + 0.018));
  const blue = new THREE.MeshStandardMaterial({ color: "#2152e0", roughness: 0.45 });
  const top = new THREE.Mesh(new THREE.ExtrudeGeometry(deck, { depth: 0.19, bevelSize: 0.004, bevelThickness: 0.004, bevelSegments: 2 }).translate(0, 0.075, -0.095), blue);
  const white = new THREE.MeshStandardMaterial({ color: "#fff8ea", roughness: 0.5 });
  board.add(top);
  board.wheels = [-0.2, 0.2].flatMap((x) => [-0.075, 0.075].map((z) => {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.034, 0.034, 0.036, 20).rotateX(Math.PI / 2), white);
    w.position.set(x, 0.034, z);
    board.add(w);
    return w;
  }));
  board.traverse((o) => (o.castShadow = o.receiveShadow = true));
  scene.add(board);
}
const stool = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.21, 0.44, 40), new THREE.MeshStandardMaterial({ color: "#2152e0", roughness: 0.5 }));
stool.castShadow = stool.receiveShadow = true;
stool.position.y = 0.22;
stool.visible = false;
scene.add(stool);

/* ── What it does ── */

const START = -2.6;
const SPOT = landings(START, 1).reduce((a, b) => (Math.abs(b + 0.3) < Math.abs(a + 0.3) ? b : a));
const ACTS = {
  sit: [[0, "stand"], [0.7, "bend"], [1.3, "stool"], [3.6, "stool"], [4.3, "bend"], [5, "stand"]],
  lie: [[0, "stand"], [0.9, "squat"], [1.8, "floor"], [3.4, "flat"], [6.4, "flat"], [7.6, "floor"], [8.8, "squat"], [9.8, "stand"]],
};
let act = "walk";
let since = 0;
let x = START;
let from = null;
let rag = null;
let slide = 0;
let rested = 0;
let wish = null;
const go = (name) => ([act, since] = [name, 0]);
function enter() {
  go("walk");
  x = START;
  slide = 0;
  board.position.set(SPOT, 0, 0);
  board.visible = !wish;
  stool.visible = wish === "sit";
  stool.position.x = -0.34;
}
enter();

/** Moves everything on by dt seconds. Gives back where the joints are now. */
function live(dt) {
  since += dt;
  board.position.x += slide * dt;
  slide *= 1 - 0.25 * dt;
  for (const w of board.wheels) w.rotation.z -= (slide * dt) / 0.034;
  if (act === "walk") {
    x += PACE * dt;
    const p = walk(x);
    if (wish && x > -0.06) {
      from = p;
      go(wish);
    } else if (!wish && slide === 0) {
      const foot = [I.ankleL, I.ankleR].find((i) => p[i].x > SPOT - 0.02 && p[i].y < 0.07);
      if (foot !== undefined) {
        // The foot goes with the board and the rest of him does not.
        const before = walk(x - PACE * 0.016);
        const speeds = p.map((v, i) => v.clone().sub(before[i]).divideScalar(0.016));
        for (const s of foot === I.ankleL ? ["L", "R"] : ["R", "L"]) {
          const first = s === (foot === I.ankleL ? "L" : "R");
          for (const [n, vx, vy] of [["hip", 0.7, -0.2], ["knee", 1.6, 0.2], ["ankle", 2.6, first ? 0.7 : 0.2], ["toe", 2.6, first ? 1 : 0.3]]) speeds[I[n + s]].set(first ? vx : vx * 0.8, vy, 0);
          speeds[I[`elbow${s}`]].set(0, 1, s === "L" ? 1 : -1);
          speeds[I[`wrist${s}`]].set(0.5, 1.8, s === "L" ? 1.5 : -1.5);
          speeds[I[`shoulder${s}`]].set(-0.7, 0, 0);
        }
        speeds[I.pelvis].set(0.5, -0.3, 0);
        speeds[I.neck].set(-0.7, -0.4, 0);
        speeds[I.head].set(-1, -0.4, 0);
        rag = new Rag(p.map((v, i) => (NAMED_FEET.has(i) ? v.clone().setY(v.y + 0.09) : v)), speeds);
        slide = 4.6;
        go("fall");
        return rag.p;
      }
    }
    if (x > 2.7) {
      if (wish) wish = null;
      enter();
    }
    return p;
  }
  if (act === "sit" || act === "lie") {
    const p = perform(ACTS[act], since, x + (act === "sit" ? -0.3 * smooth(clamp(since / 1.3)) * smooth(clamp((5 - since) / 0.9)) : 0));
    if (!p) {
      from = figure.at;
      go("off");
      return from;
    }
    return since < 0.3 ? toward(from, p, smooth(since / 0.3)) : p;
  }
  if (act === "fall") {
    rag.step(dt);
    rested = rag.rush < 0.35 && rag.held < 0 ? rested + dt : 0;
    // Up again a while after the call, or after a rest if there was no fall.
    if (rested > (rules.fallen ? 0 : 2) && (!rules.fallen || (calledAt !== null && clock - calledAt > 2.2))) {
      from = rag.p.map((v) => v.clone());
      x = from[I.pelvis].x;
      go("rise");
      rested = 0;
    }
    return rag.p;
  }
  if (act === "rise") {
    const keys = [["floor", 1.1], ["squat", 1], ["stand", 0.9]];
    let t = since;
    for (const [i, [key, length]] of keys.entries()) {
      if (t < length) {
        const target = i === 0 ? perform([[0, key], [1, key]], 0, x) : perform([[0, keys[i - 1][0]], [length, key]], t, x);
        return i === 0 ? toward(from, target, smooth(t / length)) : target;
      }
      t -= length;
    }
    from = figure.at;
    go("off");
    return from;
  }
  // Off: finds his step again and leaves.
  const base = Math.ceil(x / 0.66) * 0.66;
  const p = walk(base + PACE * since);
  const shift = x - base;
  for (const v of p) v.x += shift;
  if (since > 0.35 && !Number.isNaN(shift)) {
    x += PACE * since;
    // Keep the rhythm of the feet when handing over to the walk.
    offset = shift;
    act = "leave";
    since = 0;
    away = base + PACE * 0.35;
    return p;
  }
  return toward(from, p, smooth(clamp(since / 0.35)));
}
let offset = 0;
let away = 0;
const NAMED_FEET = new Set([I.ankleL, I.ankleR, I.toeL, I.toeR]);
const base = live;
function move(dt) {
  if (act !== "leave") return base(dt);
  since += dt;
  board.position.x += slide * dt;
  slide *= 1 - 0.25 * dt;
  const at = away + PACE * since;
  const p = walk(at);
  for (const v of p) v.x += offset;
  if (at + offset > 2.7) {
    if (stool.visible || wish) wish = null;
    enter();
  }
  return p;
}

for (const b of document.querySelectorAll("[data-act]"))
  b.onclick = () => {
    if (you) stopCamera();
    wish = b.dataset.act === "trip" ? null : b.dataset.act;
    rules = new FallRules();
    rag = null;
    enter();
    x = -1.35;
  };

/* ── Seeing ── */

const pen = $("points").getContext("2d");
const BONES = [["head", "neck"], ["shoulderL", "shoulderR"], ["shoulderL", "hipL"], ["shoulderR", "hipR"], ["hipL", "hipR"], ...["L", "R"].flatMap((s) => [[`shoulder${s}`, `elbow${s}`], [`elbow${s}`, `wrist${s}`], [`hip${s}`, `knee${s}`], [`knee${s}`, `ankle${s}`], [`ankle${s}`, `toe${s}`]])].map((pair) => pair.map((n) => I[n]));
function mark(points, bones, dots) {
  const ratio = Math.min(devicePixelRatio, 2);
  const c = $("points");
  const [w, h] = [Math.round(innerWidth * ratio), Math.round(innerHeight * ratio)];
  if (c.width !== w || c.height !== h) [c.width, c.height] = [w, h];
  pen.setTransform(ratio, 0, 0, ratio, 0, 0);
  pen.clearRect(0, 0, innerWidth, innerHeight);
  if (!points) return;
  const thick = clamp(Math.min(innerWidth, innerHeight) / 230, 2, 4);
  pen.strokeStyle = pen.fillStyle = "#fff";
  pen.lineWidth = thick;
  pen.lineCap = "round";
  pen.beginPath();
  for (const [a, b] of bones) {
    pen.moveTo(...points[a]);
    pen.lineTo(...points[b]);
  }
  pen.stroke();
  for (const i of dots) {
    pen.beginPath();
    pen.arc(...points[i], thick * 1.9, 0, 7);
    pen.fill();
  }
  // The box, as in the desktop version, only its corners.
  const xs = dots.map((i) => points[i][0]);
  const ys = dots.map((i) => points[i][1]);
  const pad = thick * 10;
  const [x0, y0, x1, y1] = [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
  const arm = thick * 6;
  pen.beginPath();
  for (const [cx, cy, sx, sy] of [[x0, y0, 1, 1], [x1, y0, -1, 1], [x0, y1, 1, -1], [x1, y1, -1, -1]]) {
    pen.moveTo(cx + sx * arm, cy);
    pen.lineTo(cx, cy);
    pen.lineTo(cx, cy + sy * arm);
  }
  pen.stroke();
}

const V = new THREE.Vector3();
const DOTS = [0, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14];
let owed = 0;
let seen = null;
const log = (window.falls = []);
/** The figure's own joints, as a camera 720 pixels high would see them. Twenty pictures a second is what the pose model manages on a laptop. */
const PICTURES = 20;
let zoomed = 1;
function see(points, dt) {
  const at = points.map((v) => {
    V.copy(v).project(camera);
    return [((V.x + 1) / 2) * innerWidth, ((1 - V.y) / 2) * innerHeight];
  });
  owed += dt;
  while (owed >= 1 / PICTURES - 1e-6) {
    owed -= 1 / PICTURES;
    const px = (i) => at[i].map((v) => Math.trunc((v / innerHeight) * 720 * zoomed));
    if (at[I.pelvis][0] < 0 || at[I.pelvis][0] > innerWidth) {
      seen = null;
      rules = new FallRules();
    } else {
      const body = { nose: px(I.head), shoulders: [px(I.shoulderL), px(I.shoulderR)], hips: [px(I.hipL), px(I.hipR)], ankles: [px(I.ankleL), px(I.ankleR)] };
      seen = rules.update(body, clock);
      if (log.length < 4000) log.push({ now: clock, ...body, status: seen.status, fallen: seen.fallen, remaining: seen.remaining, call: seen.call });
    }
    say(seen, clock);
  }
  mark(seen && at, BONES, DOTS);
}

/* ── You ── */

let you = null;
const LOOK = { nose: 0, shoulders: [11, 12], hips: [23, 24], ankles: [27, 28] };
const PAIRS = [[11, 12], [11, 13], [13, 15], [12, 14], [14, 16], [11, 23], [12, 24], [23, 24], [23, 25], [25, 27], [24, 26], [26, 28], [27, 31], [28, 32]];
async function startCamera() {
  $("you").textContent = "opening the camera";
  const video = $("camera");
  try {
    video.srcObject = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false });
    await video.play();
    $("you").textContent = "loading the model, 16 MB";
    await new Promise((ok, no) => {
      if (window.Pose) return ok();
      const s = document.createElement("script");
      s.src = "mediapipe/pose.js";
      s.onload = ok;
      s.onerror = no;
      document.head.append(s);
    });
    const model = new window.Pose({ locateFile: (f) => `mediapipe/${f}` });
    model.setOptions({ modelComplexity: 1, smoothLandmarks: true, minDetectionConfidence: 0.5, minTrackingConfidence: 0.5 });
    rules = new FallRules();
    model.onResults(({ poseLandmarks: found }) => {
      if (!you) return;
      const [w, h] = [video.videoWidth, video.videoHeight];
      const now = performance.now() / 1000;
      if (!found) {
        say(null, now);
        mark(null);
        return;
      }
      const px = (i) => [Math.trunc((1 - found[i].x) * w), Math.trunc(found[i].y * h)];
      say(rules.update({ nose: px(LOOK.nose), shoulders: LOOK.shoulders.map(px), hips: LOOK.hips.map(px), ankles: LOOK.ankles.map(px) }, now), now);
      // Where the picture is on the page, which it covers.
      const scale = Math.max(innerWidth / w, innerHeight / h);
      const at = found.map((p) => [innerWidth / 2 + (0.5 - p.x) * w * scale, innerHeight / 2 + (p.y - 0.5) * h * scale]);
      mark(at, PAIRS, [0, 11, 12, 13, 14, 15, 16, 23, 24, 25, 26, 27, 28]);
    });
    await model.initialize();
    you = { model, busy: false };
    video.hidden = false;
    $("room").hidden = true;
    $("acts").hidden = true;
    $("you").textContent = "back to the figure";
    (async function next() {
      if (!you) return;
      await model.send({ image: video });
      requestAnimationFrame(next);
    })();
  } catch (error) {
    stopCamera();
    $("you").textContent = error?.name === "NotAllowedError" ? "the camera is blocked, try again" : "no camera here, try again";
  }
}
function stopCamera() {
  $("camera").srcObject?.getTracks().forEach((t) => t.stop());
  you?.model.close();
  you = null;
  $("camera").hidden = true;
  $("room").hidden = false;
  $("acts").hidden = false;
  $("you").textContent = "use my camera";
  rules = new FallRules();
  calledAt = null;
}
$("you").onclick = () => (you ? stopCamera() : startCamera());

/* ── Hands ── */

const ray = new THREE.Raycaster();
const wall = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
const reach = (e) => {
  ray.setFromCamera({ x: (e.clientX / innerWidth) * 2 - 1, y: 1 - (e.clientY / innerHeight) * 2 }, camera);
  return ray.ray.intersectPlane(wall, new THREE.Vector3());
};
$("room").addEventListener("pointerdown", (e) => {
  const p = reach(e);
  if (!p) return;
  let [best, far] = [-1, 0.42];
  figure.at.forEach((v, i) => {
    const d = Math.hypot(v.x - p.x, v.y - p.y);
    if (d < far) [best, far] = [i, d];
  });
  if (best < 0) return;
  $("room").setPointerCapture(e.pointerId);
  rag = new Rag(figure.at, figure.at.map(() => new THREE.Vector3()));
  rag.held = best;
  rag.hand.copy(p);
  go("fall");
});
$("room").addEventListener("pointermove", (e) => {
  if (!rag || rag.held < 0) return;
  const p = reach(e);
  if (p) rag.hand.set(clamp(p.x, -2, 2), clamp(p.y, 0.05, 2.6), 0);
});
const drop = () => rag && (rag.held = -1);
$("room").addEventListener("pointerup", drop);
$("room").addEventListener("pointercancel", drop);

/* ── Every frame ── */

function size() {
  if (renderer) {
    renderer.setPixelRatio(Math.min(devicePixelRatio, 2));
    renderer.setSize(innerWidth, innerHeight, false);
  }
  const aspect = innerWidth / innerHeight;
  camera.aspect = aspect;
  // Wide enough for him to lie down in, tall enough for him to stand up in.
  const high = Math.max(2.95, 2.62 / aspect);
  // A narrow window stands further back. The camera it imitates does not.
  zoomed = high / 2.95;
  const away = high / 2 / Math.tan((camera.fov * Math.PI) / 360);
  camera.position.set(0.55 * (away / 7), 1.35 + away * 0.13, away);
  camera.lookAt(0, high * 0.31, 0);
  camera.updateProjectionMatrix();
  camera.updateMatrixWorld();
}
addEventListener("resize", size);
size();

let before = performance.now();
let late = 0;
function frame(time) {
  const dt = clamp((time - before) / 1000, 0, 0.05);
  before = time;
  if (!you) {
    clock += dt;
    late += dt;
    let points = figure.at;
    // The same small steps on every screen, so that a fall is always the same fall.
    while (late >= 1 / 120) {
      late -= 1 / 120;
      points = move(1 / 120);
    }
    figure.place(points);
    renderer?.render(scene, camera);
    see(points, dt);
  }
  requestAnimationFrame(frame);
}
if (calm) {
  figure.place(pose({ x: 0, y: HIP_HEIGHT }));
  renderer?.render(scene, camera);
  camera.updateMatrixWorld();
  see(figure.at, 1 / PICTURES);
  for (const b of document.querySelectorAll("[data-act]")) b.addEventListener("click", () => requestAnimationFrame((t) => ((before = t), frame(t))), { once: true });
} else requestAnimationFrame(frame);
window.stage = { get act() { return act; } };
