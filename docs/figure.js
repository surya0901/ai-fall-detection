// The wooden figure: how it stands and walks, how it falls, and what it looks like.
import * as THREE from "./three.module.min.js";

export const NAMES = ["head", "neck", "pelvis", "shoulderL", "shoulderR", "elbowL", "elbowR", "wristL", "wristR", "hipL", "hipR", "kneeL", "kneeR", "ankleL", "ankleR", "toeL", "toeR"];
const I = Object.fromEntries(NAMES.map((n, i) => [n, i]));
const SPINE = 0.52;
const NECK = 0.2;
const ARM = [0.29, 0.26];
const LEG = [0.43, 0.42];
const FOOT = 0.17;
const SHOULDER = 0.185;
const HIP = 0.1;
export const HIP_HEIGHT = LEG[0] + LEG[1] + 0.07;

/** How thick it is at each joint, which is also how close the joint gets to the floor. */
const THICK = [0.105, 0.05, 0.1, 0.055, 0.055, 0.042, 0.042, 0.04, 0.04, 0.07, 0.07, 0.055, 0.055, 0.045, 0.045, 0.03, 0.03];

/* ── Poses ── */

/** Joints from angles, in degrees. x is forward, y is up, z is to its left; arms are measured from the body and legs from straight down. */
export function pose({ x = 0, y = HIP_HEIGHT, lean = 0, nod = 0, thigh = [0, 0], knee = [0, 0], arm = [0, 0], elbow = [12, 12], foot = [0, 0], out = 6 }) {
  const rad = Math.PI / 180;
  const p = NAMES.map(() => new THREE.Vector3());
  const up = (a) => [Math.sin(a * rad), Math.cos(a * rad)];
  const down = (a) => [Math.sin(a * rad), -Math.cos(a * rad)];
  const put = (name, from, [dx, dy], length, z = 0) => p[I[name]].set(from.x + dx * length, from.y + dy * length, from.z + z);
  p[I.pelvis].set(x, y, 0);
  put("neck", p[I.pelvis], up(lean), SPINE);
  put("head", p[I.neck], up(lean + nod), NECK);
  for (const [s, side] of [["L", 1], ["R", -1]]) {
    const k = side === 1 ? 0 : 1;
    p[I[`shoulder${s}`]].copy(p[I.neck]).add(new THREE.Vector3(-0.02 * Math.sin(lean * rad), -0.05, side * SHOULDER));
    put(`elbow${s}`, p[I[`shoulder${s}`]], down(arm[k] - lean), ARM[0], side * Math.sin(out * rad) * ARM[0]);
    put(`wrist${s}`, p[I[`elbow${s}`]], down(arm[k] - lean + elbow[k]), ARM[1]);
    p[I[`hip${s}`]].copy(p[I.pelvis]).add(new THREE.Vector3(0, -0.02, side * HIP));
    put(`knee${s}`, p[I[`hip${s}`]], down(thigh[k]), LEG[0]);
    put(`ankle${s}`, p[I[`knee${s}`]], down(thigh[k] - knee[k]), LEG[1]);
    put(`toe${s}`, p[I[`ankle${s}`]], down(thigh[k] - knee[k] + 82 + foot[k]), FOOT);
  }
  return p;
}
const mixPose = (a, b, t) => {
  const mix = (u, v) => (Array.isArray(u) ? u.map((q, i) => mix(q, v[i])) : u + (v - u) * t);
  return Object.fromEntries(Object.keys(a).map((k) => [k, mix(a[k], b[k])]));
};
const FULL = { x: 0, y: HIP_HEIGHT, lean: 0, nod: 0, thigh: [0, 0], knee: [0, 0], arm: [0, 0], elbow: [12, 12], foot: [0, 0], out: 6 };
export const KEYS = {
  stand: { ...FULL, thigh: [3, -3], knee: [2, 2], arm: [-3, 3] },
  bend: { ...FULL, y: 0.62, lean: 38, nod: -22, thigh: [62, 62], knee: [98, 98], arm: [100, 100], elbow: [30, 30], foot: [14, 14] },
  stool: { ...FULL, y: 0.56, lean: 3, thigh: [88, 88], knee: [88, 88], arm: [30, 30], elbow: [46, 46], foot: [0, 0] },
  squat: { ...FULL, y: 0.4, lean: 30, nod: -14, thigh: [104, 104], knee: [140, 140], arm: [96, 96], elbow: [30, 30], foot: [30, 30] },
  floor: { ...FULL, y: 0.13, lean: -24, nod: 12, thigh: [86, 130], knee: [0, 95], arm: [-46, -46], elbow: [4, 4], foot: [10, 12], out: 20 },
  flat: { ...FULL, y: 0.13, lean: -89, nod: 4, thigh: [87, 87], knee: [2, 4], arm: [-4, -4], elbow: [6, 6], foot: [-6, 6], out: 24 },
};

