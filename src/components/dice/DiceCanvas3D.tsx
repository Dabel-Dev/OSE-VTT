import React, { useEffect, useRef } from 'react';
import type { DieRender } from '../../types/ose';

type Vec3 = [number, number, number];
type Mat3 = [Vec3, Vec3, Vec3];

interface FaceBasis {
  u: Vec3;
  v: Vec3;
  n: Vec3;
}

interface PolyDef {
  verts: Vec3[];
  faces: number[][];
  faceBases: FaceBasis[];
  faceLabels: string[];
  frontFaceIdx: number;   // index of the canonical resting face pointing most toward +Z
  restM: Mat3;
  scale: number;
  rounded: number;        // ONLY d6 is pillowy rounded (0.22); all other dice have crisp sharp facets (0.015-0.025)
  bevelWidth: number;
  borderWidth: number;
  squashScale: number;    // rigid polyhedra stay crisp without rubbery stretching
  d6Ticks?: boolean;
  labelScale: number;     // tuned to fit cleanly inside each polygon's true face geometry
}

interface Palette {
  faceLit: [number, number, number];
  faceMid: [number, number, number];
  faceShade: [number, number, number];
  border: string;
  bevel: string;
  shadow: string;
  streak: string;
  text: string;
  textHalo: string;
}

const PALETTES: Record<'neutral' | 'ally' | 'enemy', Palette> = {
  neutral: {
    faceLit: [242, 246, 253],
    faceMid: [222, 229, 243],
    faceShade: [196, 207, 228],
    border: '#828da2',
    bevel: 'rgba(255, 255, 255, 0.96)',
    shadow: 'rgba(140, 150, 168, 0.36)',
    streak: '#161618',
    text: '#111827',
    textHalo: 'rgba(255, 255, 255, 0.90)',
  },
  ally: {
    faceLit: [236, 253, 245],
    faceMid: [167, 243, 208],
    faceShade: [104, 224, 174],
    border: '#047857',
    bevel: 'rgba(255, 255, 255, 0.92)',
    shadow: 'rgba(4, 120, 87, 0.24)',
    streak: '#064e3b',
    text: '#022c22',
    textHalo: 'rgba(236, 253, 245, 0.90)',
  },
  enemy: {
    faceLit: [254, 242, 242],
    faceMid: [254, 202, 202],
    faceShade: [245, 160, 160],
    border: '#b91c1c',
    bevel: 'rgba(255, 255, 255, 0.90)',
    shadow: 'rgba(127, 29, 29, 0.24)',
    streak: '#450a0a',
    text: '#450a0a',
    textHalo: 'rgba(254, 242, 242, 0.90)',
  },
};

