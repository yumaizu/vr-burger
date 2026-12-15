// Browser-compatible JavaScript corresponding to src/burger/BurgerModel.ts.
import * as THREE from 'three';

export const BURGER_DIAMETER_M = 0.15; // 15 cm wide
export const BURGER_RADIUS_M = BURGER_DIAMETER_M / 2; // 0.075 m
export const MAX_BITES = 5; // 4 visible bitten stages + 5th finishes the burger


/**
 * Progressive bite clusters carving from front-right -> front -> left -> back-left.
 * Each bite is a 3-tooth scalloped arc so the bite edge has realistic tooth marks.
 */
const BITE_CLUSTERS = [
  // Bite 1: appetizing first bite on the front-right edge
  [
    {x: 0.056, z: 0.048, r: 0.024},
    {x: 0.070, z: 0.024, r: 0.020},
    {x: 0.036, z: 0.064, r: 0.020},
  ],
  // Bite 2: second bite across front-center
  [
    {x: 0.014, z: 0.058, r: 0.026},
    {x: 0.036, z: 0.045, r: 0.023},
    {x: -0.010, z: 0.062, r: 0.021},
  ],
  // Bite 3: deep third bite on front-left
  [
    {x: -0.036, z: 0.046, r: 0.027},
    {x: -0.056, z: 0.024, r: 0.023},
    {x: -0.014, z: 0.034, r: 0.024},
  ],
  // Bite 4: fourth bite leaving a delicious last morsel on the back-left
  [
    {x: 0.038, z: -0.008, r: 0.030},
    {x: 0.010, z: 0.012, r: 0.026},
    {x: 0.050, z: -0.036, r: 0.024},
  ],
];

function getActiveBiteCircles(biteCount) {
  const circles = [];
  for (let i = 0; i < Math.min(biteCount, BITE_CLUSTERS.length); i++) {
    circles.push(...BITE_CLUSTERS[i]);
  }
  return circles;
}

function distanceToBiteUnion(
  x,
  z,
  bites
) {
  let minD = Infinity;
  for (const b of bites) {
    const d = Math.hypot(x - b.x, z - b.z) - b.r;
    if (d < minD) minD = d;
  }
  return minD;
}


/**
 * Extracts a clean closed 2D polygon from a signed distance function using
 * Marching Squares with saddle disambiguation.
 */
