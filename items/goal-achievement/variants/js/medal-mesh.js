const TAU = Math.PI * 2;
const METAL = 0;
const ENAMEL = 1;
const BACK = 2;
const FIGURE = 3;
const ORBIT = 4;
const PEARL = 5;

function bezierLoop(start, curves, steps = 10) {
  const points = [start];
  let from = start;
  for (const [ax, ay, bx, by, x, y] of curves) {
    for (let step = 1; step <= steps; step += 1) {
      const t = step / steps;
      const s = 1 - t;
      points.push([
        s ** 3 * from[0] + 3 * s * s * t * ax + 3 * s * t * t * bx + t ** 3 * x,
        s ** 3 * from[1] + 3 * s * s * t * ay + 3 * s * t * t * by + t ** 3 * y,
      ]);
    }
    from = [x, y];
  }
  points.pop();
  return points;
}

// Coordinates are in the front drawing's 200 × 240 space, clockwise from the crest.
const crest = bezierLoop([100, 0], [
  [122, 0, 137, 9, 150, 26], [178, 25, 199, 41, 200, 66],
  [200, 99, 200, 145, 200, 174], [200, 201, 180, 219, 150, 219],
  [137, 232, 121, 240, 100, 240], [80, 240, 62, 232, 50, 219],
  [20, 219, 0, 200, 0, 174], [0, 145, 0, 99, 0, 66],
  [0, 40, 22, 25, 55, 26], [68, 9, 82, 0, 100, 0],
], 16);

const walker = bezierLoop([96, 78], [
  [108, 73, 116, 76, 125, 86], [129, 94, 136, 101, 143, 104],
  [150, 106, 154, 113, 150, 119], [147, 128, 125, 119, 115, 107],
  [113, 115, 109, 121, 106, 127], [118, 138, 133, 150, 138, 167],
  [146, 181, 146, 186, 137, 190], [128, 195, 124, 185, 121, 177],
  [114, 162, 109, 153, 97, 144], [88, 136, 82, 129, 83, 121],
  [84, 111, 90, 103, 94, 95], [84, 98, 77, 104, 72, 111],
  [66, 119, 59, 124, 54, 117], [48, 112, 53, 103, 61, 96],
  [73, 86, 85, 82, 96, 78],
], 5);

const rearLeg = bezierLoop([82, 130], [
  [86, 140, 92, 144, 99, 151], [91, 166, 82, 176, 77, 185],
  [73, 193, 64, 194, 59, 189], [52, 184, 56, 176, 62, 168],
  [70, 158, 77, 143, 82, 130],
], 7);