function add(a: Vec3, b: Vec3): Vec3 {
  return [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
}

function sub(a: Vec3, b: Vec3): Vec3 {
  return [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
}

function scaleV(v: Vec3, s: number): Vec3 {
  return [v[0] * s, v[1] * s, v[2] * s];
}

function norm(v: Vec3): Vec3 {
  const l = Math.hypot(v[0], v[1], v[2]);
  return l > 1e-8 ? [v[0] / l, v[1] / l, v[2] / l] : [0, 0, 1];
}

function cross(a: Vec3, b: Vec3): Vec3 {
  return [
    a[1] * b[2] - a[2] * b[1],
    a[2] * b[0] - a[0] * b[2],
    a[0] * b[1] - a[1] * b[0],
  ];
}

function dot(a: Vec3, b: Vec3): number {
  return a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
}

function matMul(A: Mat3, B: Mat3): Mat3 {
  return [
    [
      A[0][0] * B[0][0] + A[0][1] * B[1][0] + A[0][2] * B[2][0],
      A[0][0] * B[0][1] + A[0][1] * B[1][1] + A[0][2] * B[2][1],
      A[0][0] * B[0][2] + A[0][1] * B[1][2] + A[0][2] * B[2][2],
    ],
    [
      A[1][0] * B[0][0] + A[1][1] * B[1][0] + A[1][2] * B[2][0],
      A[1][0] * B[0][1] + A[1][1] * B[1][1] + A[1][2] * B[2][1],
      A[1][0] * B[0][2] + A[1][1] * B[1][2] + A[1][2] * B[2][2],
    ],
    [
      A[2][0] * B[0][0] + A[2][1] * B[1][0] + A[2][2] * B[2][0],
      A[2][0] * B[0][1] + A[2][1] * B[1][1] + A[2][2] * B[2][1],
      A[2][0] * B[0][2] + A[2][1] * B[1][2] + A[2][2] * B[2][2],
    ],
  ];
}

function matVec(M: Mat3, v: Vec3): Vec3 {
  return [
    M[0][0] * v[0] + M[0][1] * v[1] + M[0][2] * v[2],
    M[1][0] * v[0] + M[1][1] * v[1] + M[1][2] * v[2],
    M[2][0] * v[0] + M[2][1] * v[1] + M[2][2] * v[2],
  ];
}

function transpose(M: Mat3): Mat3 {
  return [
    [M[0][0], M[1][0], M[2][0]],
    [M[0][1], M[1][1], M[2][1]],
    [M[0][2], M[1][2], M[2][2]],
  ];
}

function rotAxis(axis: Vec3, angle: number): Mat3 {
  const [x, y, z] = norm(axis);
  const c = Math.cos(angle);
  const s = Math.sin(angle);
  const C = 1 - c;
  return [
    [x * x * C + c, x * y * C - z * s, x * z * C + y * s],
    [y * x * C + z * s, y * y * C + c, y * z * C - x * s],
    [z * x * C - y * s, z * y * C + x * s, z * z * C + c],
  ];
}

function rotEuler(rx: number, ry: number, rz: number): Mat3 {
  const cx = Math.cos(rx), sx = Math.sin(rx);
  const cy = Math.cos(ry), sy = Math.sin(ry);
  const cz = Math.cos(rz), sz = Math.sin(rz);
  const Rx: Mat3 = [[1, 0, 0], [0, cx, -sx], [0, sx, cx]];
  const Ry: Mat3 = [[cy, 0, sy], [0, 1, 0], [-sy, 0, cy]];
  const Rz: Mat3 = [[cz, -sz, 0], [sz, cz, 0], [0, 0, 1]];
  return matMul(Ry, matMul(Rx, Rz));
}

function alignVec(src: Vec3, dst: Vec3): Mat3 {
  const a = norm(src);
  const b = norm(dst);
  const d = Math.max(-1, Math.min(1, dot(a, b)));
  if (d > 0.9999) return [[1, 0, 0], [0, 1, 0], [0, 0, 1]];
  if (d < -0.9999) {
    const ortho = norm(cross(a, Math.abs(a[0]) < 0.8 ? [1, 0, 0] : [0, 1, 0]));
    return rotAxis(ortho, Math.PI);
  }
  return rotAxis(cross(a, b), Math.acos(d));
}

function faceCenter(verts: Vec3[], f: number[]): Vec3 {
  let x = 0, y = 0, z = 0;
  for (const idx of f) {
    x += verts[idx][0];
    y += verts[idx][1];
    z += verts[idx][2];
  }
  const n = f.length;
  return [x / n, y / n, z / n];
}

function faceNormal(verts: Vec3[], f: number[]): Vec3 {
  const v0 = verts[f[0]];
  const v1 = verts[f[1]];
  const v2 = verts[f[2]];
  return norm(cross(sub(v1, v0), sub(v2, v0)));
}

function ensureOutward(verts: Vec3[], faces: number[][]): number[][] {
  return faces.map((f) => {
    const c = faceCenter(verts, f);
    const n = faceNormal(verts, f);
    return dot(n, c) < 0 ? [...f].reverse() : [...f];
  });
}

// Compute a right-handed orthonormal local basis (u = right, v = up, n = outward) for each face
// so text rendered in the face's plane appears upright and naturally foreshortened on every frame!
function buildFaceBases(verts: Vec3[], faces: number[][], restM: Mat3, frontIdx: number): FaceBasis[] {
  const invRest = transpose(restM);
  const bases: FaceBasis[] = [];

  for (let i = 0; i < faces.length; i++) {
    const f = faces[i];
    const n = faceNormal(verts, f);
    const fc = faceCenter(verts, f);

    let upWorld: Vec3;
    if (i === frontIdx) {
      // Exact screen-up projected into the winning front face so the final rolled number is dead upright!
      upWorld = matVec(invRest, [0, 1, 0]);
    } else if (f.length === 3) {
      // For triangles: point upright toward the first vertex (clean symmetrical tip!)
      upWorld = sub(verts[f[0]], fc);
    } else {
      // For squares, kites, pentagons: use world-up projected into face plane, or edge midpoint
      const nRest = matVec(restM, n);
      const refRest: Vec3 = Math.abs(nRest[1]) < 0.85 ? [0, 1, 0] : [0, 0, -1];
      upWorld = matVec(invRest, refRest);
    }

    // Project upWorld onto face plane
    let v = sub(upWorld, scaleV(n, dot(upWorld, n)));
    if (Math.hypot(v[0], v[1], v[2]) < 1e-4) {
      v = sub(verts[f[0]], fc);
      v = sub(v, scaleV(n, dot(v, n)));
    }
    v = norm(v);
    const u = norm(cross(v, n)); // right-hand: u = right, v = up, n = out (so u x v = n)
    bases.push({ u, v, n });
  }
  return bases;
}

function buildIcosahedron(): { verts: Vec3[]; faces: number[][] } {
  const phi = (1 + Math.sqrt(5)) / 2;
  const verts: Vec3[] = [];
  for (const s1 of [-1, 1]) {
    for (const s2 of [-1, 1]) {
      verts.push(norm([0, s1, s2 * phi]));
      verts.push(norm([s1, s2 * phi, 0]));
      verts.push(norm([s1 * phi, 0, s2]));
    }
  }
  const td = 2 / Math.sqrt(1 + phi * phi);
  const edges: [number, number][] = [];
  for (let i = 0; i < verts.length; i++) {
    for (let j = i + 1; j < verts.length; j++) {
      const d = Math.hypot(verts[i][0] - verts[j][0], verts[i][1] - verts[j][1], verts[i][2] - verts[j][2]);
      if (Math.abs(d - td) < 0.08) edges.push([i, j]);
    }
  }
  const edgeSet = new Set(edges.map(([a, b]) => `${a}_${b}`));
  const hasEdge = (a: number, b: number) => edgeSet.has(a < b ? `${a}_${b}` : `${b}_${a}`);
  const faces: number[][] = [];
  for (let i = 0; i < verts.length; i++) {
    for (let j = i + 1; j < verts.length; j++) {
      if (!hasEdge(i, j)) continue;
      for (let k = j + 1; k < verts.length; k++) {
        if (hasEdge(i, k) && hasEdge(j, k)) faces.push([i, j, k]);
      }
    }
  }
  return { verts, faces: ensureOutward(verts, faces) };
}

function buildDodecahedron(): { verts: Vec3[]; faces: number[][] } {
  const ico = buildIcosahedron();
  const verts = ico.faces.map((f) => norm(faceCenter(ico.verts, f)));
  const faces: number[][] = [];
  for (let vi = 0; vi < ico.verts.length; vi++) {
    const inc: number[] = [];
    ico.faces.forEach((f, fi) => {
      if (f.includes(vi)) inc.push(fi);
    });
    const v0 = ico.verts[vi];
    const ref = verts[inc[0]];
    const rv = sub(ref, v0);
    const ortho = cross(v0, rv);
    inc.sort((a, b) => {
      const da = sub(verts[a], v0);
      const db = sub(verts[b], v0);
      return Math.atan2(dot(da, ortho), dot(da, rv)) - Math.atan2(dot(db, ortho), dot(db, rv));
    });
    faces.push(inc);
  }
  return { verts, faces: ensureOutward(verts, faces) };
}

function pickBestFrontFace(verts: Vec3[], faces: number[][], restM: Mat3): number {
  let bestIdx = 0;
  let bestZ = -Infinity;
  for (let i = 0; i < faces.length; i++) {
    const n = matVec(restM, faceNormal(verts, faces[i]));
    if (n[2] > bestZ) {
      bestZ = n[2];
      bestIdx = i;
    }
  }
  return bestIdx;
}

const POLY_CACHE: Record<number, PolyDef> = {};

function getPolyDef(rawFaces: number): PolyDef {
  const facesKey = [4, 6, 8, 10, 12, 20].includes(rawFaces) ? rawFaces : rawFaces === 100 ? 10 : 6;
  if (POLY_CACHE[facesKey]) return POLY_CACHE[facesKey];

  let def: PolyDef;

  if (facesKey === 4) {
    // EXACT regular tetrahedron (all 6 edges strictly equal length!)
    // Oriented with one equilateral face flat on the bottom floor, front equilateral face upright toward viewer
    const raw: Vec3[] = [
      norm([1, 1, 1]),
      norm([1, -1, -1]),
      norm([-1, 1, -1]),
      norm([-1, -1, 1]),
    ];
    const baseFaces = ensureOutward(raw, [
      [0, 1, 2],
      [0, 2, 3],
      [0, 3, 1],
      [3, 2, 1],
    ]);
    // Align bottom face normal to (0, -1, 0) so it literally rests flat like a real pyramid
    const botNormal = faceNormal(raw, baseFaces[3]);
    const mFlat = alignVec(botNormal, [0, -1, 0]);
    // Rotate around Y so face 0 sits squarely facing front-left with clean upright silhouette
    const n0Flat = matVec(mFlat, faceNormal(raw, baseFaces[0]));
    const yawFix = Math.atan2(-n0Flat[0], n0Flat[2]);
    // Slight camera elevation tilt (~12°) so the viewer clearly sees it's a 3D tetrahedron (front + side face!)
    const restM = matMul(rotEuler(0.18, -0.34, 0), matMul(rotEuler(0, yawFix, 0), mFlat));
    const frontFaceIdx = pickBestFrontFace(raw, baseFaces, restM);
    def = {
      verts: raw,
      faces: baseFaces,
      faceBases: buildFaceBases(raw, baseFaces, restM, frontFaceIdx),
      faceLabels: ['4', '2', '3', '1'],
      frontFaceIdx,
      restM,
      scale: 0.31,
      rounded: 0.022,
      bevelWidth: 0.020,
      borderWidth: 0.036,
      squashScale: 0.45,
      labelScale: 0.68,
    };
  } else if (facesKey === 8) {
    // EXACT regular octahedron (all 12 edges strictly equal length!)
    const verts: Vec3[] = [
      [1, 0, 0], [-1, 0, 0],
      [0, 1, 0], [0, -1, 0],
      [0, 0, 1], [0, 0, -1],
    ];
    const faces = ensureOutward(verts, [
      [2, 0, 4], [2, 4, 1], [2, 1, 5], [2, 5, 0],
      [3, 4, 0], [3, 1, 4], [3, 5, 1], [3, 0, 5],
    ]);
    // Rest with one big equilateral face pointing squarely forward (+Z), apex straight UP — zero stretched needle look!
    const n0 = faceNormal(verts, faces[0]);
    const mA = alignVec(n0, [0, 0, 1]);
    const vTop = matVec(mA, verts[faces[0][0]]);
    const c0 = matVec(mA, faceCenter(verts, faces[0]));
    const rollFix = Math.atan2(vTop[0] - c0[0], vTop[1] - c0[1]);
    // Gentle 16° tilt so you see the crisp 3D diamond depth and neighboring triangular facets unmistakably!
    const restM = matMul(rotEuler(0.22, -0.20, 0), matMul(rotEuler(0, 0, rollFix), mA));
    const frontFaceIdx = pickBestFrontFace(verts, faces, restM);
    def = {
      verts,
      faces,
      faceBases: buildFaceBases(verts, faces, restM, frontFaceIdx),
      faceLabels: ['8', '6', '2', '4', '5', '1', '7', '3'],
      frontFaceIdx,
      restM,
      scale: 0.30,
      rounded: 0.02,
      bevelWidth: 0.018,
      borderWidth: 0.032,
      squashScale: 0.45,
      labelScale: 0.58,
    };
  } else if (facesKey === 10) {
    // EXACT mathematically PLANAR pentagonal trapezohedron (real RPG d10 proportions!)
    // For coplanar kite [top, u_k, l_k, u_{k+1}], P = h * (1 + cos(pi/5)) / (1 - cos(pi/5)) = 9.472136 * h
    // Setting P = 0.96 with equatorial radius = 1.0 yields a chunky, real-world 0.96:1 RPG d10 (NO cucumber!)
    const cos36 = Math.cos(Math.PI / 5);
    const poleFactor = (1 + cos36) / (1 - cos36);
    const P = 0.96;
    const h = P / poleFactor;

    const top: Vec3 = [0, P, 0];
    const bot: Vec3 = [0, -P, 0];
    const upper: Vec3[] = [];
    const lower: Vec3[] = [];
    for (let k = 0; k < 5; k++) {
      const tu = (2 * Math.PI * k) / 5;
      const tl = (2 * Math.PI * (k + 0.5)) / 5;
      upper.push([Math.cos(tu), h, Math.sin(tu)]);
      lower.push([Math.cos(tl), -h, Math.sin(tl)]);
    }
    const raw = [top, bot, ...upper, ...lower];
    const maxR = Math.max(...raw.map((v) => Math.hypot(v[0], v[1], v[2])));
    const verts: Vec3[] = raw.map((v) => scaleV(v, 1 / maxR));

    const fList: number[][] = [];
    for (let k = 0; k < 5; k++) {
      const u1 = 2 + k;
      const u2 = 2 + ((k + 1) % 5);
      const l1 = 7 + k;
      const l2 = 7 + ((k + 1) % 5);
      fList.push([0, u1, l1, u2]); // upper kite
      fList.push([1, l2, u2, l1]); // lower kite
    }
    const faces = ensureOutward(verts, fList);

    // Classic readable RPG d10 rest: front upper kite facing viewer squarely, apex pole near top
    const n0 = faceNormal(verts, faces[0]);
    const mA = alignVec(n0, norm([0, 0.16, 0.987]));
    const topA = matVec(mA, [0, 1, 0]);
    const rollFix = Math.atan2(topA[0], topA[1]);
    const restM = matMul(rotEuler(0.06, -0.10, 0), matMul(rotEuler(0, 0, rollFix), mA));
    const frontFaceIdx = pickBestFrontFace(verts, faces, restM);
    def = {
      verts,
      faces,
      faceBases: buildFaceBases(verts, faces, restM, frontFaceIdx),
      faceLabels: ['0', '9', '2', '7', '4', '5', '6', '3', '8', '1'],
      frontFaceIdx,
      restM,
      scale: 0.295,
      rounded: 0.015,
      bevelWidth: 0.016,
      borderWidth: 0.030,
      squashScale: 0.40,
      labelScale: 0.48,
    };
  } else if (facesKey === 12) {
    // EXACT regular dodecahedron — 12 identical flat regular pentagons!
    const { verts, faces } = buildDodecahedron();
    const n0 = faceNormal(verts, faces[0]);
    const mA = alignVec(n0, [0, 0, 1]);
    const v0A = matVec(mA, verts[faces[0][0]]);
    const rollFix = Math.atan2(v0A[0], v0A[1]);
    const restM = matMul(rotEuler(0.06, -0.06, 0), matMul(rotEuler(0, 0, rollFix), mA));
    const frontFaceIdx = pickBestFrontFace(verts, faces, restM);
    def = {
      verts,
      faces,
      faceBases: buildFaceBases(verts, faces, restM, frontFaceIdx),
      faceLabels: ['12', '1', '8', '4', '9', '2', '11', '7', '3', '10', '5', '6'],
      frontFaceIdx,
      restM,
      scale: 0.285,
      rounded: 0.022,
      bevelWidth: 0.015,
      borderWidth: 0.030,
      squashScale: 0.45,
      labelScale: 0.60,
    };
  } else if (facesKey === 20) {
    // EXACT regular icosahedron — 20 identical flat equilateral triangles!
    const { verts, faces } = buildIcosahedron();
    const n0 = faceNormal(verts, faces[0]);
    const mA = alignVec(n0, [0, 0, 1]);
    const v0A = matVec(mA, verts[faces[0][0]]);
    const c0A = matVec(mA, faceCenter(verts, faces[0]));
    const rollFix = Math.atan2(v0A[0] - c0A[0], v0A[1] - c0A[1]);
    const restM = matMul(rotEuler(0, 0, rollFix), mA);
    const frontFaceIdx = pickBestFrontFace(verts, faces, restM);
    def = {
      verts,
      faces,
      faceBases: buildFaceBases(verts, faces, restM, frontFaceIdx),
      faceLabels: ['20', '2', '14', '8', '12', '6', '18', '4', '16', '10', '1', '19', '7', '13', '9', '17', '5', '11', '3', '15'],
      frontFaceIdx,
      restM,
      scale: 0.285,
      rounded: 0.018,
      bevelWidth: 0.013,
      borderWidth: 0.028,
      squashScale: 0.45,
      labelScale: 0.42,
    };
  } else {
    // d6: Faithful pillowy rounded cube matching the user's attached d6 GIF!
    const raw: Vec3[] = [
      [-1, -1, -1], [1, -1, -1], [1, 1, -1], [-1, 1, -1],
      [-1, -1, 1], [1, -1, 1], [1, 1, 1], [-1, 1, 1],
    ];
    const verts = raw.map(norm);
    const faces = ensureOutward(verts, [
      [4, 5, 6, 7], // +Z front
      [1, 0, 3, 2], // -Z back
      [0, 4, 7, 3], // -X left
      [5, 1, 2, 6], // +X right
      [3, 7, 6, 2], // +Y top
      [0, 1, 5, 4], // -Y bottom
    ]);
    // Shows all 3 iconic faces, white Y-bevels & shine ticks while making front face bold & flat to read!
    const restM = rotEuler(0.36, -0.34, 0.0);
    const frontFaceIdx = pickBestFrontFace(verts, faces, restM);
    def = {
      verts,
      faces,
      faceBases: buildFaceBases(verts, faces, restM, frontFaceIdx),
      faceLabels: ['6', '1', '3', '4', '5', '2'],
      frontFaceIdx,
      restM,
      scale: 0.295,
      rounded: 0.22,
      bevelWidth: 0.027,
      borderWidth: 0.044,
      squashScale: 1.0,
      d6Ticks: true,
      labelScale: 0.76,
    };
  }

  POLY_CACHE[facesKey] = def;
  return def;
}

// Assign the actual rolled result onto the resting front face, swapping cleanly so NO face repeats the same number!
function buildAssignedLabels(def: PolyDef, faces: number, displayText: string): string[] {
  const arr = [...def.faceLabels];
  const target = displayText.trim();
  const front = def.frontFaceIdx;

  // Special case for d100 tens die (e.g. "00", "10", "20", ..., "90")
  if (faces === 100 && arr.length === 10) {
    const tens = ['00', '90', '20', '70', '40', '50', '60', '30', '80', '10'];
    const matchIdx = tens.indexOf(target);
    if (matchIdx >= 0 && matchIdx !== front) {
      [tens[front], tens[matchIdx]] = [tens[matchIdx], tens[front]];
    } else {
      tens[front] = target;
    }
    return tens;
  }

  // On d10, treat "10" and "0" as equivalent slot if rolled as 10
  const searchVal = faces === 10 && target === '10' ? '0' : target;
  const existingIdx = arr.indexOf(searchVal);
  if (existingIdx >= 0 && existingIdx !== front) {
    arr[existingIdx] = arr[front];
  }
  arr[front] = target;
  return arr;
}

function traceRoundedPolygon(ctx: CanvasRenderingContext2D, pts: [number, number][], radiusFactor: number) {
  const n = pts.length;
  if (n < 3) return;
  if (radiusFactor <= 0.001) {
    ctx.beginPath();
    ctx.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < n; i++) ctx.lineTo(pts[i][0], pts[i][1]);
    ctx.closePath();
    return;
  }
  ctx.beginPath();
  for (let i = 0; i < n; i++) {
    const prev = pts[(i - 1 + n) % n];
    const curr = pts[i];
    const next = pts[(i + 1) % n];
    const v1x = prev[0] - curr[0];
    const v1y = prev[1] - curr[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];
    const l1 = Math.hypot(v1x, v1y);
    const l2 = Math.hypot(v2x, v2y);
    const r = Math.min(l1, l2) * radiusFactor;
    const pStartX = curr[0] + (v1x / (l1 || 1)) * r;
    const pStartY = curr[1] + (v1y / (l1 || 1)) * r;
    const pEndX = curr[0] + (v2x / (l2 || 1)) * r;
    const pEndY = curr[1] + (v2y / (l2 || 1)) * r;
    if (i === 0) ctx.moveTo(pStartX, pStartY);
    else ctx.lineTo(pStartX, pStartY);
    ctx.quadraticCurveTo(curr[0], curr[1], pEndX, pEndY);
  }
  ctx.closePath();
}

function lerpColor(a: [number, number, number], b: [number, number, number], t: number): string {
  const k = Math.max(0, Math.min(1, t));
  return `rgb(${Math.round(a[0] + (b[0] - a[0]) * k)}, ${Math.round(a[1] + (b[1] - a[1]) * k)}, ${Math.round(a[2] + (b[2] - a[2]) * k)})`;
}

// Energetic jump-and-bounce trajectory modeled directly after the user's d6 GIF:
// fast upward launch -> high apex hang-time -> falling tumble -> crisp bounce -> squash -> damped settle
const KEYFRAMES_Y: [number, number][] = [
  [0.00, 0.00],
  [0.06, 0.25],
  [0.14, 0.78],
  [0.21, 0.96],
  [0.28, 1.00], // apex hang-time near top
  [0.37, 0.84],
  [0.49, 0.44],
  [0.57, 0.04], // first bounce
  [0.64, 0.25], // second playful hop
  [0.72, 0.13],
  [0.80, 0.00], // main impact (squash!)
  [0.86, 0.06], // micro-hop
  [0.93, 0.01],
  [1.00, 0.00], // settled
];

function sampleHeight(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  for (let i = 0; i < KEYFRAMES_Y.length - 1; i++) {
    const [t0, y0] = KEYFRAMES_Y[i];
    const [t1, y1] = KEYFRAMES_Y[i + 1];
    if (u >= t0 && u <= t1) {
      const f = (u - t0) / (t1 - t0 || 1);
      const s = f * f * (3 - 2 * f);
      return y0 + (y1 - y0) * s;
    }
  }
  return 0;
}

// Keep visible tumbling speed throughout the apex hang-time so every polyhedron's true
// spinning 3D faces and numbers are unmistakably readable in every frame!
function sampleSpinRemaining(t: number): number {
  if (t >= 1) return 0;
  if (t <= 0) return 1;
  return Math.pow(1 - t, 1.45) * (1 - 0.14 * Math.sin(t * Math.PI));
}

function hashSeed(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function drawFrame(
  ctx: CanvasRenderingContext2D,
  dpr: number,
  size: number,
  def: PolyDef,
  palette: Palette,
  labels: string[],
  t: number,
  seedOffset: number,
  displayFontFamily: string
) {
  ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  ctx.clearRect(0, 0, size, size);

  const cx = size * 0.5;
  const floorY = size * 0.90;
  const maxLift = size * 0.29;
  const hNorm = sampleHeight(t);
  const liftPx = hNorm * maxLift;
  const baseRadius = size * def.scale;

  // Expressive squash/stretch on launch & landing, scaled down on rigid polyhedra
  // so d4/d8/d10/d12/d20 never distort into cucumbers mid-flight!
  let sx = 1;
  let sy = 1;
  const ss = def.squashScale;
  if (t > 0.02 && t < 0.12) {
    const p = Math.sin(((t - 0.02) / 0.10) * Math.PI);
    sx = 1 - 0.06 * ss * p;
    sy = 1 + 0.07 * ss * p;
  } else if (t > 0.54 && t < 0.61) {
    const p = Math.sin(((t - 0.54) / 0.07) * Math.PI);
    sx = 1 + 0.07 * ss * p;
    sy = 1 - 0.07 * ss * p;
  } else if (t > 0.77 && t < 0.87) {
    const p = Math.sin(((t - 0.77) / 0.10) * Math.PI);
    sx = 1 + 0.10 * ss * p;
    sy = 1 - 0.10 * ss * p;
  }

  // Smooth genuine 3D tumble ending cleanly at exact canonical restM!
  const remaining = sampleSpinRemaining(t);
  const dirX = seedOffset > 0.5 ? 1 : -1;
  const dirY = seedOffset > 0.25 && seedOffset < 0.75 ? 1 : -1;
  const spinX = remaining * Math.PI * (2.5 + seedOffset * 1.2) * dirX;
  const spinY = remaining * Math.PI * (3.2 + seedOffset * 1.3) * dirY;
  const spinZ = remaining * Math.PI * (1.1 + seedOffset * 0.6) * dirX;
  const wobble =
    t > 0.84 && t < 1
      ? Math.sin(((t - 0.84) / 0.16) * Math.PI * 2) * Math.pow(1 - (t - 0.84) / 0.16, 1.8) * 0.07
      : 0;

  const M =
    t >= 0.999
      ? def.restM
      : matMul(rotEuler(spinX + wobble * 0.45, spinY + wobble, spinZ), def.restM);

  const rverts = def.verts.map((v) => matVec(M, v));

  // Mathematical +Y points UP on screen; lowest vertex rests strictly on floorY - liftPx
  const minMathY = Math.min(...rverts.map((v) => v[1]));
  const actualCy = floorY - liftPx + minMathY * baseRadius * sy;

  // Mild natural perspective (0.14) — crisp readable polygons with ZERO fisheye spike distortion!
  const project = (v: Vec3): [number, number] => {
    const persp = 1 / (1 - v[2] * 0.14);
    return [
      cx + v[0] * baseRadius * sx * persp,
      actualCy - v[1] * baseRadius * sy * persp,
    ];
  };

  // 1) Soft cool-grey oval ground shadow
  const shScale = Math.max(0.36, 1 - hNorm * 0.56);
  const shRx = baseRadius * 0.96 * shScale * (sx > 1.02 ? 1.07 : 1);
  const shRy = baseRadius * 0.22 * shScale;
  ctx.save();
  ctx.fillStyle = palette.shadow;
  ctx.beginPath();
  ctx.ellipse(cx, floorY + baseRadius * 0.02, shRx, shRy, 0, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  // 2) Collect & depth-sort visible front-facing faces
  const lightDir = norm([-0.38, 0.78, 0.50]);
  const visFaces: {
    f: number[];
    pts: [number, number][];
    z: number;
    shade: number;
    fn: Vec3;
    idx: number;
  }[] = [];

  def.faces.forEach((f, idx) => {
    const fn = matVec(M, def.faceBases[idx].n);
    if (fn[2] <= -0.02) return;
    const fc = faceCenter(rverts, f);
    const pts = f.map((vi) => project(rverts[vi]));
    const lDot = Math.max(0, dot(fn, lightDir));
    visFaces.push({ f, pts, z: fc[2], shade: lDot, fn, idx });
  });
  visFaces.sort((a, b) => a.z - b.z);

  const borderPx = Math.max(1.9, size * def.borderWidth);
  const bevelPx = Math.max(1.1, size * def.bevelWidth);

  // Build edge topology (interior shared ridges vs outer boundary silhouette)
  const edgeMap = new Map<string, { a: number; b: number; count: number }>();
  const boundaryVerts = new Set<number>();
  for (const vf of visFaces) {
    const f = vf.f;
    for (let i = 0; i < f.length; i++) {
      const a = f[i];
      const b = f[(i + 1) % f.length];
      const key = a < b ? `${a}_${b}` : `${b}_${a}`;
      const existing = edgeMap.get(key);
      if (existing) existing.count++;
      else edgeMap.set(key, { a, b, count: 1 });
    }
  }
  edgeMap.forEach(({ a, b, count }) => {
    if (count === 1) {
      boundaryVerts.add(a);
      boundaryVerts.add(b);
    }
  });

  // 3) Outer slate contour behind faces (exact true polyhedron silhouette!)
  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.strokeStyle = palette.border;
  ctx.lineWidth = borderPx * (def.rounded > 0.1 ? 1.85 : 1.55);
  for (const vf of visFaces) {
    traceRoundedPolygon(ctx, vf.pts, def.rounded);
    ctx.stroke();
  }
  ctx.restore();

  // 4) Cel-shaded face fills (same-color seam stroke avoids hairline gaps between faces)
  ctx.save();
  ctx.lineJoin = 'round';
  for (const vf of visFaces) {
    traceRoundedPolygon(ctx, vf.pts, def.rounded);
    const fill =
      vf.shade > 0.60
        ? lerpColor(palette.faceMid, palette.faceLit, (vf.shade - 0.60) / 0.40)
        : lerpColor(palette.faceShade, palette.faceMid, vf.shade / 0.60);
    ctx.fillStyle = fill;
    ctx.fill();
    ctx.strokeStyle = fill;
    ctx.lineWidth = def.rounded > 0.1 ? Math.max(1.2, size * 0.014) : 0.9;
    ctx.stroke();
  }
  ctx.restore();

  // 5) Crisp glossy white inner bevel edge ridges (slightly inset at boundary vertices)
  ctx.save();
  ctx.lineCap = 'round';
  let frontVerticalEdge: { top: [number, number]; bot: [number, number] } | null = null;

  edgeMap.forEach(({ a, b, count }) => {
    if (count < 2) return;
    const p1 = project(rverts[a]);
    const p2 = project(rverts[b]);
    const inset1 = boundaryVerts.has(a) ? (def.rounded > 0.1 ? 0.10 : 0.03) : 0;
    const inset2 = boundaryVerts.has(b) ? (def.rounded > 0.1 ? 0.10 : 0.03) : 0;
    const x1 = p1[0] + (p2[0] - p1[0]) * inset1;
    const y1 = p1[1] + (p2[1] - p1[1]) * inset1;
    const x2 = p2[0] + (p1[0] - p2[0]) * inset2;
    const y2 = p2[1] + (p1[1] - p2[1]) * inset2;

    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x2, y2);
    ctx.strokeStyle = palette.bevel;
    ctx.lineWidth = bevelPx;
    ctx.stroke();

    if (def.d6Ticks) {
      const top = y1 < y2 ? ([x1, y1] as [number, number]) : ([x2, y2] as [number, number]);
      const bot = y1 < y2 ? ([x2, y2] as [number, number]) : ([x1, y1] as [number, number]);
      const dy = bot[1] - top[1];
      const dx = Math.abs(bot[0] - top[0]);
      if (dy > size * 0.14 && dy > dx * 2.2) {
        frontVerticalEdge = { top, bot };
      }
    }
  });
  ctx.restore();

  // 6) Signature horizontal white shine ticks on d6's vertical edge (matching attached GIF!)
  if (def.d6Ticks && frontVerticalEdge) {
    const { top, bot } = frontVerticalEdge;
    ctx.save();
    ctx.strokeStyle = '#ffffff';
    ctx.lineWidth = Math.max(1.4, bevelPx * 0.88);
    ctx.lineCap = 'round';
    for (const frac of [0.24, 0.44, 0.64]) {
      const px = top[0] + (bot[0] - top[0]) * frac;
      const py = top[1] + (bot[1] - top[1]) * frac;
      const tickLen = size * (frac === 0.44 ? 0.042 : 0.028);
      ctx.beginPath();
      ctx.moveTo(px, py);
      ctx.lineTo(px - tickLen, py - tickLen * 0.05);
      ctx.stroke();
    }
    ctx.restore();
  }

  // 7) TRUE 3D PERSPECTIVE-MAPPED NUMBERS ON EVERY VISIBLE FACE ON EVERY FRAME!
  // Each number tilts, rotates, and foreshortens directly inside its own polygon plane!
  const drawFontSize = 100; // base unit vector scaled dynamically via matrix
  const unitSpan = def.labelScale;

  for (const vf of visFaces) {
    const nz = vf.fn[2];
    if (nz < 0.16) continue; // cull grazing edges

    const txt = labels[vf.idx];
    if (!txt) continue;

    const basis = def.faceBases[vf.idx];
    // For d10 kites [pole, u1, l1, u2], center the digit inside the wider equatorial belly of the kite
    const fc: Vec3 =
      def.faces.length === 10 && vf.f.length === 4
        ? [
            0.20 * rverts[vf.f[0]][0] + 0.30 * rverts[vf.f[1]][0] + 0.20 * rverts[vf.f[2]][0] + 0.30 * rverts[vf.f[3]][0],
            0.20 * rverts[vf.f[0]][1] + 0.30 * rverts[vf.f[1]][1] + 0.20 * rverts[vf.f[2]][1] + 0.30 * rverts[vf.f[3]][1],
            0.20 * rverts[vf.f[0]][2] + 0.30 * rverts[vf.f[1]][2] + 0.20 * rverts[vf.f[2]][2] + 0.30 * rverts[vf.f[3]][2],
          ]
        : faceCenter(rverts, vf.f);
    const uRot = matVec(M, basis.u);
    const vRot = matVec(M, basis.v);

    // Project face center + right/up tangent vectors into screen space
    const c2 = project(fc);
    const pu2 = project(add(fc, scaleV(uRot, unitSpan)));
    const pv2 = project(add(fc, scaleV(vRot, unitSpan)));

    const ax = pu2[0] - c2[0];
    const ay = pu2[1] - c2[1];
    const bx = -(pv2[0] - c2[0]); // canvas +Y is down, so +vRot points toward -Y in font coords
    const by = -(pv2[1] - c2[1]);

    // Shrink slightly for 2-3 character numbers (e.g. "12", "20", "100") so they sit snugly inside every face
    const lenMul = txt.length >= 3 ? 0.62 : txt.length === 2 ? 0.78 : 1.0;
    const invBase = lenMul / drawFontSize;

    // Fade smoothly as faces turn away from camera
    const alpha = nz > 0.42 ? 1 : (nz - 0.16) / 0.26;

    ctx.save();
    ctx.globalAlpha = Math.max(0, Math.min(1, alpha));
    // Apply exact 3D affine basis transform on top of DPR transform!
    ctx.transform(
      ax * invBase,
      ay * invBase,
      bx * invBase,
      by * invBase,
      c2[0],
      c2[1]
    );
    ctx.font = `900 ${drawFontSize}px ${displayFontFamily}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = palette.textHalo;
    ctx.lineWidth = 15;
    ctx.strokeText(txt, 0, 2);
    ctx.fillStyle = palette.text;
    ctx.fillText(txt, 0, 2);

    // Classic dice orientation bar underneath 6 and 9 so they're unmistakable mid-spin!
    if (txt === '6' || txt === '9') {
      ctx.beginPath();
      ctx.moveTo(-24, 48);
      ctx.lineTo(24, 48);
      ctx.strokeStyle = palette.textHalo;
      ctx.lineWidth = 18;
      ctx.lineCap = 'round';
      ctx.stroke();
      ctx.strokeStyle = palette.text;
      ctx.lineWidth = 10;
      ctx.stroke();
    }

    ctx.restore();
  }

  // 8) Subtle exterior cartoon speed lines ONLY outside the polyhedron silhouette during launch/drop!
  // Never plastered across the center of the die so every polyhedron's true shape & numbers stay razor-clear!
  if (t >= 0.04 && t <= 0.72) {
    const strength = t < 0.14 ? (t - 0.04) / 0.10 : t > 0.56 ? (0.72 - t) / 0.16 : 1;
    const sw = Math.max(1.8, size * 0.024 * strength);
    const outerR = baseRadius * 1.18;
    const rotPh = t * 9.5 + seedOffset * 6.2;

    ctx.save();
    ctx.strokeStyle = palette.streak;
    ctx.lineCap = 'round';
    ctx.globalAlpha = 0.72 * strength;
    ctx.lineWidth = sw;

    // Two clean short orbiting speed ticks strictly outside the silhouette
    ctx.beginPath();
    ctx.arc(cx, actualCy, outerR, rotPh, rotPh + 0.36);
    ctx.stroke();

    ctx.beginPath();
    ctx.arc(cx, actualCy, outerR * 0.96, rotPh + Math.PI, rotPh + Math.PI + 0.32);
    ctx.stroke();

    // Subtle vertical launch/drop slipstream lines flanking the die during fast climb/fall
    if ((t > 0.06 && t < 0.22) || (t > 0.42 && t < 0.58)) {
      ctx.lineWidth = sw * 0.8;
      ctx.globalAlpha = 0.48 * strength;
      const dir = t < 0.22 ? 1 : -1;
      const lineLen = size * 0.12;
      ctx.beginPath();
      ctx.moveTo(cx - baseRadius * 1.08, actualCy + dir * baseRadius * 0.25);
      ctx.lineTo(cx - baseRadius * 1.08, actualCy + dir * (baseRadius * 0.25 + lineLen));
      ctx.moveTo(cx + baseRadius * 1.08, actualCy + dir * baseRadius * 0.15);
      ctx.lineTo(cx + baseRadius * 1.08, actualCy + dir * (baseRadius * 0.15 + lineLen * 0.8));
      ctx.stroke();
    }

    ctx.restore();
  }
}

export const DiceCanvas3D: React.FC<{
  die: DieRender;
  size: number;
  settled?: boolean;
  rollId?: string;
}> = ({ die, size, settled = false, rollId }) => {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const displayText = die.displayText !== undefined ? String(die.displayText) : String(die.result);
  const tone = die.tone === 'ally' ? 'ally' : die.tone === 'enemy' ? 'enemy' : 'neutral';

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dpr = Math.min(2.5, window.devicePixelRatio || 1);
    canvas.width = Math.round(size * dpr);
    canvas.height = Math.round(size * dpr);
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const cssDisplay = getComputedStyle(canvas).getPropertyValue('--font-display').trim();
    const displayFontFamily = cssDisplay
      ? `${cssDisplay}, "Arial Black", Impact, system-ui, sans-serif`
      : '"Arial Black", Impact, system-ui, sans-serif';

    const def = getPolyDef(die.faces);
    const palette = PALETTES[tone];
    const labels = buildAssignedLabels(def, die.faces, displayText);
    const seed = hashSeed(`${rollId || 'r'}_${die.faces}_${die.result}_${die.label || ''}`);

    if (settled) {
      drawFrame(ctx, dpr, size, def, palette, labels, 1, seed, displayFontFamily);
      return;
    }

    const durationMs = 1320;
    const startTime = performance.now();
    let rafId = 0;

    const tick = (now: number) => {
      const elapsed = now - startTime;
      const t = Math.min(1, elapsed / durationMs);
      drawFrame(ctx, dpr, size, def, palette, labels, t, seed, displayFontFamily);
      if (t < 1) {
        rafId = window.requestAnimationFrame(tick);
      }
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [die.faces, die.result, die.displayText, die.label, tone, size, settled, rollId]);

  return (
    <canvas
      ref={canvasRef}
      width={size}
      height={size}
      aria-label={`d${die.faces}: ${displayText}`}
      style={{
        width: `${size}px`,
        height: `${size}px`,
        display: 'block',
        flexShrink: 0,
      }}
    />
  );
};
