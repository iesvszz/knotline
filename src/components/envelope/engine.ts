// eslint-disable-next-line @typescript-eslint/ban-ts-comment
// @ts-nocheck
/*
 * Envelope + silk-ribbon scroll engine.
 *
 * Ported from the authored "unwrap" renderer (ribbon geometry, withdrawal and
 * contact shadows kept as authored). Changes for Knotline:
 *  - the WebGL vellum sheet and its DOM snapshot pass are removed (second
 *    WebGL context, heaviest part of the original);
 *  - mesh density, shadow-map and contact-shadow resolution are trimmed;
 *  - silk maps are self-hosted, downscaled copies of the CC0 originals;
 *  - the scroll range ends once the issue has settled out of the envelope.
 *
 * Texture credits: Crepe Satin by colormass / Rico Cilliers, CC0
 * (https://polyhaven.com/a/crepe_satin). Three.js © Three.js Authors, MIT.
 */
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";

const SILK = {
  normal: "/envelope/silk-normal.jpg",
  rough: "/envelope/silk-rough.jpg",
  color: "/envelope/silk-color.jpg",
};

export const CARD_W = 400;
export const CARD_H = 566; // A4 ratio, matches the issue's pages.

// ---------------------------------------------------------------- timing
// Extra scroll distance only for the final ribbon withdrawal.
export const SCROLL_EXTENSION = 0.035;
const FINAL_START = 0.1637489716078054;
const FINAL_END = 0.245;
const FINAL_LENGTH = FINAL_END - FINAL_START;
const EXTENDED_LENGTH = FINAL_LENGTH + SCROLL_EXTENSION;

export function authoredClock(scrollClock) {
  if (scrollClock <= FINAL_START) return scrollClock;
  if (scrollClock >= FINAL_END + SCROLL_EXTENSION) return scrollClock - SCROLL_EXTENSION;
  const u = (scrollClock - FINAL_START) / EXTENDED_LENGTH;
  return FINAL_START + FINAL_LENGTH * u + SCROLL_EXTENSION * u * (1 - u) * (1 - 2 * u);
}

export function scrollClock(authored) {
  if (authored <= FINAL_START) return authored;
  if (authored >= FINAL_END) return authored + SCROLL_EXTENSION;
  let low = FINAL_START;
  let high = FINAL_END + SCROLL_EXTENSION;
  for (let i = 0; i < 32; i++) {
    const mid = (low + high) / 2;
    if (authoredClock(mid) < authored) low = mid;
    else high = mid;
  }
  return (low + high) / 2;
}

// Authored clock at which the issue has fully settled out of the envelope.
export const END_CLOCK = 0.74;

// ---------------------------------------------------------------- ribbon withdrawal
const clamp = (v) => Math.max(0, Math.min(1, v));
const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mix = (a, b, t) => a + (b - a) * t;

const wPrevT = new THREE.Vector3(),
  wNextT = new THREE.Vector3(),
  wPlus = new THREE.Vector3(),
  wMinus = new THREE.Vector3(),
  wDisp = new THREE.Vector3(),
  wQ = new THREE.Quaternion();

function withdrawalOffset(point, progress, target) {
  const x = point.x,
    y = point.y,
    z = point.z;
  target.set(0, 0, 0);
  if (progress <= 0.72) return target;
  const u = clamp((x + 1.38) / 4.8);
  if (u <= 0 || u >= 1) return target;
  const front = smooth(-0.1, 0.025, z);
  const course = 1 - smooth(0.18, 0.45, Math.abs(y + 0.2));
  const tension = smooth(0.72, 0.88, progress);
  const advancing = -1.38 + 4.8 * smooth(0.725, 0.875, progress);
  const reached = 0.35 + 0.65 * smooth(x - 0.85, x + 0.85, advancing);
  const bend = Math.pow(Math.sin(Math.PI * u), 2) * front * course * tension * reached;
  target.set(-0.055 * bend, -0.42 * bend, 0.46 * bend);
  return target;
}

function applyRibbonWithdrawal(point, tangent, side, progress) {
  if (progress <= 0.72) return;
  wPrevT.copy(tangent);
  wPlus.copy(point).addScaledVector(wPrevT, 0.0005);
  wMinus.copy(point).addScaledVector(wPrevT, -0.0005);
  withdrawalOffset(wPlus, progress, wPlus);
  withdrawalOffset(wMinus, progress, wMinus);
  wNextT.copy(wPrevT).addScaledVector(wPlus.sub(wMinus), 1000).normalize();
  withdrawalOffset(point, progress, wDisp);
  point.add(wDisp);
  wQ.setFromUnitVectors(wPrevT, wNextT);
  side.applyQuaternion(wQ).normalize();
  tangent.copy(wNextT);
}

// ---------------------------------------------------------------- ribbon geometry
const X = -1.7,
  Y = -0.2,
  WIDTH = 0.235;
// Lighter than authored (1280 / 20 / 3600 / 6000) with no visible loss at this size.
const SEGMENTS = 640,
  ACROSS = 14,
  GUIDE_SAMPLES = 1400,
  ARC_DIVISIONS = 1800;
const Z = [0, 0, 1],
  BACK = [0, 0, -1];