function extractContourFromSdf(sdf) {
  const N = 60;
  const bound = 0.088;
  const step = (bound * 2) / (N - 1);
  const grid = new Float32Array(N * N);

  for (let j = 0; j < N; j++) {
    const z = -bound + j * step;
    for (let i = 0; i < N; i++) {
      const x = -bound + i * step;
      if (i === 0 || i === N - 1 || j === 0 || j === N - 1) {
        grid[j * N + i] = -1;
      } else {
        grid[j * N + i] = sdf(x, z);
      }
    }
  }


  const hKey = (i, j) => `H:${i}:${j}`;
  const vKey = (i, j) => `V:${i}:${j}`;

  const interp = (a, b, va, vb) => {
    const denom = va - vb;
    if (Math.abs(denom) < 1e-8) return (a + b) * 0.5;
    const t = THREE.MathUtils.clamp(va / denom, 0.02, 0.98);
    return a + t * (b - a);
  };

  const segments = [];

  for (let j = 0; j < N - 1; j++) {
    const z0 = -bound + j * step;
    const z1 = z0 + step;
    for (let i = 0; i < N - 1; i++) {
      const x0 = -bound + i * step;
      const x1 = x0 + step;

      const v00 = grid[j * N + i];
      const v10 = grid[j * N + (i + 1)];
      const v11 = grid[(j + 1) * N + (i + 1)];
      const v01 = grid[(j + 1) * N + i];

      const code =
        (v00 > 0 ? 1 : 0) |
        (v10 > 0 ? 2 : 0) |
        (v11 > 0 ? 4 : 0) |
        (v01 > 0 ? 8 : 0);

      if (code === 0 || code === 15) continue;

      const bottomPos = () => new THREE.Vector2(interp(x0, x1, v00, v10), z0);
      const rightPos = () => new THREE.Vector2(x1, interp(z0, z1, v10, v11));
      const topPos = () => new THREE.Vector2(interp(x0, x1, v01, v11), z1);
      const leftPos = () => new THREE.Vector2(x0, interp(z0, z1, v00, v01));

      const edgeInfo = (
        name
      ) => {
        switch (name) {
          case 'B':
            return {key: hKey(i, j), pos: bottomPos()};
          case 'R':
            return {key: vKey(i + 1, j), pos: rightPos()};
          case 'T':
            return {key: hKey(i, j + 1), pos: topPos()};
          case 'L':
            return {key: vKey(i, j), pos: leftPos()};
        }
      };

      const pushPair = (a, b) => {
        const ea = edgeInfo(a);
        const eb = edgeInfo(b);
        segments.push({
          fromKey: ea.key,
          toKey: eb.key,
          fromPos: ea.pos,
          toPos: eb.pos,
        });
      };

      switch (code) {
        case 1:
          pushPair('L', 'B');
          break;
        case 2:
          pushPair('B', 'R');
          break;
        case 3:
          pushPair('L', 'R');
          break;
        case 4:
          pushPair('R', 'T');
          break;
        case 5: {
          const vc = sdf(x0 + step * 0.5, z0 + step * 0.5);
          if (vc > 0) {
            pushPair('L', 'T');
            pushPair('R', 'B');
          } else {
            pushPair('L', 'B');
            pushPair('R', 'T');
          }
          break;
        }
        case 6:
          pushPair('B', 'T');
          break;
        case 7:
          pushPair('L', 'T');
          break;
        case 8:
          pushPair('T', 'L');
          break;
        case 9:
          pushPair('T', 'B');
          break;
        case 10: {
          const vc = sdf(x0 + step * 0.5, z0 + step * 0.5);
          if (vc > 0) {
            pushPair('B', 'L');
            pushPair('T', 'R');
          } else {
            pushPair('B', 'R');
            pushPair('T', 'L');
          }
          break;
        }
        case 11:
          pushPair('T', 'R');
          break;
        case 12:
          pushPair('R', 'L');
          break;
        case 13:
          pushPair('R', 'B');
          break;
        case 14:
          pushPair('B', 'L');
          break;
      }
    }
  }

  const nextByStart = new Map();
  for (const seg of segments) {
    const list = nextByStart.get(seg.fromKey);
    if (list) list.push(seg);
    else nextByStart.set(seg.fromKey, [seg]);
  }

  const used = new Set();
  const loops = [];

  for (const seg of segments) {
    if (used.has(seg)) continue;
    const loop = [];
    let current = seg;
    let safety = 0;

    while (current && !used.has(current) && safety < 2000) {
      used.add(current);
      loop.push(current.fromPos);
      const candidates = nextByStart.get(current.toKey) ?? [];
      current = candidates.find((c) => !used.has(c));
      safety++;
    }

    if (loop.length >= 6) {
      loops.push(loop);
    }
  }

  if (loops.length === 0) return [];

  // Pick the largest loop by polygon area.
  let bestLoop = loops[0];
  let bestArea = Math.abs(THREE.ShapeUtils.area(bestLoop));
  for (let i = 1; i < loops.length; i++) {
    const a = Math.abs(THREE.ShapeUtils.area(loops[i]));
    if (a > bestArea) {
      bestArea = a;
      bestLoop = loops[i];
    }
  }

  // Filter overly close vertices so ExtrudeGeometry triangulation is clean.
  const cleaned = [];
  for (const p of bestLoop) {
    if (
      cleaned.length === 0 ||
      cleaned[cleaned.length - 1].distanceToSquared(p) > 0.0009 * 0.0009
    ) {
      cleaned.push(p);
    }
  }
  if (
    cleaned.length > 2 &&
    cleaned[0].distanceToSquared(cleaned[cleaned.length - 1]) < 0.0009 * 0.0009
  ) {
    cleaned.pop();
  }

  if (THREE.ShapeUtils.isClockWise(cleaned)) {
    cleaned.reverse();
  }

  return cleaned;
}