/** Steps through a list of [seconds, key pose]. Null once it is over. */
export function perform(list, t, x) {
  for (let i = 1; i < list.length; i++) {
    if (t < list[i][0]) {
      const k = Math.max(0, (t - list[i - 1][0]) / (list[i][0] - list[i - 1][0]));
      return pose({ ...mixPose(KEYS[list[i - 1][1]], KEYS[list[i][1]], k * k * (3 - 2 * k)), x });
    }
  }
  return null;
}

const STEP = 0.66;
export const PACE = 1.22; // metres a second
/** Walking, by how far it has come. A foot comes down every STEP metres. */
export function walk(x) {
  const legs = [0, 1].map((k) => {
    // 0 to 1 is one foot's whole turn: on the floor until 0.6, then through the air.
    const turn = (((x / STEP / 2 + k / 2) % 1) + 1) % 1;
    const down = turn < 0.6;
    const u = down ? turn / 0.6 : (turn - 0.6) / 0.4;
    const reach = STEP * 0.6;
    const ease = u * u * (3 - 2 * u);
    return { dx: down ? reach * (1 - 2 * u) : reach * (2 * ease - 1), lift: down ? 0 : Math.sin(u * Math.PI) * 0.085, tilt: down ? Math.max(0, u - 0.72) * 130 : (1 - u) * 34 - Math.sin(u * Math.PI) * 6 - u * 16 };
  });
  const y = HIP_HEIGHT - 0.035 + Math.cos((x / STEP) * Math.PI * 2) * -0.012;
  const p = pose({ ...FULL, x, y, lean: 4, nod: -3, arm: [-legs[0].dx * 74, -legs[1].dx * 74], elbow: [26 - legs[0].dx * 34, 26 - legs[1].dx * 34] });
  for (const [k, s] of [[0, "L"], [1, "R"]]) {
    const { dx, lift, tilt } = legs[k];
    const hip = p[I[`hip${s}`]];
    const ankle = p[I[`ankle${s}`]].set(x + dx, 0.05 + lift + Math.sin((tilt * Math.PI) / 180) * 0.07, hip.z);
    // Two bones of a known length from the hip to the ankle, bent forward at the knee.
    const [a, b] = LEG;
    const d = Math.min(hip.distanceTo(ankle), a + b - 0.002);
    const along = (a * a - b * b + d * d) / (2 * d);
    const off = Math.sqrt(Math.max(0, a * a - along * along));
    const dir = ankle.clone().sub(hip).normalize();
    p[I[`knee${s}`]].copy(hip).addScaledVector(dir, along).add(new THREE.Vector3(-dir.y, dir.x, 0).multiplyScalar(off));
    const slope = (-tilt * Math.PI) / 180;
    p[I[`toe${s}`]].set(ankle.x + Math.cos(slope) * FOOT, Math.max(0.025, ankle.y - 0.03 + Math.sin(slope) * FOOT), ankle.z);
  }
  return p;
}
/** Where the feet come down between two places. */
export const landings = (from, to) => {
  const spots = [];
  for (let n = Math.ceil(from / STEP); n * STEP < to; n++) spots.push(n * STEP + STEP * 0.6);
  return spots;
};

/* ── Falling ── */

const still = pose({ ...FULL });
const link = (a, b, stiff = 1) => ({ a: I[a], b: I[b], length: still[I[a]].distanceTo(still[I[b]]), stiff });
const LINKS = [
  link("head", "neck"), link("neck", "pelvis"),
  link("neck", "shoulderL"), link("neck", "shoulderR"), link("shoulderL", "shoulderR"), link("shoulderL", "pelvis"), link("shoulderR", "pelvis"),
  link("pelvis", "hipL"), link("pelvis", "hipR"), link("hipL", "hipR"), link("hipL", "neck"), link("hipR", "neck"),
  link("shoulderL", "hipL", 0.6), link("shoulderR", "hipR", 0.6), link("shoulderL", "hipR", 0.6), link("shoulderR", "hipL", 0.6),
  link("head", "shoulderL", 0.5), link("head", "shoulderR", 0.5),
  ...["L", "R"].flatMap((s) => [link(`shoulder${s}`, `elbow${s}`), link(`elbow${s}`, `wrist${s}`), link(`hip${s}`, `knee${s}`), link(`knee${s}`, `ankle${s}`), link(`ankle${s}`, `toe${s}`)]),
];
/** Joints do not fold flat: these pairs never get closer than this. */
const APART = [["head", "pelvis", 0.6], ["shoulderL", "wristL", 0.2], ["shoulderR", "wristR", 0.2], ["hipL", "ankleL", 0.34], ["hipR", "ankleR", 0.34], ["kneeL", "kneeR", 0.12], ["ankleL", "ankleR", 0.11], ["neck", "kneeL", 0.38], ["neck", "kneeR", 0.38], ["kneeL", "toeL", 0.4], ["kneeR", "toeR", 0.4], ["elbowL", "pelvis", 0.17], ["elbowR", "pelvis", 0.17], ["wristL", "pelvis", 0.17], ["wristR", "pelvis", 0.17]].map(([a, b, d]) => [I[a], I[b], d]);