const rows = [];
function add(x, y, z, roll = 0, fold = 0, n = Z) {
  rows.push({ p: new THREE.Vector3(x, y, z), roll, fold, n: new THREE.Vector3(...n) });
}
function bow(x, y, z, roll = 0, fold = 0) {
  add(X + x, Y + y, z, roll, fold);
}
// Free end A, through the right loop.
bow(-0.43, -0.95, 0.065, -0.25);
bow(-0.37, -0.74, 0.065, -0.15);
bow(-0.24, -0.48, 0.18, 0.15, 0.12);
bow(-0.08, -0.15, 0.19, 0.5, 0.6);
bow(0.08, -0.08, 0.15, 0.55, 0.65);
bow(0.38, -0.09, 0.14, 0.24, 0.12);
bow(0.7, -0.02, 0.2, 0.4);
bow(0.84, 0.18, 0.3, 1.15);
bow(0.79, 0.37, 0.24, 2.45);
bow(0.56, 0.39, 0.18, 2.0);
bow(0.32, 0.24, 0.18, 1.1, 0.12);
bow(0.03, 0.01, 0.16, 0.5, 0.6);
bow(0.04, -0.015, 0.09, 0.15, 0.3);
bow(0.32, 0, 0.045);
// Right front course, around its edge onto the back.
add(2.8, Y, 0.043);
add(3.25, Y, 0.043);
add(3.39, Y, 0.043);
add(3.411, Y, 0.005, 0, 0, [0.7, 0, 0.7]);
add(3.416, Y, -0.045, 0, 0, [1, 0, 0]);
add(3.408, Y, -0.105, 0, 0, [0.6, 0, -0.8]);
add(3.28, Y, -0.13, 0, 0, BACK);
add(2.9, Y, -0.13, 0, 0, BACK);
// Back connection to the top vertical course.
add(1.8, 0.55, -0.13, 0, 0, BACK);
add(-0.7, 1.65, -0.13, 0, 0, BACK);
add(X, 1.94, -0.13, 0, 0, BACK);
add(X, 2.16, -0.13, 0, 0, BACK);
add(X, 2.208, -0.1, 0, 0, [0, 0.6, -0.8]);
add(X, 2.216, -0.045, 0, 0, [0, 1, 0]);
add(X, 2.211, 0.015, 0, 0, [0, 0.6, 0.8]);
add(X, 2.19, 0.036);
add(X, 1.93, 0.036);
// North and south courses: one length under the bow.
add(X, 1.2, 0.036);
add(X, Y, 0.036);
add(X, -1.4, 0.036);
add(X, -2.1, 0.036);
add(X, -2.19, 0.036);
add(X, -2.211, 0.015, 0, 0, [0, -0.6, 0.8]);
add(X, -2.216, -0.045, 0, 0, [0, -1, 0]);
add(X, -2.208, -0.1, 0, 0, [0, -0.6, -0.8]);
add(X, -2.16, -0.13, 0, 0, BACK);
add(X, -1.93, -0.13, 0, 0, BACK);
// Back connection around the left edge.
add(-2.65, -1.05, -0.13, 0, 0, BACK);
add(-3.14, Y, -0.13, 0, 0, BACK);
add(-3.32, Y, -0.13, 0, 0, BACK);
add(-3.408, Y, -0.105, 0, 0, [-0.6, 0, -0.8]);
add(-3.416, Y, -0.045, 0, 0, [-1, 0, 0]);
add(-3.411, Y, 0.005, 0, 0, [-0.7, 0, 0.7]);
add(-3.39, Y, 0.043);
add(-3.15, Y, 0.043);
add(X - 0.4, Y, 0.043);
add(X - 0.12, Y - 0.01, 0.08, 0.2, 0.2);
// Collar.
bow(-0.06, -0.12, 0.1, 0.05, 0.3);
bow(-0.04, -0.16, 0.18, 0.05, 0.25);
bow(0.015, -0.11, 0.3, 0.06, 0.25);
bow(0.025, 0.09, 0.3, 0.06, 0.22);
bow(-0.01, 0.145, 0.2, 0.05, 0.2);
bow(-0.045, 0.11, 0.085, 0.15, 0.35);
bow(-0.12, 0.0, 0.1, 0.35, 0.5);
// Left loop and free end B.
bow(-0.38, -0.09, 0.22, 0.35, 0.1);
bow(-0.68, -0.04, 0.27, 0.75);
bow(-0.86, 0.14, 0.25, 1.6);
bow(-0.79, 0.33, 0.18, 2.55);
bow(-0.58, 0.35, 0.14, 2.85);
bow(-0.31, 0.2, 0.12, 2.95, 0.1);
bow(-0.06, 0.02, 0.11, 2.55, 0.55);
bow(0.05, -0.15, 0.15, 1.0, 0.55);
bow(0.19, -0.37, 0.15, 0.2, 0.12);
bow(0.38, -0.69, 0.09, -0.25);
bow(0.46, -0.92, 0.095, -0.6);

function makeGuide(contract = 0, relax = 0, throatSettle = 0) {
  const poses = rows.map((r) => ({ ...r, p: r.p.clone(), n: r.n.clone() }));
  poses[4].p.z = mix(poses[4].p.z, 0.12, throatSettle);
  for (let i = 5; i <= 10; i++) {
    const w = [0.72, 1, 1, 1, 1, 0.75][i - 5],
      k = contract * w;
    poses[i].p.x = X + 0.12 + (poses[i].p.x - X - 0.12) * (1 - 0.34 * k);
    poses[i].p.y = Y + 0.025 + (poses[i].p.y - Y - 0.025) * (1 - 0.25 * k);
    poses[i].p.z = 0.11 + (poses[i].p.z - 0.11) * (1 - 0.2 * k);
    poses[i].fold *= 1 - 0.35 * contract;
  }
  for (let i = 51; i <= 57; i++) {
    const w = Math.sin(((i - 50) / 8) * Math.PI);
    poses[i].p.z += 0.075 * relax * w;
    poses[i].p.y += 0.045 * relax * w * (i < 54 ? -1 : 1);
    poses[i].fold *= 1 - 0.7 * relax;
  }
  for (let i = 58; i <= 64; i++) {
    const w = Math.sin(((i - 57) / 8) * Math.PI),
      k = relax * w;
    poses[i].p.x = X - 0.1 + (poses[i].p.x - X + 0.1) * (1 - 0.21 * k);
    poses[i].p.y = Y + 0.015 + (poses[i].p.y - Y - 0.015) * (1 - 0.3 * k);
    poses[i].p.z = 0.065 + (poses[i].p.z - 0.065) * (1 - 0.55 * k);
    poses[i].roll *= 1 - 0.25 * k;
    poses[i].fold *= 1 - 0.55 * k;
  }
  const curve = new THREE.CatmullRomCurve3(
    poses.map((r) => r.p),
    false,
    "centripetal",
  );
  curve.arcLengthDivisions = ARC_DIVISIONS;
  const length = curve.getLength(),
    points = [],
    sides = [],
    rolls = [],
    folds = [],
    tangents = [];
  const previousSide = new THREE.Vector3(),
    previousT = new THREE.Vector3(),
    q = new THREE.Quaternion(),
    transport = new THREE.Vector3();
  for (let i = 0; i <= GUIDE_SAMPLES; i++) {
    const u = i / GUIDE_SAMPLES,
      t = curve.getUtoTmapping(u),
      p = curve.getPoint(t),
      tan = curve.getTangent(t).normalize();
    const ri = t * (rows.length - 1),
      r = Math.min(rows.length - 2, Math.floor(ri)),
      f = ri - r;
    const n = poses[r].n
      .clone()
      .lerp(poses[r + 1].n, f)
      .normalize();
    const side = new THREE.Vector3().crossVectors(n, tan);
    if (i) {
      q.setFromUnitVectors(previousT, tan);
      transport.copy(previousSide).applyQuaternion(q);
    }
    if (side.lengthSq() < 0.015) side.copy(i ? transport : new THREE.Vector3(1, 0, 0));
    side.normalize();
    if (i && side.dot(transport) < 0) side.negate();
    previousSide.copy(side);
    previousT.copy(tan);
    points.push(p);
    sides.push(side);
    tangents.push(tan);
    rolls.push(mix(poses[r].roll, poses[r + 1].roll, f));
    folds.push(mix(poses[r].fold, poses[r + 1].fold, f));
  }
  const at = curve.getLengths();
  const idx = (row) => at[Math.round((curve.arcLengthDivisions * row) / (rows.length - 1))];
  return {
    length,
    points,
    sides,
    rolls,
    folds,
    tangents,
    releaseLength: idx(13),
    bightStartLength: idx(4),
    collarStartLength: idx(51),
    collarEndLength: idx(57),
    leftLoopStartLength: idx(57),
    leftLoopEndLength: idx(65),
  };
}