function shapeFromContour(points) {
  if (points.length < 3) return null;
  const shape = new THREE.Shape();
  shape.moveTo(points[0].x, -points[0].y);
  for (let i = 1; i < points.length; i++) {
    shape.lineTo(points[i].x, -points[i].y);
  }
  shape.closePath();
  return shape;
}

/**
 * Applies vertex colors distinguishing outer toasted/seared crust from freshly bitten interior.
 */
function applyBiteVertexColors(
  geometry,
  outerHex,
  innerHex,
  bites,
  extraTopTintHex
) {
  const pos = geometry.attributes.position;
  const colors = new Float32Array(pos.count * 3);
  const outer = new THREE.Color(outerHex);
  const inner = new THREE.Color(innerHex);
  const topTint =
    extraTopTintHex !== undefined ? new THREE.Color(extraTopTintHex) : null;
  const tmp = new THREE.Color();

  geometry.computeBoundingBox();
  const yMin = geometry.boundingBox?.min.y ?? 0;
  const yMax = geometry.boundingBox?.max.y ?? 0.02;
  const ySpan = Math.max(0.001, yMax - yMin);

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const y = pos.getY(i);
    const z = pos.getZ(i);

    tmp.copy(outer);
    if (topTint) {
      const yFrac = THREE.MathUtils.clamp((y - yMin) / ySpan, 0, 1);
      if (yFrac > 0.45) {
        tmp.lerp(topTint, (yFrac - 0.45) / 0.55);
      }
    }

    if (bites.length > 0) {
      const dBite = distanceToBiteUnion(x, z, bites);
      if (dBite < 0.0075) {
        const blend = THREE.MathUtils.clamp(1 - dBite / 0.0075, 0, 1);
        tmp.lerp(inner, blend);
      }
    }

    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }

  geometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
}

function buildExtrudedLayer(
  sdf,
  depth,
  bevelSize,
  bevelThickness,
  bevelSegments = 4
) {
  const contour = extractContourFromSdf(sdf);
  const shape = shapeFromContour(contour);
  if (!shape) return null;

  const geo = new THREE.ExtrudeGeometry(shape, {
    depth,
    bevelEnabled: bevelSize > 0 && bevelThickness > 0,
    bevelSize,
    bevelThickness,
    bevelSegments,
    curveSegments: 1,
  });
  // Rotate so shape (x, y) lies on XZ plane and extrusion goes up along +Y.
  geo.rotateX(-Math.PI / 2);
  geo.computeVertexNormals();
  return geo;
}

function sdRoundedBox(
  x,
  z,
  halfW,
  halfH,
  r
) {
  const qx = Math.abs(x) - halfW + r;
  const qz = Math.abs(z) - halfH + r;
  const out = Math.hypot(Math.max(qx, 0), Math.max(qz, 0));
  const inside = Math.min(Math.max(qx, qz), 0);
  return r - (out + inside);
}

function makeBittenSdf(baseSdf, bites) {
  if (bites.length === 0) return baseSdf;
  return (x, z) => {
    const base = baseSdf(x, z);
    const biteDist = distanceToBiteUnion(x, z, bites);
    // Inside when base > 0 AND outside all bite circles (biteDist > 0)
    return Math.min(base, biteDist);
  };
}

/**
 * Generates deterministic sesame seed positions on the top bun dome.
 */