const D = new THREE.Vector3();
export class Rag {
  constructor(points, speeds) {
    this.p = points.map((v) => v.clone());
    this.v = speeds.map((v) => v.clone());
    this.held = -1;
    this.hand = new THREE.Vector3();
  }
  /** How fast the quickest part of it moves. */
  get rush() {
    return Math.max(...this.v.map((v) => v.length()));
  }
  step(dt) {
    const n = 6;
    const h = dt / n;
    for (let s = 0; s < n; s++) {
      const old = this.p.map((v) => v.clone());
      this.p.forEach((p, i) => {
        this.v[i].y -= 9.8 * h;
        this.v[i].multiplyScalar(1 - 0.35 * h);
        p.addScaledVector(this.v[i], h);
      });
      if (this.held >= 0) this.p[this.held].lerp(this.hand, 0.35);
      for (let k = 0; k < 7; k++) this.hold();
      this.p.forEach((p, i) => {
        this.v[i].copy(p).sub(old[i]).divideScalar(h);
        // Wood on a floor: a small bounce, then it drags.
        if (p.y <= THICK[i] + 0.002) {
          const grip = Math.max(0, 1 - 9 * h);
          this.v[i].x *= grip;
          this.v[i].z *= grip;
          const hit = Math.min(0, (old[i].y - p.y) / -h);
          if (this.v[i].y < 0) this.v[i].y = hit < -1.2 ? -hit * 0.12 : 0;
        }
      });
    }
  }
  hold(rigid = 1) {
    const { p } = this;
    for (const { a, b, length, stiff } of LINKS) {
      D.copy(p[b]).sub(p[a]);
      const d = D.length() || 1e-6;
      D.multiplyScalar(((d - length) / d) * 0.5 * stiff * rigid);
      if (a !== this.held) p[a].add(D);
      if (b !== this.held) p[b].sub(D);
    }
    for (const [a, b, least] of APART) {
      D.copy(p[b]).sub(p[a]);
      const d = D.length() || 1e-6;
      if (d >= least) continue;
      D.multiplyScalar(((d - least) / d) * 0.5);
      p[a].add(D);
      p[b].sub(D);
    }
    p.forEach((v, i) => (v.y = Math.max(v.y, THICK[i])));
    // Keeps it on the stage.
    for (const v of p) v.z = Math.min(0.7, Math.max(-0.7, v.z));
  }
}

/** Eases from wherever it lies into a pose, with its bones kept the right length. */
export function toward(from, to, t) {
  const rag = new Rag(from.map((v, i) => v.clone().lerp(to[i], t)), from.map(() => new THREE.Vector3()));
  if (t < 1) for (let k = 0; k < 30; k++) rag.hold();
  return rag.p;
}

/* ── Wood ── */

function grain(base, dark, lines) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 256;
  const pen = c.getContext("2d");
  pen.fillStyle = base;
  pen.fillRect(0, 0, 128, 256);
  let seed = 9;
  const random = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  pen.strokeStyle = dark;
  for (let i = 0; i < lines; i++) {
    const x = random() * 128;
    pen.globalAlpha = 0.08 + random() * 0.2;
    pen.lineWidth = 0.5 + random() * 2.2;
    pen.beginPath();
    for (let y = 0; y <= 256; y += 16) pen.lineTo(x + Math.sin(y * 0.02 + i) * 5 + Math.sin(y * 0.005 + i * 3) * 8, y);
    pen.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  return t;
}

/** A turned piece of wood from a list of [height, radius]. */
const turned = (outline) => new THREE.LatheGeometry(new THREE.SplineCurve(outline.map(([y, r]) => new THREE.Vector2(Math.max(0.0005, r), y))).getPoints(26), 28);