let CLOSED_GUIDE = null;
function closedGuide() {
  if (!CLOSED_GUIDE) CLOSED_GUIDE = makeGuide();
  return CLOSED_GUIDE;
}

class DrawnTailCurve extends THREE.Curve {
  constructor(points) {
    super();
    this.controls = points;
  }
  getPoint(t, target = new THREE.Vector3()) {
    const u = 1 - t,
      p = this.controls;
    return target
      .set(0, 0, 0)
      .addScaledVector(p[0], u * u * u * u)
      .addScaledVector(p[1], 4 * u * u * u * t)
      .addScaledVector(p[2], 6 * u * u * t * t)
      .addScaledVector(p[3], 4 * u * t * t * t)
      .addScaledVector(p[4], t * t * t * t);
  }
}

function createRibbonStrips(material) {
  const CLOSED = closedGuide(),
    REST_LENGTH = CLOSED.length;
  const group = new THREE.Group();
  const geometry = new THREE.BufferGeometry();
  const positions = new THREE.BufferAttribute(
    new Float32Array((SEGMENTS + 1) * (ACROSS + 1) * 3),
    3,
  );
  const uv = new THREE.BufferAttribute(new Float32Array((SEGMENTS + 1) * (ACROSS + 1) * 2), 2);
  positions.setUsage(THREE.DynamicDrawUsage);
  geometry.setAttribute("position", positions);
  geometry.setAttribute("uv", uv);
  const indices = [];
  for (let i = 0; i < SEGMENTS; i++)
    for (let j = 0; j < ACROSS; j++) {
      const a = i * (ACROSS + 1) + j,
        b = a + ACROSS + 1;
      indices.push(a, b, a + 1, a + 1, b, b + 1);
    }
  geometry.setIndex(indices);
  for (let i = 0; i <= SEGMENTS; i++)
    for (let j = 0; j <= ACROSS; j++)
      uv.setXY(i * (ACROSS + 1) + j, (i / SEGMENTS) * REST_LENGTH, (j / ACROSS) * WIDTH);
  const mesh = new THREE.Mesh(geometry, material);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  mesh.frustumCulled = false;
  group.add(mesh);
  const c = new THREE.Vector3(),
    tangent = new THREE.Vector3(),
    side = new THREE.Vector3(),
    normal = new THREE.Vector3(),
    v = new THREE.Vector3();
  const xs = new Float64Array(ACROSS + 1),
    zs = new Float64Array(ACROSS + 1);
  let previous = -1,
    previousMargin = -1,
    disposed = false;
  let GUIDE = CLOSED,
    lost = 0;
  const PULL_DIRECTION = new THREE.Vector3(-0.9, -0.435, 0).normalize();
  const RELEASE_AT = 0.72;
  let free = null,
    cut = 0;

  function guideState(distance, source = GUIDE) {
    const x = clamp(distance / source.length) * GUIDE_SAMPLES,
      i = Math.min(GUIDE_SAMPLES - 1, Math.floor(x)),
      f = x - i;
    return {
      p: source.points[i].clone().lerp(source.points[i + 1], f),
      t: source.tangents[i]
        .clone()
        .lerp(source.tangents[i + 1], f)
        .normalize(),
      s: source.sides[i]
        .clone()
        .lerp(source.sides[i + 1], f)
        .normalize(),
      roll: mix(source.rolls[i], source.rolls[i + 1], f),
      fold: mix(source.folds[i], source.folds[i + 1], f),
    };
  }

  function buildFreeTail(length, attachment, progress) {
    if (length < 1e-7) return null;
    const root = guideState(attachment);
    const throatIn = new THREE.Vector3(X - 0.03, Y - 0.1, 0.11);
    const throatOut = new THREE.Vector3(X - 0.15, Y - 0.23, 0.12);
    const inDirection = new THREE.Vector3(-0.93, -0.37, 0).normalize();
    const outDirection = new THREE.Vector3(-0.45, -0.89, 0).normalize();
    const span = root.p.distanceTo(throatIn);
    const towardThroat = throatIn.clone().sub(root.p).normalize();
    const reversal = smooth(-0.1, 0.8, root.t.dot(towardThroat));
    let handle = Math.max(Math.min(0.18, span * 0.28), 0.24 * reversal);
    if (progress > 0.535 && root.t.z < 0) handle = Math.min(handle, 0.04 / -root.t.z);
    const feedFirst = root.p.clone().addScaledVector(root.t, -handle);
    feedFirst.z = Math.max(0.07, feedFirst.z);
    const feedMid = root.p.clone().lerp(throatIn, 0.42);
    feedMid.z += (0.5 - 0.25 * smooth(0.535, 0.565, progress)) * reversal;
    const feed = new DrawnTailCurve([
      root.p.clone(),
      feedFirst,
      feedMid,
      throatIn.clone().addScaledVector(inDirection, -handle),
      throatIn.clone(),
    ]);
    feed.arcLengthDivisions = 300;
    const throatH1 = throatIn.clone().addScaledVector(inDirection, 0.05);
    throatH1.z = 0.1;
    const throatH2 = throatOut.clone().addScaledVector(outDirection, -0.045);
    throatH2.z = 0.1;
    const throat = new THREE.CubicBezierCurve3(
      throatIn.clone(),
      throatH1,
      throatH2,
      throatOut.clone(),
    );
    throat.arcLengthDivisions = 200;
    const connectorLength = span < 0.003 ? 0 : feed.getLength(),
      throatLength = throat.getLength();
    const drawnLength = Math.max(0.001, length - connectorLength - throatLength);
    const origin = GUIDE.points[0].clone();
    origin.z += 0.14 * smooth(0.02, 0.28, progress);
    const toRoot = root.p.clone().sub(origin),
      projection = toRoot.dot(PULL_DIRECTION);
    const perpendicularSq = Math.max(0, toRoot.lengthSq() - projection * projection);
    const feasibleReach = Math.max(
      0,
      projection + Math.sqrt(Math.max(0, length * length - perpendicularSq)),
    );
    const reach = feasibleReach * (0.82 + 0.12 * smooth(0.5, 0.66, progress));
    const head = origin.clone().addScaledVector(PULL_DIRECTION, reach);
    const r = Math.min(0.36, drawnLength * 0.2);
    const straightMid = throatOut.clone().lerp(head, 0.45);
    function curveAt(amplitude) {
      const h1 = throatOut.clone().addScaledVector(outDirection, r * amplitude);
      const h2 = head.clone().addScaledVector(PULL_DIRECTION, -r * amplitude);
      const mid = straightMid.clone();
      mid.z += Math.min(0.18, drawnLength * 0.12) * amplitude;
      const curve = new DrawnTailCurve([throatOut.clone(), h1, mid, h2, head.clone()]);
      curve.arcLengthDivisions = 120;
      return curve;
    }
    const drawnTargetLength = Math.max(drawnLength, curveAt(0.12).getLength());
    let lo = 0.12,
      hi = 1,
      drawn;
    while (curveAt(hi).getLength() < drawnTargetLength && hi < 8) hi *= 1.5;
    for (let j = 0; j < 16; j++) {
      const mid = (lo + hi) / 2;
      drawn = curveAt(mid);
      if (drawn.getLength() < drawnTargetLength) lo = mid;
      else hi = mid;
    }
    drawn = curveAt((lo + hi) / 2);
    drawn.arcLengthDivisions = 500;
    drawn.updateArcLengths();
    const actualDrawnLength = drawn.getLength(),
      actualLength = connectorLength + throatLength + actualDrawnLength;
    const points = [],
      sides = [],
      tangents = [],
      q = new THREE.Quaternion();
    let prevT = root.t.clone(),
      prevSide = root.s.clone().applyAxisAngle(root.t, root.roll);
    const N = 420;
    for (let j = 0; j <= N; j++) {
      const d = (j / N) * actualLength;
      let curve, u;
      if (d < connectorLength) {
        curve = feed;
        u = d / connectorLength;
      } else if (d < connectorLength + throatLength) {
        curve = throat;
        u = (d - connectorLength) / throatLength;
      } else {
        curve = drawn;
        u = (d - connectorLength - throatLength) / actualDrawnLength;
      }
      const point = curve.getPointAt(clamp(u)),
        t = curve.getTangentAt(clamp(u)).negate().normalize();
      const sd = prevSide.clone();
      if (j) {
        q.setFromUnitVectors(prevT, t);
        sd.applyQuaternion(q).normalize();
      }
      points.push(point);
      sides.push(sd);
      tangents.push(t);
      prevSide = sd;
      prevT = t;
    }
    let previousAngle = null;
    const faceSide = new THREE.Vector3(),
      cross = new THREE.Vector3(),
      up = new THREE.Vector3(0, 0, 1);
    for (let j = 0; j <= N; j++) {
      faceSide.crossVectors(up, tangents[j]);
      if (faceSide.lengthSq() < 1e-6) continue;
      faceSide.normalize();
      let angle = Math.atan2(
        tangents[j].dot(cross.crossVectors(sides[j], faceSide)),
        sides[j].dot(faceSide),
      );
      if (previousAngle !== null) {
        while (angle - previousAngle > Math.PI) angle -= Math.PI * 2;
        while (angle - previousAngle < -Math.PI) angle += Math.PI * 2;
      }
      previousAngle = angle;
      const d = (j / N) * actualLength;
      sides[j].applyAxisAngle(
        tangents[j],
        angle *
          smooth(
            0,
            Math.max(0.02, connectorLength * (0.85 - 0.25 * smooth(0.535, 0.565, progress))),
            d,
          ),
      );
    }
    const initialBlend = smooth(0, 0.08, progress),
      folds = [];
    for (let j = 0; j <= N; j++) {
      const d = (j / N) * actualLength;
      folds[j] = root.fold * (1 - smooth(0, Math.max(0.02, connectorLength * 0.8), d));
      if (initialBlend < 1) {
        const original = guideState(CLOSED.bightStartLength * (1 - j / N), CLOSED);
        points[j].lerp(original.p, 1 - initialBlend);
        tangents[j].lerp(original.t, 1 - initialBlend).normalize();
        const originalSide = original.s.applyAxisAngle(original.t, original.roll);
        sides[j].lerp(originalSide, 1 - initialBlend);
        sides[j].addScaledVector(tangents[j], -sides[j].dot(tangents[j])).normalize();
        folds[j] = mix(original.fold, folds[j], initialBlend);
      }
    }
    return { points, sides, tangents, folds, N, length, head: points[N].clone() };
  }

  function sample(sourceDistance) {
    if (sourceDistance < -lost) {
      const head = free ? free.head : GUIDE.points[0];
      c.copy(head).addScaledVector(PULL_DIRECTION, -lost - sourceDistance);
      tangent.copy(PULL_DIRECTION).negate();
      side.copy(free ? free.sides[free.N] : GUIDE.sides[0]);
      return { roll: 0, fold: 0 };
    }
    if (free && sourceDistance < cut) {
      const d = cut - sourceDistance,
        x = clamp(d / free.length) * free.N,
        i = Math.min(free.N - 1, Math.floor(x)),
        f = x - i;
      c.copy(free.points[i]).lerp(free.points[i + 1], f);
      tangent
        .copy(free.tangents[i])
        .lerp(free.tangents[i + 1], f)
        .normalize();
      side
        .copy(free.sides[i])
        .lerp(free.sides[i + 1], f)
        .normalize();
      return { roll: 0, fold: mix(free.folds[i], free.folds[i + 1], f) };
    }
    const value = guideState(sourceDistance);
    c.copy(value.p);
    tangent.copy(value.t);
    side.copy(value.s);
    return { roll: value.roll, fold: value.fold };
  }

  // Short initial tuck: keeps the drawn neck under the exposed left fold.
  function settleInitialNeck(progress) {
    if (progress >= 0.08) return;
    const stride = ACROSS + 1,
      step = REST_LENGTH / SEGMENTS;
    function surface(start, end) {
      const triangles = [],
        first = Math.max(0, Math.floor((lost + start) / step)),
        last = Math.min(SEGMENTS, Math.ceil((lost + end) / step));
      function triangle(a, b, cc) {
        const ax = positions.getX(a),
          ay = positions.getY(a),
          az = positions.getZ(a);
        const bx = positions.getX(b),
          by = positions.getY(b),
          bz = positions.getZ(b);
        const cx = positions.getX(cc),
          cy = positions.getY(cc),
          cz = positions.getZ(cc);
        const den = (by - cy) * (ax - cx) + (cx - bx) * (ay - cy);
        if (Math.abs(den) < 1e-10) return;
        triangles.push({
          ax,
          ay,
          az,
          bx,
          by,
          bz,
          cx,
          cy,
          cz,
          den,
          x0: Math.min(ax, bx, cx),
          x1: Math.max(ax, bx, cx),
          y0: Math.min(ay, by, cy),
          y1: Math.max(ay, by, cy),
        });
      }
      for (let row = first; row < last; row++)
        for (let j = 0; j < ACROSS; j++) {
          const a = row * stride + j,
            b = a + stride;
          triangle(a, b, a + 1);
          triangle(a + 1, b, b + 1);
        }
      const bins = new Map(),
        cell = 0.12;
      for (const t of triangles)
        for (let ix = Math.floor(t.x0 / cell); ix <= Math.floor(t.x1 / cell); ix++)
          for (let iy = Math.floor(t.y0 / cell); iy <= Math.floor(t.y1 / cell); iy++) {
            const key = ix + "," + iy;
            let bucket = bins.get(key);
            if (!bucket) {
              bucket = [];
              bins.set(key, bucket);
            }
            bucket.push(t);
          }
      return bins;
    }
    const left = surface(GUIDE.leftLoopStartLength, GUIDE.leftLoopEndLength),
      collar = surface(GUIDE.collarStartLength, GUIDE.collarEndLength);
    function depth(triangles, x, y) {
      let z = -Infinity;
      const bucket = triangles.get(Math.floor(x / 0.12) + "," + Math.floor(y / 0.12)) || [];
      for (const t of bucket) {
        if (x < t.x0 || x > t.x1 || y < t.y0 || y > t.y1) continue;
        const u = ((t.by - t.cy) * (x - t.cx) + (t.cx - t.bx) * (y - t.cy)) / t.den,
          vv = ((t.cy - t.ay) * (x - t.cx) + (t.ax - t.cx) * (y - t.cy)) / t.den;
        if (u >= -1e-7 && vv >= -1e-7 && u + vv <= 1.0000001)
          z = Math.max(z, u * t.az + vv * t.bz + (1 - u - vv) * t.cz);
      }
      return z;
    }
    const first = Math.floor(0.6 / step),
      last = Math.ceil((lost + GUIDE.bightStartLength + 0.15) / step),
      list = [];
    const flatFloor = 0.05,
      gap = 0.006;
    for (let row = first; row <= last; row++) {
      const pts = [];
      for (let j = 0; j <= ACROSS; j++)
        pts.push(new THREE.Vector3().fromBufferAttribute(positions, row * stride + j));
      const centre = pts[ACROSS / 2].clone(),
        edge = pts[ACROSS].clone().sub(pts[0]);
      const axis = new THREE.Vector3(-edge.y, edge.x, 0).normalize(),
        angle = Math.atan2(edge.z, Math.hypot(edge.x, edge.y));
      list.push({ row, points: pts, centre, axis, angle, flatten: 0, drop: 0 });
    }
    function inspect(row, flatten, apply = false) {
      let required = 0,
        lowest = Infinity;
      for (let j = 0; j <= ACROSS; j++) {
        const point = row.points[j]
          .clone()
          .sub(row.centre)
          .applyAxisAngle(row.axis, row.angle * flatten)
          .add(row.centre);
        lowest = Math.min(lowest, point.z);
        const front = depth(left, point.x, point.y);
        if (front > -Infinity && depth(collar, point.x, point.y) <= point.z + 0.002)
          required = Math.max(required, point.z - front + gap);
        if (apply) positions.setXYZ(row.row * stride + j, point.x, point.y, point.z);
      }
      return { required: Math.max(0, required), available: Math.max(0, lowest - flatFloor) };
    }
    for (const row of list) {
      const rest = inspect(row, 0);
      if (rest.required > rest.available) {
        let lo = 0,
          hi = 1;
        for (let k = 0; k < 10; k++) {
          const mid = (lo + hi) / 2,
            state = inspect(row, mid);
          if (state.required <= state.available) hi = mid;
          else lo = mid;
        }
        row.flatten = Math.min(1, hi + 0.015);
      }
    }
    const rotationStep = step / 0.1;
    for (let i = 1; i < list.length; i++)
      list[i].flatten = Math.max(list[i].flatten, list[i - 1].flatten - rotationStep);
    for (let i = list.length - 2; i >= 0; i--)
      list[i].flatten = Math.max(list[i].flatten, list[i + 1].flatten - rotationStep);
    const fade = 1 - smooth(0.06, 0.08, progress);
    for (const row of list) {
      const state = inspect(row, row.flatten * fade, true);
      row.drop = state.required;
      row.available = state.available;
    }
    const depthStep = step * 0.8;
    for (let i = 1; i < list.length; i++)
      list[i].drop = Math.max(list[i].drop, list[i - 1].drop - depthStep);
    for (let i = list.length - 2; i >= 0; i--)
      list[i].drop = Math.max(list[i].drop, list[i + 1].drop - depthStep);
    for (const row of list) {
      const drop = Math.min(row.drop, row.available) * fade;
      if (drop <= 0) continue;
      for (let j = 0; j <= ACROSS; j++) {
        const i = row.row * stride + j;
        positions.setZ(i, positions.getZ(i) - drop);
      }
    }
  }

  function update(value = 0, exitMargin = 16) {
    if (disposed) return;
    const p = clamp(value);
    if (p === previous && exitMargin === previousMargin) return;
    previous = p;
    previousMargin = exitMargin;
    const contraction = smooth(0.02, 0.46, p),
      relaxation = smooth(0.48, 0.7, p);
    GUIDE = p === 0 ? CLOSED : makeGuide(contraction, relaxation, smooth(0, 0.08, p));
    lost = REST_LENGTH - GUIDE.length;
    cut = mix(GUIDE.bightStartLength, GUIDE.releaseLength, smooth(0.34, 0.67, p));
    free = p === 0 ? null : buildFreeTail(Math.max(0, lost + cut), cut, p);
    const withdrawal = (REST_LENGTH + exitMargin) * smooth(RELEASE_AT, 1, p);
    for (let i = 0; i <= SEGMENTS; i++) {
      const u = i / SEGMENTS,
        d = u * REST_LENGTH - withdrawal,
        { roll, fold } = sample(d - lost);
      applyRibbonWithdrawal(c, tangent, side, p);
      side.applyAxisAngle(tangent, roll);
      normal.crossVectors(tangent, side).normalize();
      xs[0] = 0;
      zs[0] = 0;
      for (let j = 1; j <= ACROSS; j++) {
        const f = (j - 0.5) / ACROSS;
        const broad = 0.12 * Math.sin(f * Math.PI * 2 + d * 0.65) * (1 - fold);
        const angle = 0.86 * fold * Math.sin(f * Math.PI * 4 + 0.4) + broad + 0.07 * (f - 0.5);
        xs[j] = xs[j - 1] + (Math.cos(angle) * WIDTH) / ACROSS;
        zs[j] = zs[j - 1] + (Math.sin(angle) * WIDTH) / ACROSS;
      }
      for (let j = 0; j <= ACROSS; j++) {
        const f = j / ACROSS,
          edge = Math.pow(Math.abs(f * 2 - 1), 8);
        const micro = 0.00045 * edge * (Math.sin(d * 48 + f * 5) + 0.4 * Math.sin(d * 97));
        v.copy(c)
          .addScaledVector(side, xs[j] - xs[ACROSS / 2])
          .addScaledVector(normal, zs[j] - zs[ACROSS / 2] + micro);
        positions.setXYZ(i * (ACROSS + 1) + j, v.x, v.y, v.z);
      }
    }
    settleInitialNeck(p);
    positions.needsUpdate = true;
    geometry.computeVertexNormals();
    group.visible = p < 0.9999;
  }

  update(0);
  return {
    group,
    update,
    dispose() {
      if (disposed) return;
      disposed = true;
      geometry.dispose();
      group.clear();
    },
  };
}