function createSesameSeedOffsets() {
  const seeds = [];
  const rings = [
    {r: 0.016, count: 5, offset: 0.2},
    {r: 0.034, count: 11, offset: 0.5},
    {r: 0.052, count: 16, offset: 0.1},
  ];
  for (const ring of rings) {
    for (let i = 0; i < ring.count; i++) {
      const a = (i / ring.count) * Math.PI * 2 + ring.offset;
      const jitterR = ring.r + Math.sin(i * 3.7 + ring.r * 50) * 0.003;
      const jitterA = a + Math.cos(i * 2.3) * 0.12;
      seeds.push({
        x: Math.cos(jitterA) * jitterR,
        z: Math.sin(jitterA) * jitterR,
        rotY: jitterA + 0.7,
        scale: 0.9 + ((i % 3) - 1) * 0.12,
      });
    }
  }
  return seeds;
}

const SESAME_SEEDS = createSesameSeedOffsets();

/**
 * Builds and manages the 15 cm wide multi-stage bitten hamburger and its crumb particle bursts.
 */
export class BurgerModel extends THREE.Group {
  stageGroups = [];
  geometriesToDispose = [];
  materialsToDispose = [];

  crumbMesh;
  crumbData = [];
  crumbDummy = new THREE.Object3D();

  currentBites = 0;