export class Figure extends THREE.Group {
  constructor() {
    super();
    const wood = new THREE.MeshStandardMaterial({ map: grain("#eebd85", "#8a4c1e", 46), roughness: 0.5 });
    const ball = new THREE.MeshStandardMaterial({ color: "#b8713a", roughness: 0.42 });
    const make = (geometry, material = wood) => {
      const m = new THREE.Mesh(geometry, material);
      m.castShadow = m.receiveShadow = true;
      this.add(m);
      return m;
    };
    const limb = (length, a, b, belly) => turned([[0.03, 0.001], [0.034, a * 0.8], [0.07, a], [length * 0.4, belly], [length - 0.07, b], [length - 0.034, b * 0.8], [length - 0.03, 0.001]]);
    this.limbs = [];
    for (const s of ["L", "R"]) {
      this.limbs.push([make(limb(ARM[0], 0.04, 0.033, 0.045)), I[`shoulder${s}`], I[`elbow${s}`]]);
      this.limbs.push([make(limb(ARM[1], 0.034, 0.024, 0.037)), I[`elbow${s}`], I[`wrist${s}`]]);
      this.limbs.push([make(limb(LEG[0], 0.062, 0.043, 0.069)), I[`hip${s}`], I[`knee${s}`]]);
      this.limbs.push([make(limb(LEG[1], 0.044, 0.028, 0.054)), I[`knee${s}`], I[`ankle${s}`]]);
    }
    this.limbs.push([make(limb(NECK, 0.03, 0.03, 0.03)), I.neck, I.head]);
    this.balls = [["shoulderL", 0.046], ["shoulderR", 0.046], ["elbowL", 0.033], ["elbowR", 0.033], ["wristL", 0.025], ["wristR", 0.025], ["kneeL", 0.044], ["kneeR", 0.044], ["ankleL", 0.031], ["ankleR", 0.031]].map(([n, r]) => [make(new THREE.SphereGeometry(r, 20, 16), ball), I[n]]);
    this.waist = make(new THREE.SphereGeometry(0.078, 24, 18), ball);
    this.chest = make(turned([[-0.17, 0.001], [-0.168, 0.07], [-0.13, 0.098], [0.02, 0.142], [0.11, 0.142], [0.165, 0.1], [0.185, 0.04], [0.187, 0.001]]).scale(1, 1, 0.72).rotateY(Math.PI / 2));
    this.hips = make(turned([[-0.105, 0.001], [-0.1, 0.06], [-0.06, 0.112], [0.01, 0.122], [0.07, 0.092], [0.088, 0.05], [0.09, 0.001]]).scale(1, 1, 0.78).rotateY(Math.PI / 2));
    this.skull = make(turned([[-0.125, 0.001], [-0.12, 0.036], [-0.07, 0.072], [0.02, 0.095], [0.09, 0.078], [0.128, 0.035], [0.134, 0.001]]).scale(0.98, 1, 0.86));
    this.hands = ["L", "R"].map((s) => [make(turned([[0, 0.001], [0.006, 0.02], [0.05, 0.034], [0.1, 0.028], [0.135, 0.012], [0.14, 0.001]]).scale(1, 1, 0.5)), I[`elbow${s}`], I[`wrist${s}`]]);
    this.feet = ["L", "R"].map((s) => [make(turned([[-0.055, 0.001], [-0.05, 0.028], [0, 0.044], [0.09, 0.05], [0.165, 0.034], [0.19, 0.001]]).scale(0.92, 1, 0.62)), I[`ankle${s}`], I[`toe${s}`]]);
    this.at = still.map((v) => v.clone());
  }
  place(points) {
    const p = (this.at = points);
    const [x, y, z, m] = [new THREE.Vector3(), new THREE.Vector3(), new THREE.Vector3(), new THREE.Matrix4()];
    // Along `up`, turned so that its side follows `side`.
    const stand = (mesh, at, up, side) => {
      y.copy(up).normalize();
      x.crossVectors(y, z.copy(side)).normalize();
      z.crossVectors(x, y);
      mesh.quaternion.setFromRotationMatrix(m.makeBasis(x, y, z));
      mesh.position.copy(at);
    };
    const across = p[I.shoulderL].clone().sub(p[I.shoulderR]);
    const wide = p[I.hipL].clone().sub(p[I.hipR]);
    const spine = p[I.neck].clone().sub(p[I.pelvis]);
    for (const [mesh, a, b] of this.limbs) stand(mesh, p[a], D.copy(p[b]).sub(p[a]).clone(), across);
    for (const [mesh, a] of this.balls) mesh.position.copy(p[a]);
    stand(this.chest, p[I.pelvis].clone().addScaledVector(spine, 0.66), spine, across);
    stand(this.hips, p[I.pelvis].clone().addScaledVector(spine, 0.03), spine, wide);
    this.waist.position.copy(p[I.pelvis]).addScaledVector(spine, 0.27);
    const up = p[I.head].clone().sub(p[I.neck]);
    stand(this.skull, p[I.head].clone().addScaledVector(up, 0.12), up, across);
    for (const [mesh, a, b] of this.hands) stand(mesh, p[b], p[b].clone().sub(p[a]), across);
    for (const [mesh, a, b] of this.feet) stand(mesh, p[a], p[b].clone().sub(p[a]), wide);
  }
}
export { I };