// ---------------------------------------------------------------- contact shadows
function createRibbonContact(renderer, scene, rig, occluder) {
  // Contact shadows are heavily blurred, so 512² looks the same and blurs 4x faster.
  const resolution = 512;
  const contact = new THREE.WebGLRenderTarget(resolution, resolution);
  const cast = new THREE.WebGLRenderTarget(resolution, resolution);
  const intermediate = new THREE.WebGLRenderTarget(resolution, resolution, { depthBuffer: false });
  for (const target of [contact, cast, intermediate]) target.texture.generateMipmaps = false;
  const camera = new THREE.Camera();
  const projection = new THREE.ShaderMaterial({
    uniforms: { castPass: { value: 0 } },
    vertexShader: `
      uniform float castPass;varying float height;
      void main(){
        vec4 p=modelMatrix*vec4(position,1.);height=p.z;
        vec2 direction=mix(vec2(.12,-.16),vec2(.90,-1.20),castPass);
        vec2 xy=p.xy+direction*max(0.,p.z);
        gl_Position=vec4(xy/vec2(3.4,2.2),clamp(p.z/4.,-.999,.999),1.);
      }`,
    fragmentShader: `
      uniform float castPass;varying float height;
      void main(){
        if(height<.001)discard;
        float closeShadow=.43*exp(-height*11.);
        float raisedShadow=.36*exp(-height*.90)*smoothstep(.005,.055,height);
        gl_FragColor=vec4(.20,.15,.10,mix(closeShadow,raisedShadow,castPass));
      }`,
    side: THREE.DoubleSide,
  });
  const blurScene = new THREE.Scene();
  const blur = new THREE.ShaderMaterial({
    uniforms: {
      source: { value: contact.texture },
      direction: { value: new THREE.Vector2(1 / resolution, 0) },
    },
    vertexShader: `varying vec2 vUv;void main(){vUv=uv;gl_Position=vec4(position.xy,0.,1.);}`,
    fragmentShader: `uniform sampler2D source;uniform vec2 direction;varying vec2 vUv;void main(){vec4 c=texture2D(source,vUv)*.227027;c+=texture2D(source,vUv+direction*1.384615)*.316216;c+=texture2D(source,vUv-direction*1.384615)*.316216;c+=texture2D(source,vUv+direction*3.230769)*.070270;c+=texture2D(source,vUv-direction*3.230769)*.070270;gl_FragColor=c;}`,
    depthTest: false,
    depthWrite: false,
  });
  const quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), blur);
  blurScene.add(quad);
  const layers = [cast, contact].map((target, index) => {
    const material = new THREE.MeshBasicMaterial({
      map: target.texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    });
    const plane = new THREE.Mesh(new THREE.PlaneGeometry(6.8, 4.4), material);
    plane.position.z = 0.001 + index * 0.0002;
    plane.renderOrder = index;
    rig.add(plane);
    return plane;
  });
  // Softness is in source pixels; scale so the look matches the authored 1536 targets.
  const k = resolution / 1536;
  function project(target, castPass, softness) {
    projection.uniforms.castPass.value = castPass;
    scene.overrideMaterial = projection;
    renderer.setRenderTarget(target);
    renderer.render(scene, camera);
    scene.overrideMaterial = null;
    blur.uniforms.source.value = target.texture;
    blur.uniforms.direction.value.set(softness / resolution, 0);
    renderer.setRenderTarget(intermediate);
    renderer.render(blurScene, camera);
    blur.uniforms.source.value = intermediate.texture;
    blur.uniforms.direction.value.set(0, softness / resolution);
    renderer.setRenderTarget(target);
    renderer.render(blurScene, camera);
  }
  return {
    update() {
      const previousTarget = renderer.getRenderTarget();
      const previousMaterial = scene.overrideMaterial;
      for (const plane of layers) plane.visible = false;
      occluder.visible = false;
      try {
        project(contact, 0, 1.5 * k);
        project(cast, 1, 5.5 * k);
      } finally {
        scene.overrideMaterial = previousMaterial;
        for (const plane of layers) plane.visible = true;
        occluder.visible = true;
        renderer.setRenderTarget(previousTarget);
      }
    },
    dispose() {
      contact.dispose();
      cast.dispose();
      intermediate.dispose();
      projection.dispose();
      blur.dispose();
      quad.geometry.dispose();
      for (const plane of layers) {
        plane.geometry.dispose();
        plane.material.dispose();
        rig.remove(plane);
      }
    },
  };
}