function cross(a, b, c) {
  return (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
}

// The walker is concave. Clip ears on its flat cap so the gaps between limbs stay open.
function triangulate(points) {
  const remaining = points.map((_, index) => index);
  const triangles = [];
  while (remaining.length > 3) {
    const ear = remaining.findIndex((b, i) => {
      const a = remaining.at(i - 1);
      const c = remaining[(i + 1) % remaining.length];
      if (cross(points[a], points[b], points[c]) <= 0) return false;
      return remaining.every((j) => j === a || j === b || j === c
        || cross(points[a], points[b], points[j]) < 0
        || cross(points[b], points[c], points[j]) < 0
        || cross(points[c], points[a], points[j]) < 0);
    });
    if (ear < 0) throw new Error('Invalid medal contour');
    triangles.push(remaining.at(ear - 1), remaining[ear], remaining[(ear + 1) % remaining.length]);
    remaining.splice(ear, 1);
  }
  return triangles.concat(remaining);
}

export function createMedalMesh() {
  const vertices = [];
  const indices = [];
  const vertex = (x, y, z, nx, ny, nz, material) => {
    const index = vertices.length / 7;
    vertices.push((x - 100) / 100, (120 - y) / 100, z, nx, ny, nz, material);
    return index;
  };

  function contour(outline) {
    return outline.map(([x, y], i) => {
      const before = outline.at(i - 1);
      const after = outline[(i + 1) % outline.length];
      const dx = after[0] - before[0];
      const dy = after[1] - before[1];
      const length = Math.hypot(dx, dy);
      return [x, y, dy / length, -dx / length];
    });
  }

  function ring(outline, inset, z, radial, nz, material) {
    return outline.map(([x, y, nx, ny]) => vertex(x - nx * inset, y - ny * inset,
      z, nx * radial, -ny * radial, nz, material));
  }

  function join(a, b) {
    for (let i = 0; i < a.length; i += 1) {
      const next = (i + 1) % a.length;
      indices.push(a[i], a[next], b[i], a[next], b[next], b[i]);
    }
  }

  function profile(outline, sections, material) {
    const rings = sections.map(([inset, z, radial, nz]) => ring(outline, inset, z, radial, nz, material));
    for (let i = 1; i < rings.length; i += 1) join(rings[i - 1], rings[i]);
  }

  function crestCap(outline, inset, z, normal, material) {
    const edge = ring(outline, inset, z, 0, normal, material);
    const center = vertex(100, 120, z, 0, 0, normal, material);
    edge.forEach((index, i) => indices.push(center, index, edge[(i + 1) % edge.length]));
  }

  function relief(points, material, inset = 2.1, depth = 0.096, base = 0.126) {
    const outline = contour(points);
    profile(outline, [
      [0.7, base, 0.8, -0.6], [0, base + depth * 0.35, 1, 0],
      [inset * 0.42, base + depth * 0.82, 0.71, 0.71], [inset, base + depth, 0, 1],
    ], material);
    const cap = ring(outline, inset, base + depth, 0, 1, material);
    const inner = outline.map(([x, y, nx, ny]) => [x - nx * inset, y - ny * inset]);
    indices.push(...triangulate(inner).map((index) => cap[index]));
  }

  const outline = contour(crest);
  profile(outline, [
    [6.5, -0.115, 0.35, -0.94], [5.3, -0.153, 0.25, -0.97],
    [2.1, -0.146, 0.65, -0.76], [0, -0.117, 1, 0],
    [0.1, -0.080, 1, 0], [0.65, -0.069, 0.94, -0.35],
    [0.1, -0.057, 0.94, 0.35], [0, 0.049, 1, 0],
    [1.4, 0.085, 0.8, 0.6], [3.5, 0.108, 0.42, 0.91],
    [5.6, 0.114, -0.14, 0.99], [7.2, 0.103, -0.54, 0.84],
  ], METAL);
  crestCap(outline, 6.5, -0.115, -1, BACK);
  profile(outline, [
    [7.2, 0.103, -0.54, 0.84], [9.1, 0.096, -0.43, 0.90],
    [12.5, 0.101, -0.18, 0.98], [15, 0.105, 0, 1],
  ], ENAMEL);
  crestCap(outline, 15, 0.105, 1, ENAMEL);

  relief(rearLeg, FIGURE, 2.25, 0.066);
  relief(walker, FIGURE, 2.4);

  // A shallow ellipsoid meets the enamel at the edge, like the rest of the relief.
  const headBase = 0.104;
  const headDepth = 0.099;
  const headRings = [];
  for (let row = 0; row < 12; row += 1) {
    const lat = row / 12 * Math.PI / 2;
    const radius = Math.cos(lat);
    const rise = Math.sin(lat);
    headRings.push(Array.from({ length: 48 }, (_, i) => {
      const angle = i / 48 * TAU;
      const x = radius * Math.cos(angle);
      const y = radius * Math.sin(angle);
      const nx = x * headDepth / 0.165;
      const ny = (1.4 / 16.5 * x - y) * headDepth / 0.173;
      return vertex(110 + 16.5 * x + 1.4 * y, 57 + 17.3 * y, headBase + headDepth * rise,
        nx, ny, rise, PEARL);
    }));
    if (row > 0) join(headRings[row - 1], headRings[row]);
  }
  const headTip = vertex(110, 57, headBase + headDepth, 0, 0, 1, PEARL);
  headRings.at(-1).forEach((index, i, ring) => indices.push(index, ring[(i + 1) % ring.length], headTip));

  for (const [x, y] of [[43, 66], [163, 67]]) {
    const star = [[0, -12], [2.5, -2.8], [10, 0], [2.5, 2.7], [0, 12], [-2.5, 2.7], [-10, 0], [-2.5, -2.8]];
    const edge = star.map(([dx, dy]) => vertex(x + dx, y + dy, 0.109, dx / 12, -dy / 12, 0.57, FIGURE));
    const point = vertex(x, y, 0.164, 0, 0, 1, FIGURE);
    edge.forEach((index, i) => indices.push(point, index, edge[(i + 1) % edge.length]));
  }

  // The orbital ribbon dips behind the shoulder and rises in front of the rear leg.
  // Its tapered end lives behind the walker, leaving the top of the emblem open.
  let previous;
  for (let i = 0; i <= 112; i += 1) {
    const t = i / 112;
    const angle = -1.05 + t * 5.70;
    const c = Math.cos(angle);
    const s = Math.sin(angle);
    const x = 99 + 76 * c + 8 * s;
    const y = 123 - 29 * c + 24 * s;
    const z = 0.193 + 0.108 * s - 0.070 * Math.exp(-((x - 126) ** 2) / 260) * Math.max(0, s);
    const tx = -76 * s + 8 * c;
    const ty = 29 * s + 24 * c;
    const length = Math.hypot(tx, ty);
    const nx = ty / length;
    const ny = -tx / length;
    const taper = Math.min(1, 0.12 + t * 18, 0.12 + (1 - t) * 16);
    const width = (1.75 + 1.75 * Math.max(0, -c)) * taper;
    const section = Array.from({ length: 10 }, (_, j) => {
      const around = j / 10 * TAU;
      const radial = Math.cos(around);
      const forward = Math.sin(around);
      return vertex(x + width * nx * radial, y + width * ny * radial, z + 0.022 * forward * taper,
        nx * radial, -ny * radial, forward, ORBIT);
    });
    if (previous) join(previous, section);
    previous = section;
  }

  return { vertices: new Float32Array(vertices), indices: new Uint16Array(indices) };
}