  constructor() {
    super();
    this.name = 'Floating Hamburger';

    const bunMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.72,
      metalness: 0.02,
    });
    const pattyMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.85,
      metalness: 0.04,
    });
    const cheeseMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.28,
      metalness: 0.05,
    });
    const lettuceMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.5,
      metalness: 0.02,
    });
    const tomatoMat = new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.22,
      metalness: 0.04,
    });
    const sesameMat = new THREE.MeshStandardMaterial({
      color: 0xfff2cc,
      roughness: 0.55,
      metalness: 0.0,
    });

    this.materialsToDispose.push(
      bunMat,
      pattyMat,
      cheeseMat,
      lettuceMat,
      tomatoMat,
      sesameMat
    );

    const sesameGeo = new THREE.SphereGeometry(0.0022, 8, 6);
    sesameGeo.scale(1.65, 0.52, 0.88);
    this.geometriesToDispose.push(sesameGeo);

    // Pre-build all 5 visual stages (0..4) for instant zero-hitch bite transitions in VR.
    for (let stage = 0; stage < MAX_BITES; stage++) {
      const group = this.buildStageGroup(stage, {
        bunMat,
        pattyMat,
        cheeseMat,
        lettuceMat,
        tomatoMat,
        sesameMat,
        sesameGeo,
      });
      group.visible = stage === 0;
      this.setPointerEventsNone(group);
      this.stageGroups.push(group);
      this.add(group);
    }

    // Crumb burst particles (instanced for high performance on Quest 3)
    const crumbGeo = new THREE.DodecahedronGeometry(0.0048, 0);
    const crumbMat = new THREE.MeshStandardMaterial({
      roughness: 0.7,
      metalness: 0.0,
    });
    this.geometriesToDispose.push(crumbGeo);
    this.materialsToDispose.push(crumbMat);

    const crumbCount = 24;
    this.crumbMesh = new THREE.InstancedMesh(crumbGeo, crumbMat, crumbCount);
    this.crumbMesh.frustumCulled = false;
    this.crumbMesh.xb = {pointerEvents: 'none'};

    const palette = [
      new THREE.Color(0xe39b48), // bun crumb
      new THREE.Color(0xf3dfb8), // inner bread
      new THREE.Color(0x55291a), // patty
      new THREE.Color(0xffbe26), // cheddar
      new THREE.Color(0x5ec232), // lettuce
    ];
    for (let i = 0; i < crumbCount; i++) {
      this.crumbDummy.scale.setScalar(0);
      this.crumbDummy.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this.crumbDummy.matrix);
      this.crumbMesh.setColorAt(i, palette[i % palette.length]);
      this.crumbData.push({
        active: false,
        pos: new THREE.Vector3(),
        vel: new THREE.Vector3(),
        rot: new THREE.Euler(),
        rotVel: new THREE.Vector3(),
        life: 0,
        maxLife: 0.7,
        scale: 1,
      });
    }
    this.crumbMesh.instanceMatrix.needsUpdate = true;
    if (this.crumbMesh.instanceColor) {
      this.crumbMesh.instanceColor.needsUpdate = true;
    }
    this.add(this.crumbMesh);
  }

  setPointerEventsNone(root) {
    root.xb = {...root.xb, pointerEvents: 'none'};
    for (const child of root.children) {
      this.setPointerEventsNone(child);
    }
  }

  buildStageGroup(
    biteCount,
    mats
  ) {
    const group = new THREE.Group();
    const bites = getActiveBiteCircles(biteCount);

    // 1. Bottom Bun (radius 0.072m -> 14.4cm, bottom at y = -0.044m)
    const bottomBunSdf = makeBittenSdf(
      (x, z) => 0.071 - Math.hypot(x, z),
      bites
    );
    const bottomGeo = buildExtrudedLayer(bottomBunSdf, 0.011, 0.005, 0.005, 4);
    if (bottomGeo) {
      applyBiteVertexColors(bottomGeo, 0xd4853b, 0xf4e1bc, bites, 0xe7ad64);
      const bottomMesh = new THREE.Mesh(bottomGeo, mats.bunMat);
      bottomMesh.position.y = -0.041;
      group.add(bottomMesh);
      this.geometriesToDispose.push(bottomGeo);
    }

    // 2. Seared Beef Patty (full 0.075m radius -> exact 15 cm wide!)
    const pattyBaseSdf = (x, z) => {
      const a = Math.atan2(z, x);
      const wobble = 0.0018 * Math.sin(a * 7 + 0.5);
      return BURGER_RADIUS_M + wobble - Math.hypot(x, z);
    };
    const pattyGeo = buildExtrudedLayer(
      makeBittenSdf(pattyBaseSdf, bites),
      0.014,
      0.005,
      0.005,
      4
    );
    if (pattyGeo) {
      applyBiteVertexColors(pattyGeo, 0x452014, 0x743624, bites);
      const pattyMesh = new THREE.Mesh(pattyGeo, mats.pattyMat);
      pattyMesh.position.y = -0.024;
      group.add(pattyMesh);
      this.geometriesToDispose.push(pattyGeo);
    }

    // 3. Melted Cheddar Cheese Slice (rounded square rotated 24 deg, overhanging corners droop!)
    const cosC = Math.cos(0.42);
    const sinC = Math.sin(0.42);
    const cheeseBaseSdf = (x, z) => {
      const rx = x * cosC - z * sinC;
      const rz = x * sinC + z * cosC;
      return sdRoundedBox(rx, rz, 0.068, 0.068, 0.008);
    };
    const cheeseGeo = buildExtrudedLayer(
      makeBittenSdf(cheeseBaseSdf, bites),
      0.004,
      0.002,
      0.002,
      3
    );
    if (cheeseGeo) {
      // Drape overhanging cheese corners gently downward
      const pos = cheeseGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        if (r > 0.064) {
          const drop = (r - 0.064) * 0.45;
          pos.setY(i, y - drop);
        }
      }
      cheeseGeo.computeVertexNormals();
      applyBiteVertexColors(cheeseGeo, 0xffb414, 0xffd54f, bites);
      const cheeseMesh = new THREE.Mesh(cheeseGeo, mats.cheeseMat);
      cheeseMesh.position.y = -0.006;
      group.add(cheeseMesh);
      this.geometriesToDispose.push(cheeseGeo);
    }

    // 4. Crisp Ruffled Lettuce Leaf (organic wavy perimeter + vertical ruffles)
    const lettuceBaseSdf = (x, z) => {
      const a = Math.atan2(z, x);
      const ruffle =
        0.0055 * Math.sin(a * 9 + 0.3) + 0.0025 * Math.cos(a * 5);
      return 0.072 + ruffle - Math.hypot(x, z);
    };
    const lettuceGeo = buildExtrudedLayer(
      makeBittenSdf(lettuceBaseSdf, bites),
      0.0035,
      0.002,
      0.002,
      2
    );
    if (lettuceGeo) {
      const pos = lettuceGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const r = Math.hypot(x, z);
        const a = Math.atan2(z, x);
        const wave = Math.sin(a * 9) * 0.0032 * THREE.MathUtils.clamp(r / 0.072, 0, 1);
        pos.setY(i, y + wave);
      }
      lettuceGeo.computeVertexNormals();
      applyBiteVertexColors(lettuceGeo, 0x4eb428, 0xa8e26c, bites);
      const lettuceMesh = new THREE.Mesh(lettuceGeo, mats.lettuceMat);
      lettuceMesh.position.y = 0.002;
      group.add(lettuceMesh);
      this.geometriesToDispose.push(lettuceGeo);
    }

    // 5. Twin Tomato Slices
    const tomatoOffsets = [
      {ox: -0.022, oz: -0.012},
      {ox: 0.022, oz: 0.016},
    ];
    for (const {ox, oz} of tomatoOffsets) {
      const tomatoBaseSdf = (x, z) =>
        0.041 - Math.hypot(x - ox, z - oz);
      const tomatoGeo = buildExtrudedLayer(
        makeBittenSdf(tomatoBaseSdf, bites),
        0.0045,
        0.0018,
        0.0018,
        2
      );
      if (tomatoGeo) {
        applyBiteVertexColors(tomatoGeo, 0xd62419, 0xf25c49, bites);
        const tomatoMesh = new THREE.Mesh(tomatoGeo, mats.tomatoMat);
        tomatoMesh.position.y = 0.008;
        group.add(tomatoMesh);
        this.geometriesToDispose.push(tomatoGeo);
      }
    }

    // 6. Domed Top Bun + Sesame Seeds
    const topBunSdf = makeBittenSdf(
      (x, z) => 0.072 - Math.hypot(x, z),
      bites
    );
    const topGeo = buildExtrudedLayer(topBunSdf, 0.012, 0.005, 0.005, 5);
    if (topGeo) {
      topGeo.computeBoundingBox();
      const yMin = topGeo.boundingBox?.min.y ?? -0.005;
      const yMax = topGeo.boundingBox?.max.y ?? 0.017;
      const ySpan = Math.max(0.001, yMax - yMin);

      const pos = topGeo.attributes.position;
      for (let i = 0; i < pos.count; i++) {
        const x = pos.getX(i);
        const y = pos.getY(i);
        const z = pos.getZ(i);
        const yNorm = THREE.MathUtils.clamp((y - yMin) / ySpan, 0, 1);
        const rNorm = Math.min(1, Math.hypot(x, z) / 0.074);
        // Smooth dome rise across upper portion of bun
        const dome = 0.021 * Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.72);
        const domeWeight = Math.max(0, (yNorm - 0.32) / 0.68);
        pos.setY(i, y + dome * domeWeight);
      }
      topGeo.computeVertexNormals();
      applyBiteVertexColors(topGeo, 0xd88332, 0xf5e2bd, bites, 0xc76d22);

      const topMesh = new THREE.Mesh(topGeo, mats.bunMat);
      topMesh.position.y = 0.016;
      group.add(topMesh);
      this.geometriesToDispose.push(topGeo);

      // Sesame seeds only on remaining unbitten top surface
      const activeSeeds = SESAME_SEEDS.filter((seed) => {
        if (bites.length === 0) return true;
        return distanceToBiteUnion(seed.x, seed.z, bites) > 0.004;
      });
      if (activeSeeds.length > 0) {
        const seedInstances = new THREE.InstancedMesh(
          mats.sesameGeo,
          mats.sesameMat,
          activeSeeds.length
        );
        const dummy = new THREE.Object3D();
        activeSeeds.forEach((seed, idx) => {
          const rNorm = Math.min(1, Math.hypot(seed.x, seed.z) / 0.074);
          const dome = 0.021 * Math.pow(Math.max(0, 1 - rNorm * rNorm), 0.72);
          const bunTopY = 0.016 + 0.017 + dome;
          // Tilt slightly outward along dome normal
          const slopeAngle = rNorm * 0.45;
          const radialAngle = Math.atan2(seed.z, seed.x);
          dummy.position.set(seed.x, bunTopY + 0.0005, seed.z);
          dummy.rotation.set(
            Math.sin(radialAngle) * slopeAngle,
            seed.rotY,
            -Math.cos(radialAngle) * slopeAngle
          );
          dummy.scale.setScalar(seed.scale);
          dummy.updateMatrix();
          seedInstances.setMatrixAt(idx, dummy.matrix);
        });
        seedInstances.instanceMatrix.needsUpdate = true;
        seedInstances.computeBoundingSphere();
        group.add(seedInstances);
      }
    }

    return group;
  }

  setBiteCount(bites) {
    this.currentBites = THREE.MathUtils.clamp(bites, 0, MAX_BITES);
    for (let i = 0; i < this.stageGroups.length; i++) {
      this.stageGroups[i].visible = i === this.currentBites;
    }
  }

  getBiteCount() {
    return this.currentBites;
  }

  /**
   * Triggers a particle burst of crumbs from the current bite location or touch point.
   */
  spawnCrumbs(localImpactPoint, count = 12) {
    const origin = localImpactPoint ?? new THREE.Vector3(0.02, 0.0, 0.05);
    let spawned = 0;

    for (let i = 0; i < this.crumbData.length && spawned < count; i++) {
      const c = this.crumbData[i];
      if (c.active) continue;

      c.active = true;
      c.life = 0;
      c.maxLife = 0.48 + Math.random() * 0.35;
      c.scale = 0.75 + Math.random() * 0.75;
      c.pos.copy(origin).add(
        new THREE.Vector3(
          (Math.random() - 0.5) * 0.035,
          (Math.random() - 0.5) * 0.025,
          (Math.random() - 0.5) * 0.035
        )
      );
      c.vel.set(
        (Math.random() - 0.5) * 0.28 + origin.x * 1.4,
        0.12 + Math.random() * 0.24,
        (Math.random() - 0.5) * 0.28 + origin.z * 1.4
      );
      c.rot.set(
        Math.random() * Math.PI,
        Math.random() * Math.PI,
        Math.random() * Math.PI
      );
      c.rotVel.set(
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12,
        (Math.random() - 0.5) * 12
      );
      spawned++;
    }
  }

  updateParticles(dt) {
    let anyChanged = false;

    for (let i = 0; i < this.crumbData.length; i++) {
      const c = this.crumbData[i];
      if (!c.active) continue;

      anyChanged = true;
      c.life += dt;
      if (c.life >= c.maxLife) {
        c.active = false;
        this.crumbDummy.scale.setScalar(0);
        this.crumbDummy.updateMatrix();
        this.crumbMesh.setMatrixAt(i, this.crumbDummy.matrix);
        continue;
      }

      c.vel.y -= 1.35 * dt;
      c.pos.addScaledVector(c.vel, dt);
      c.rot.x += c.rotVel.x * dt;
      c.rot.y += c.rotVel.y * dt;
      c.rot.z += c.rotVel.z * dt;

      const t = c.life / c.maxLife;
      const scale = c.scale * (1 - t * t);

      this.crumbDummy.position.copy(c.pos);
      this.crumbDummy.rotation.copy(c.rot);
      this.crumbDummy.scale.setScalar(Math.max(0.001, scale));
      this.crumbDummy.updateMatrix();
      this.crumbMesh.setMatrixAt(i, this.crumbDummy.matrix);
    }

    if (anyChanged) {
      this.crumbMesh.instanceMatrix.needsUpdate = true;
    }
  }

  dispose() {
    this.crumbMesh.dispose();
    for (const geo of this.geometriesToDispose) {
      geo.dispose();
    }
    for (const mat of this.materialsToDispose) {
      mat.dispose();
    }
    this.geometriesToDispose = [];
    this.materialsToDispose = [];
  }
}