// ---------------------------------------------------------------- ribbon overlay
function loadSilk(renderer, invalidate) {
  const loader = new THREE.TextureLoader();
  const configure = (texture) => {
    texture.wrapS = texture.wrapT = THREE.RepeatWrapping;
    texture.anisotropy = Math.min(8, renderer.capabilities.getMaxAnisotropy());
    texture.repeat.set(0.35, 0.35);
    return texture;
  };
  const normal = configure(loader.load(SILK.normal, invalidate));
  const rough = configure(loader.load(SILK.rough, invalidate));
  const color = configure(loader.load(SILK.color, invalidate));
  color.colorSpace = THREE.SRGBColorSpace;
  return {
    normal,
    rough,
    color,
    dispose() {
      normal.dispose();
      rough.dispose();
      color.dispose();
    },
  };
}

function createRibbonOverlay(stage, section) {
  const renderer = new THREE.WebGLRenderer({
    alpha: true,
    antialias: true,
    powerPreference: "high-performance",
  });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 1.5));
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;
  renderer.setClearColor(0, 0);
  const canvas = renderer.domElement;
  canvas.className = "li-ribbon-canvas";
  canvas.setAttribute("aria-hidden", "true");
  stage.append(canvas);
  const scene = new THREE.Scene(),
    rig = new THREE.Group();
  scene.add(rig);
  const camera = new THREE.OrthographicCamera(-8, 8, 4.5, -4.5, 0.1, 80);
  camera.position.set(0, 0, 24);
  const room = new RoomEnvironment();
  const pmrem = new THREE.PMREMGenerator(renderer);
  const environment = pmrem.fromScene(room, 0.04);
  scene.environment = environment.texture;
  scene.environmentIntensity = 0.38;
  scene.environmentRotation.set(0.1, 0.85, -0.52);
  room.dispose();
  pmrem.dispose();
  const key = new THREE.DirectionalLight(0xfff5e9, 1.36);
  key.position.set(-4.5, 6, 4.2);
  scene.add(key);
  key.castShadow = true;
  key.shadow.mapSize.set(1024, 1024);
  Object.assign(key.shadow.camera, { left: -4, right: 4, top: 3, bottom: -3, near: 0.1, far: 24 });
  key.shadow.camera.updateProjectionMatrix();
  key.shadow.bias = -0.00001;
  key.shadow.normalBias = 0.0015;
  key.shadow.radius = 2;
  const fill = new THREE.DirectionalLight(0xf4f6ff, 0.17);
  fill.position.set(4, -2, 6);
  scene.add(fill);
  let lastState,
    disposed = false;
  const silk = loadSilk(renderer, () => {
    if (lastState && !disposed) {
      lastProgress = -1;
      update(lastState, true);
    }
  });
  const material = new THREE.MeshPhysicalMaterial({
    color: 0x94533f,
    map: silk.color,
    normalMap: silk.normal,
    normalScale: new THREE.Vector2(0.32, 0.32),
    roughnessMap: silk.rough,
    roughness: 0.35,
    metalness: 0,
    sheen: 0.48,
    sheenColor: new THREE.Color(0xd99e7d),
    sheenRoughness: 0.46,
    anisotropy: 0.88,
    anisotropyRotation: Math.PI / 2,
    specularIntensity: 0.66,
    side: THREE.DoubleSide,
  });
  material.onBeforeCompile = (shader) => {
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <map_fragment>",
      `\n#ifdef USE_MAP\nvec4 sampledDiffuseColor=texture2D(map,vMapUv);\nfloat fibreLuminance=dot(sampledDiffuseColor.rgb,vec3(.2126,.7152,.0722));\ndiffuseColor.rgb*=clamp(.91+fibreLuminance*.18+(fibreLuminance-.36)*.60,.90,1.06);\n#endif\n`,
    );
    shader.fragmentShader = shader.fragmentShader.replace(
      "#include <roughnessmap_fragment>",
      `\nfloat roughnessFactor=roughness;\n#ifdef USE_ROUGHNESSMAP\nroughnessFactor=.34+.14*texture2D(roughnessMap,vRoughnessMapUv).g;\n#endif\n`,
    );
  };
  const ribbon = createRibbonStrips(material);
  rig.add(ribbon.group);
  const occluder = new THREE.Mesh(
    new THREE.PlaneGeometry(6.8, 4.4),
    new THREE.MeshBasicMaterial({ colorWrite: false }),
  );
  occluder.renderOrder = -1;
  rig.add(occluder);
  const contact = createRibbonContact(renderer, scene, rig, occluder);
  let width = 0,
    height = 0,
    lastProgress = -1,
    lastKey = "";

  function update(state, force = false) {
    if (disposed) return;
    lastState = state;
    const { width: w, height: h, scale, angle, y, progress } = state;
    const visible = progress < 1;
    canvas.style.visibility = visible ? "visible" : "hidden";
    if (!visible) return;
    // Skip GPU work entirely when nothing that affects the frame has changed.
    const frameKey = `${w}|${h}|${scale}|${angle}|${y}|${progress}`;
    if (!force && frameKey === lastKey) return;
    lastKey = frameKey;
    if (w !== width || h !== height) {
      width = w;
      height = h;
      renderer.setSize(w, h, false);
      camera.left = -w / 200;
      camera.right = w / 200;
      camera.top = h / 200;
      camera.bottom = -h / 200;
      camera.updateProjectionMatrix();
    }
    ribbon.update(progress, Math.max(16, w / (100 * scale) + 4));
    if (progress !== lastProgress) {
      rig.position.set(0, 0, 0);
      rig.rotation.set(0, 0, 0);
      rig.scale.setScalar(1);
      contact.update();
      lastProgress = progress;
    }
    rig.position.set(0, (-height * 0.06 - y) / 100, 0);
    rig.rotation.z = (-angle * Math.PI) / 180;
    rig.scale.setScalar(scale);
    renderer.render(scene, camera);
    section.dataset.ribbon = "ready";
  }
  function dispose() {
    if (disposed) return;
    disposed = true;
    ribbon.dispose();
    silk.dispose();
    material.dispose();
    contact.dispose();
    occluder.geometry.dispose();
    occluder.material.dispose();
    environment.dispose();
    key.shadow.dispose();
    renderer.dispose();
    canvas.remove();
  }
  function onLoss(event) {
    event.preventDefault();
    dispose();
    section.dataset.ribbon = "unavailable";
  }
  canvas.addEventListener("webglcontextlost", onLoss);
  return {
    update,
    dispose() {
      canvas.removeEventListener("webglcontextlost", onLoss);
      dispose();
    },
  };
}

// ---------------------------------------------------------------- scroll motion
export type EnvelopeScroller = {
  /** Smoothly scroll to an authored clock value over `duration` seconds. */
  scrollTo: (
    top: number,
    opts: { duration?: number; immediate?: boolean; easing?: (t: number) => number },
  ) => void;
};

const easeInOutSine = (t) => -(Math.cos(Math.PI * t) - 1) / 2;

/**
 * One scroll position drives every layer. Returns controls plus a disposer.
 * `onComplete(done)` fires when the issue finishes settling (or un-settles).
 */
export function mountEnvelope(section, { scroller, onComplete, startComplete = false }) {
  const stage = section.querySelector(".li-stage");
  const layers = [...section.querySelectorAll(".li-envelope")];
  const flapLayer = section.querySelector(".li-flap-layer");
  const flap = section.querySelector(".li-flap");
  const card = section.querySelector(".li-card");
  const shadow = section.querySelector(".li-table-shadow");
  const cue = section.querySelector(".li-scroll-cue");
  const cueText = section.querySelector(".li-cue-text");
  const heading = section.querySelector(".li-stage-title");
  const media = matchMedia("(prefers-reduced-motion: reduce)");
  let ribbon = null;
  try {
    ribbon = createRibbonOverlay(stage, section);
  } catch (error) {
    console.error("Ribbon could not start", error);
  }
  let frame = 0,
    width = 0,
    height = 0,
    start = 0,
    travel = 1,
    lastDone = null,
    lastFrameKey = "";
  const cl = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v));
  const ease = (a, b, p) => {
    const t = cl((p - a) / (b - a));
    return t * t * (3 - 2 * t);
  };
  const maxRaw = scrollClock(END_CLOCK);

  function render() {
    frame = 0;
    const overall = media.matches
      ? END_CLOCK
      : cl(authoredClock((window.scrollY - start) / travel), 0, END_CLOCK);
    // Scroll events keep firing at the clamped ends; skip identical frames (no style writes).
    const frameKey = `${overall}|${width}|${height}`;
    if (frameKey === lastFrameKey) return;
    lastFrameKey = frameKey;
    const ribbonProgress = ease(0.012, 0.245, overall);
    const p = cl((overall - 0.19) / 0.81);
    const open = ease(0.08, 0.28, p);
    const extract = ease(0.28, 0.48, p);
    const settle = ease(0.48, 0.65, p);
    const s = Math.min(0.88, (width * (width < 700 ? 0.88 : 0.7)) / 680, height / 820);
    const finalScale = Math.min(0.95, (width - 48) / CARD_W, (height - 200) / CARD_H);
    const openOffset = Math.max(0, 38 - (height * 0.56 - 495 * s)) * open;
    const envY = openOffset + (390 * extract + 380 * settle) * s;
    const envAngle = mix(-5, -1.5, open);
    const envTransform = `translate(-50%,-50%) translateY(${envY}px) rotate(${envAngle}deg) scale(${s})`;
    const envOpacity = 1 - ease(0.48, 0.65, p);
    for (const el of layers) {
      el.style.transform = envTransform;
      el.style.opacity = String(envOpacity);
      el.style.visibility = envOpacity <= 0.001 ? "hidden" : "visible";
    }
    ribbon?.update({ width, height, scale: s, angle: envAngle, y: envY, progress: ribbonProgress });
    flap.style.transform = `rotateX(${-178 * open}deg)`;
    flapLayer.style.zIndex = open < 0.505 ? "6" : "1";

    const angle = mix(90 + envAngle, 0, settle);
    const angleRad = (angle * Math.PI) / 180;
    const boxH = Math.abs(Math.sin(angleRad)) * CARD_W + Math.abs(Math.cos(angleRad)) * CARD_H;
    const boxW = Math.abs(Math.cos(angleRad)) * CARD_W + Math.abs(Math.sin(angleRad)) * CARD_H;
    const cardScale = Math.min(
      mix(s, finalScale, settle),
      (height - 150) / boxH,
      (width - 30) / boxW,
    );
    const extractedY = openOffset - 145 * s * extract;
    const cardY = mix(extractedY, -height * 0.06, settle);
    const cardX = mix(-Math.sin((envAngle * Math.PI) / 180) * (-145 * s * extract), 0, settle);
    card.style.transform = `translate(-50%,-50%) translate(${cardX}px,${cardY}px) rotate(${angle}deg) scale(${cardScale})`;
    card.style.zIndex = extract > 0.85 ? "7" : "2";

    shadow.style.transform = `translate(-50%,-50%) translateY(${envY + 20 * s}px) rotate(${envAngle}deg) scale(${s})`;
    shadow.style.opacity = String(envOpacity * (1 - 0.35 * extract));
    cue.style.opacity = String(1 - ease(0.08, 0.23, p));
    heading.style.opacity = String(1 - ease(0.1, 0.3, p));
    const done = p >= 0.66;
    section.dataset.complete = String(done);
    section.dataset.stageProgress = overall.toFixed(4);
    if (cueText)
      cueText.textContent =
        overall < 0.245 ? "Scroll slowly to untie the ribbon" : "Keep scrolling to open";
    if (done !== lastDone) {
      lastDone = done;
      onComplete?.(done);
    }
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(render);
  }
  function measure() {
    width = stage.clientWidth;
    height = stage.clientHeight;
    start = section.getBoundingClientRect().top + window.scrollY;
    travel = Math.max(1, (section.offsetHeight - height) / maxRaw);
    schedule();
  }
  function goTo(clock, duration) {
    const top = start + travel * scrollClock(clock);
    if (media.matches) scroller.scrollTo(top, { immediate: true });
    else scroller.scrollTo(top, { duration, easing: easeInOutSine });
  }
  function currentClock() {
    return cl(authoredClock((window.scrollY - start) / travel), 0, END_CLOCK);
  }
  window.addEventListener("scroll", schedule, { passive: true });
  window.addEventListener("resize", measure, { passive: true });
  media.addEventListener("change", measure);
  const observer = new ResizeObserver(measure);
  observer.observe(section);
  observer.observe(stage);
  measure();
  if (startComplete) {
    scroller.scrollTo(start + travel * maxRaw, { immediate: true });
    render();
  }
  return {
    /** Play the remaining sequence automatically. */
    reveal() {
      const remaining = 1 - scrollClock(currentClock()) / maxRaw;
      goTo(END_CLOCK, Math.max(1.2, 7 * remaining));
    },
    replay() {
      goTo(0, 2.6);
    },
    dispose() {
      cancelAnimationFrame(frame);
      ribbon?.dispose();
      observer.disconnect();
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("resize", measure);
      media.removeEventListener("change", measure);
    },
  };
}
