import * as THREE from "three";
import { computeParapetSegments, WALL_THICKNESS } from "./physics";
import type { TextureLibrary } from "./textures";
import type {
  BridgeSpec,
  BuildingSpec,
  DropType,
  DropZoneSpec,
  MapDefinition,
  RampSpec,
  SurfaceKind,
  Team,
} from "./types";

export interface BuiltDropZone {
  spec: DropZoneSpec;
  group: THREE.Group;
  box: THREE.Mesh;
  ring: THREE.Mesh;
  active: boolean;
  respawnTimer: number;
  baseY: number;
}

export interface BuiltFlag {
  team: Team;
  homePos: THREE.Vector3;
  baseGroup: THREE.Group;
  poleGroup: THREE.Group;
  cloth: THREE.Mesh;
  clothBaseZ: Float32Array;
  baseRing: THREE.Mesh;
  state: "home" | "carried" | "dropped";
  droppedPos: THREE.Vector3;
}

export interface BuiltBush {
  mesh: THREE.Group;
  x: number;
  z: number;
  y: number;
  rustle: number;
  baseScale: number;
}

export interface BuiltMap {
  root: THREE.Group;
  clouds: Array<{ mesh: THREE.Group; speed: number; wrap: number }>;
  dropZones: BuiltDropZone[];
  flags: Record<Team, BuiltFlag>;
  bushes: BuiltBush[];
  windowMat: THREE.MeshStandardMaterial;
  lampBulbMat: THREE.MeshStandardMaterial;
  lampConeMat: THREE.MeshBasicMaterial;
  billboardMats: THREE.MeshStandardMaterial[];
  cloudMat: THREE.MeshLambertMaterial;
  valleyMat: THREE.MeshLambertMaterial;
  ownedTextures: THREE.Texture[];
  dispose: () => void;
}

const DROP_COLORS: Record<DropType, number> = {
  repair: 0x4ade80,
  armor: 0x38bdf8,
  damage: 0xf87171,
  nitro: 0xfacc15,
  gold: 0xfbbf24,
};

function makeRampGroup(
  r: RampSpec,
  textures: TextureLibrary,
  wallMat: THREE.MeshStandardMaterial,
  curbMat: THREE.MeshStandardMaterial
): THREE.Group {
  const g = new THREE.Group();
  const h = r.yHigh - r.yLow;
  const isZ = r.dir === "+z" || r.dir === "-z";
  const W = isZ ? r.w : r.d;
  const L = isZ ? r.d : r.w;
  const hw = W / 2;
  const hl = L / 2;

  // Canonical sloped deck rising toward +Z
  const topGeo = new THREE.BufferGeometry();
  const topVerts = new Float32Array([
    -hw, 0.015, -hl,
    -hw, h, hl,
    hw, h, hl,

    -hw, 0.015, -hl,
    hw, h, hl,
    hw, 0.015, -hl,
  ]);
  const topUvs = new Float32Array([
    0, 0,
    0, 1,
    1, 1,

    0, 0,
    1, 1,
    1, 0,
  ]);
  topGeo.setAttribute("position", new THREE.BufferAttribute(topVerts, 3));
  topGeo.setAttribute("uv", new THREE.BufferAttribute(topUvs, 2));
  topGeo.computeVertexNormals();

  const topMat = new THREE.MeshStandardMaterial({
    map: textures.rampSurface(),
    roughness: 0.84,
    metalness: 0.05,
  });
  const topMesh = new THREE.Mesh(topGeo, topMat);
  topMesh.receiveShadow = true;
  topMesh.castShadow = true;
  g.add(topMesh);

  // Solid triangular side cheeks & rear closing face
  const sideGeo = new THREE.BufferGeometry();
  const sideVerts = new Float32Array([
    // Left cheek (-X)
    -hw, 0, -hl,
    -hw, 0, hl,
    -hw, h, hl,
    // Right cheek (+X)
    hw, 0, -hl,
    hw, h, hl,
    hw, 0, hl,
    // Back vertical face (+Z)
    -hw, 0, hl,
    hw, 0, hl,
    hw, h, hl,
    -hw, 0, hl,
    hw, h, hl,
    -hw, h, hl,
  ]);
  const sideUvs = new Float32Array([
    0, 0, L / 5, 0, L / 5, 1,
    0, 0, L / 5, 1, L / 5, 0,
    0, 0, W / 5, 0, W / 5, 1,
    0, 0, W / 5, 1, 0, 1,
  ]);
  sideGeo.setAttribute("position", new THREE.BufferAttribute(sideVerts, 3));
  sideGeo.setAttribute("uv", new THREE.BufferAttribute(sideUvs, 2));
  sideGeo.computeVertexNormals();

  const sideMesh = new THREE.Mesh(sideGeo, wallMat);
  sideMesh.castShadow = true;
  sideMesh.receiveShadow = true;
  g.add(sideMesh);

  // Raised sloped concrete side curbs
  if (r.sideCurbs) {
    const slopeLen = Math.hypot(L, h);
    const slopeAngle = Math.atan2(h, L);
    const curbGeo = new THREE.BoxGeometry(0.28, 0.28, slopeLen - 0.1);
    for (const sx of [-1, 1]) {
      const curb = new THREE.Mesh(curbGeo, curbMat);
      curb.position.set(sx * (hw - 0.14), h / 2 + 0.1, 0);
      curb.rotation.x = -slopeAngle;
      curb.castShadow = true;
      curb.receiveShadow = true;
      g.add(curb);
    }
  }

  g.position.set(r.x, r.yLow, r.z);
  if (r.dir === "+z") g.rotation.y = 0;
  else if (r.dir === "-z") g.rotation.y = Math.PI;
  else if (r.dir === "+x") g.rotation.y = Math.PI / 2;
  else g.rotation.y = -Math.PI / 2;

  return g;
}

function makeBuildingGroup(
  b: BuildingSpec,
  textures: TextureLibrary,
  windowMat: THREE.MeshStandardMaterial,
  roofMat: THREE.MeshStandardMaterial,
  trimMat: THREE.MeshStandardMaterial,
  ownedTextures: THREE.Texture[]
): THREE.Group {
  const g = new THREE.Group();
  const baseWallTex =
    b.style === "brick"
      ? textures.brickWall()
      : textures.stuccoWall(b.style === "industrial");

  const texX = textures.cloneRepeat(baseWallTex, Math.max(1, b.w / 4.2), 1);
  const texZ = textures.cloneRepeat(baseWallTex, Math.max(1, b.d / 4.2), 1);
  ownedTextures.push(texX, texZ);

  const matX = new THREE.MeshStandardMaterial({ map: texX, roughness: 0.88, metalness: 0.04 });
  const matZ = new THREE.MeshStandardMaterial({ map: texZ, roughness: 0.88, metalness: 0.04 });

  // Main building body (slightly inset vertically so parapet caps cleanly)
  const bodyH = b.height - 0.35;
  const bodyGeo = new THREE.BoxGeometry(b.w, bodyH, b.d);
  const body = new THREE.Mesh(bodyGeo, [matZ, matZ, roofMat, matX, matX, matX]);
  body.position.y = bodyH / 2;
  body.castShadow = true;
  body.receiveShadow = true;
  g.add(body);

  // Roof parapet rim (4 crisp strips)
  const pt = 0.34;
  const ph = 0.42;
  const py = bodyH + ph / 2 - 0.04;
  const pN = new THREE.Mesh(new THREE.BoxGeometry(b.w + 0.16, ph, pt), trimMat);
  pN.position.set(0, py, -b.d / 2 + pt / 2 - 0.04);
  const pS = pN.clone();
  pS.position.z = b.d / 2 - pt / 2 + 0.04;
  const pW = new THREE.Mesh(new THREE.BoxGeometry(pt, ph, b.d - pt * 1.4), trimMat);
  pW.position.set(-b.w / 2 + pt / 2 - 0.04, py, 0);
  const pE = pW.clone();
  pE.position.x = b.w / 2 - pt / 2 + 0.04;
  for (const pm of [pN, pS, pW, pE]) {
    pm.castShadow = true;
    pm.receiveShadow = true;
    g.add(pm);
  }

  // Recessed industrial windows
  if (b.windows && b.height >= 3.0) {
    const winW = 1.45;
    const winH = 1.2;
    const winGeo = new THREE.PlaneGeometry(winW, winH);
    const sillGeo = new THREE.BoxGeometry(winW + 0.18, 0.12, 0.16);
    const wy = b.height * 0.62;

    const placeRow = (
      span: number,
      offset: number,
      rotY: number,
      axis: "x" | "z"
    ) => {
      const count = Math.max(1, Math.floor((span - 1.2) / 2.6));
      const spacing = span / (count + 0.4);
      for (let i = 0; i < count; i++) {
        const u = (i - (count - 1) / 2) * spacing;
        const win = new THREE.Mesh(winGeo, windowMat);
        const sill = new THREE.Mesh(sillGeo, trimMat);
        if (axis === "z") {
          win.position.set(u, wy, offset);
          sill.position.set(u, wy - winH / 2 - 0.04, offset);
        } else {
          win.position.set(offset, wy, u);
          sill.position.set(offset, wy - winH / 2 - 0.04, u);
        }
        win.rotation.y = rotY;
        sill.rotation.y = rotY;
        g.add(win, sill);
      }
    };

    placeRow(b.w, b.d / 2 + 0.03, 0, "z");
    placeRow(b.w, -b.d / 2 - 0.03, Math.PI, "z");
    placeRow(b.d, b.w / 2 + 0.03, Math.PI / 2, "x");
    placeRow(b.d, -b.w / 2 - 0.03, -Math.PI / 2, "x");
  }

  // Rooftop HVAC & industrial details
  if (b.roofProps) {
    const metalMat = new THREE.MeshStandardMaterial({
      color: 0x8d959e,
      roughness: 0.55,
      metalness: 0.45,
    });
    const darkMat = new THREE.MeshStandardMaterial({
      color: 0x2c3238,
      roughness: 0.7,
      metalness: 0.3,
    });

    const hvacW = Math.min(2.1, b.w * 0.32);
    const hvacD = Math.min(1.5, b.d * 0.28);
    const hvac = new THREE.Mesh(new THREE.BoxGeometry(hvacW, 0.78, hvacD), metalMat);
    hvac.position.set(-b.w * 0.18, bodyH + 0.39, -b.d * 0.16);
    hvac.castShadow = true;
    g.add(hvac);

    const grille = new THREE.Mesh(new THREE.BoxGeometry(hvacW * 0.72, 0.08, hvacD * 0.72), darkMat);
    grille.position.set(-b.w * 0.18, bodyH + 0.8, -b.d * 0.16);
    g.add(grille);

    if (b.w >= 6.5 || b.d >= 6.5) {
      const box2 = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.52, 1.4), trimMat);
      box2.position.set(b.w * 0.2, bodyH + 0.26, b.d * 0.18);
      box2.castShadow = true;
      g.add(box2);

      // Slender antenna mast
      const mast = new THREE.Mesh(new THREE.CylinderGeometry(0.04, 0.06, 2.2, 6), darkMat);
      mast.position.set(b.w * 0.28, bodyH + 1.1, -b.d * 0.24);
      g.add(mast);
    }
  }

  // Optional team sector sign (A / B)
  if (b.sign) {
    const sc = document.createElement("canvas");
    sc.width = 128;
    sc.height = 128;
    const sctx = sc.getContext("2d")!;
    sctx.fillStyle = b.sign.color ?? "#3b82f6";
    sctx.fillRect(0, 0, 128, 128);
    sctx.strokeStyle = "#f8fafc";
    sctx.lineWidth = 8;
    sctx.strokeRect(8, 8, 112, 112);
    sctx.fillStyle = "#ffffff";
    sctx.font = "700 84px 'Chakra Petch', sans-serif";
    sctx.textAlign = "center";
    sctx.textBaseline = "middle";
    sctx.fillText(b.sign.text, 64, 68);
    const stex = new THREE.CanvasTexture(sc);
    stex.colorSpace = THREE.SRGBColorSpace;
    ownedTextures.push(stex);

    const signMesh = new THREE.Mesh(
      new THREE.PlaneGeometry(1.9, 1.9),
      new THREE.MeshStandardMaterial({ map: stex, roughness: 0.45 })
    );
    const sy = b.height * 0.58;
    if (b.sign.side === "e") {
      signMesh.position.set(b.w / 2 + 0.08, sy, 0);
      signMesh.rotation.y = Math.PI / 2;
    } else if (b.sign.side === "w") {
      signMesh.position.set(-b.w / 2 - 0.08, sy, 0);
      signMesh.rotation.y = -Math.PI / 2;
    } else if (b.sign.side === "s") {
      signMesh.position.set(0, sy, b.d / 2 + 0.08);
    } else {
      signMesh.position.set(0, sy, -b.d / 2 - 0.08);
      signMesh.rotation.y = Math.PI;
    }
    g.add(signMesh);
  }

  g.position.set(b.x, b.yBottom, b.z);
  return g;
}

function makeBridgeGroup(
  b: BridgeSpec,
  textures: TextureLibrary,
  ownedTextures: THREE.Texture[]
): THREE.Group {
  const g = new THREE.Group();
  const thick = b.thickness ?? 0.5;
  const deckTex = textures.cloneRepeat(textures.steelDeck(), b.w / 3.5, b.d / 3.5);
  ownedTextures.push(deckTex);

  const deckMat = new THREE.MeshStandardMaterial({
    map: deckTex,
    roughness: 0.58,
    metalness: 0.42,
  });
  const girderMat = new THREE.MeshStandardMaterial({
    color: 0x3b4a59,
    roughness: 0.52,
    metalness: 0.55,
  });
  const accentMat = new THREE.MeshStandardMaterial({
    color: 0xd9a426,
    roughness: 0.5,
    metalness: 0.2,
  });

  // Deck slab
  const deck = new THREE.Mesh(new THREE.BoxGeometry(b.w, thick, b.d), [
    girderMat,
    girderMat,
    deckMat,
    girderMat,
    girderMat,
    girderMat,
  ]);
  deck.position.y = -thick / 2;
  deck.castShadow = true;
  deck.receiveShadow = true;
  g.add(deck);

  // Side railings & optional riveted diagonal steel trusses
  const span = b.axis === "z" ? b.d : b.w;
  const halfW = (b.axis === "z" ? b.w : b.d) / 2;
  const railH = b.truss ? 2.15 : 0.98;
  const bays = Math.max(2, Math.round(span / 4.4));
  const bayLen = span / bays;

  for (const side of [-1, 1]) {
    const railGroup = new THREE.Group();
    const xPos = side * (halfW - 0.16);

    // Top chord beam
    const topBeam = new THREE.Mesh(new THREE.BoxGeometry(0.24, 0.22, span), girderMat);
    topBeam.position.set(xPos, railH, 0);
    topBeam.castShadow = true;
    railGroup.add(topBeam);

    // Mid handrail (when truss)
    if (b.truss) {
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, span), accentMat);
      midBeam.position.set(xPos, 0.88, 0);
      railGroup.add(midBeam);
    } else {
      const midBeam = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.14, span), accentMat);
      midBeam.position.set(xPos, 0.5, 0);
      railGroup.add(midBeam);
    }

    // Bottom curb skirt
    const botCurb = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, span), girderMat);
    botCurb.position.set(xPos, 0.13, 0);
    railGroup.add(botCurb);

    // Vertical posts & diagonals
    for (let i = 0; i <= bays; i++) {
      const z = -span / 2 + i * bayLen;
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.24, railH, 0.24), girderMat);
      post.position.set(xPos, railH / 2, z);
      post.castShadow = true;
      railGroup.add(post);

      if (b.truss && i < bays) {
        const diagLen = Math.hypot(bayLen, railH);
        const diagAng = Math.atan2(railH, bayLen);
        const diag = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.14, diagLen), girderMat);
        diag.position.set(xPos, railH / 2, z + bayLen / 2);
        diag.rotation.x = i % 2 === 0 ? -diagAng : diagAng;
        railGroup.add(diag);
      }
    }

    if (b.axis === "x") railGroup.rotation.y = Math.PI / 2;
    g.add(railGroup);
  }

  // Support pillars
  if (b.pillars && b.axis === "z") {
    const pillarH = b.yTop - thick;
    const pGeo = new THREE.CylinderGeometry(0.34, 0.42, pillarH, 8);
    const footGeo = new THREE.BoxGeometry(1.05, 0.35, 1.05);
    const footMat = new THREE.MeshStandardMaterial({ color: 0x8f8c84, roughness: 0.9 });
    for (const sx of [-1, 1]) {
      for (const sz of [-1, 1]) {
        const px = sx * (b.w / 2 - 0.6);
        const pz = sz * (b.d / 2 - 4.0);
        const pillar = new THREE.Mesh(pGeo, girderMat);
        pillar.position.set(px, -thick - pillarH / 2, pz);
        pillar.castShadow = true;
        pillar.receiveShadow = true;
        g.add(pillar);

        const foot = new THREE.Mesh(footGeo, footMat);
        foot.position.set(px, -b.yTop + 0.175, pz);
        g.add(foot);
      }
    }
  }

  g.position.set(b.x, b.yTop, b.z);
  return g;
}

function makeTree(
  kind: "pine" | "oak",
  scale: number,
  barkMat: THREE.MeshLambertMaterial,
  foliageMats: THREE.MeshLambertMaterial[],
  seed: number
): THREE.Group {
  const g = new THREE.Group();
  if (kind === "pine") {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 2.2, 7), barkMat);
    trunk.position.y = 1.1;
    trunk.castShadow = true;
    g.add(trunk);

    const tiers = [
      { r: 2.1, h: 2.7, y: 3.0, m: 0 },
      { r: 1.65, h: 2.5, y: 4.55, m: 1 },
      { r: 1.1, h: 2.1, y: 5.95, m: 2 },
    ];
    for (const t of tiers) {
      const cone = new THREE.Mesh(new THREE.ConeGeometry(t.r, t.h, 7), foliageMats[t.m]);
      cone.position.y = t.y;
      cone.rotation.y = seed * 1.1 + t.y;
      cone.castShadow = true;
      cone.receiveShadow = true;
      g.add(cone);
    }
  } else {
    const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.26, 0.42, 2.7, 7), barkMat);
    trunk.position.y = 1.35;
    trunk.castShadow = true;
    g.add(trunk);

    const puffs = [
      { x: 0, y: 3.9, z: 0, r: 1.85, m: 1 },
      { x: 1.05, y: 3.35, z: 0.45, r: 1.25, m: 2 },
      { x: -0.95, y: 3.4, z: -0.5, r: 1.3, m: 0 },
      { x: 0.15, y: 3.4, z: -1.0, r: 1.15, m: 1 },
      { x: -0.2, y: 4.7, z: 0.3, r: 1.1, m: 2 },
    ];
    for (const p of puffs) {
      const puff = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 0), foliageMats[p.m]);
      puff.position.set(p.x, p.y, p.z);
      puff.rotation.set(seed * 0.7, seed * 1.3, 0);
      puff.castShadow = true;
      puff.receiveShadow = true;
      g.add(puff);
    }
  }
  g.scale.setScalar(scale);
  return g;
}

function makeSurroundingValley(
  map: MapDefinition,
  barkMat: THREE.MeshLambertMaterial,
  foliageMats: THREE.MeshLambertMaterial[],
  valleyMat: THREE.MeshLambertMaterial
): THREE.Group {
  const g = new THREE.Group();
  const size = 680;
  const segs = 76;
  const geo = new THREE.PlaneGeometry(size, size, segs, segs);
  geo.rotateX(-Math.PI / 2);

  const pos = geo.attributes.position as THREE.BufferAttribute;
  const colors = new Float32Array(pos.count * 3);
  const hw = map.width / 2;
  const hd = map.depth / 2;

  const colLow = new THREE.Color(0x55843c);
  const colMid = new THREE.Color(0x6e9e4c);
  const colHigh = new THREE.Color(0x88a862);
  const tmp = new THREE.Color();

  for (let i = 0; i < pos.count; i++) {
    const x = pos.getX(i);
    const z = pos.getZ(i);
    const dx = Math.max(0, Math.abs(x) - (hw + 12));
    const dz = Math.max(0, Math.abs(z) - (hd + 12));
    const dist = Math.hypot(dx, dz);
    const blend = Math.min(1, dist / 65);
    const smooth = blend * blend * (3 - 2 * blend);

    const hills =
      Math.sin(x * 0.022 + 0.6) * Math.cos(z * 0.019 - 0.4) * 14 +
      Math.sin((x + z) * 0.011) * 18 +
      Math.cos((x - z) * 0.036) * 4.5 +
      10;

    const y = -1.6 + smooth * Math.max(-2, hills);
    pos.setY(i, y);

    if (y < 5) tmp.copy(colLow).lerp(colMid, Math.max(0, (y + 2) / 7));
    else tmp.copy(colMid).lerp(colHigh, Math.min(1, (y - 5) / 28));
    colors[i * 3] = tmp.r;
    colors[i * 3 + 1] = tmp.g;
    colors[i * 3 + 2] = tmp.b;
  }
  geo.setAttribute("color", new THREE.BufferAttribute(colors, 3));
  geo.computeVertexNormals();

  const terrain = new THREE.Mesh(geo, valleyMat);
  terrain.receiveShadow = false;
  g.add(terrain);

  // Outer foundation plinth beneath the arena so it sits grounded on the valley
  const apron = new THREE.Mesh(
    new THREE.BoxGeometry(map.width + 6, 4.0, map.depth + 6),
    new THREE.MeshLambertMaterial({ color: 0x76756f })
  );
  apron.position.y = -2.02;
  g.add(apron);

  // Distant decorative trees & industrial silhouette landmarks around the valley
  const ringCount = 26;
  for (let i = 0; i < ringCount; i++) {
    const ang = (i / ringCount) * Math.PI * 2 + (i % 3) * 0.14;
    const dist = Math.max(hw, hd) + 26 + ((i * 29) % 58);
    const tx = Math.cos(ang) * dist;
    const tz = Math.sin(ang) * dist;
    const tr = makeTree(i % 2 === 0 ? "pine" : "oak", 1.8 + (i % 4) * 0.45, barkMat, foliageMats, i);
    // Approximate hill elevation
    const dx = Math.max(0, Math.abs(tx) - (hw + 12));
    const dz = Math.max(0, Math.abs(tz) - (hd + 12));
    const blend = Math.min(1, Math.hypot(dx, dz) / 65);
    const smooth = blend * blend * (3 - 2 * blend);
    const hills =
      Math.sin(tx * 0.022 + 0.6) * Math.cos(tz * 0.019 - 0.4) * 14 +
      Math.sin((tx + tz) * 0.011) * 18 +
      Math.cos((tx - tz) * 0.036) * 4.5 +
      10;
    tr.position.set(tx, -2.0 + smooth * Math.max(-2, hills), tz);
    tr.traverse((o) => {
      o.castShadow = false;
    });
    g.add(tr);
  }

  // Distant industrial smokestacks/silo silhouettes (classic Tanki horizon!)
  const distMat = new THREE.MeshLambertMaterial({ color: 0x7f93a3 });
  const landmarks: Array<[number, number, number, number, number]> = [
    [-115, -105, 16, 20, 12],
    [125, -110, 18, 16, 14],
    [130, 95, 14, 24, 14],
    [-125, 108, 22, 14, 12],
  ];
  for (const [lx, lz, w, h, d] of landmarks) {
    const b = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), distMat);
    b.position.set(lx, h / 2 + 2, lz);
    g.add(b);
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(1.4, 2.0, h + 14, 8), distMat);
    stack.position.set(lx + w * 0.3, (h + 14) / 2 + 2, lz - d * 0.2);
    g.add(stack);
  }

  return g;
}

export function buildMapScene(map: MapDefinition, textures: TextureLibrary): BuiltMap {
  const root = new THREE.Group();
  const ownedTextures: THREE.Texture[] = [];

  const surfaceMat = (kind: SurfaceKind, w: number, d: number, roadAxis?: "x" | "z") => {
    const base =
      kind === "grass"
        ? textures.grass()
        : kind === "concrete"
          ? textures.concreteFloor()
          : kind === "steel"
            ? textures.steelDeck()
            : textures.asphalt(roadAxis ?? "none");
    const tileScale = kind === "asphalt" && roadAxis ? 10 : kind === "grass" ? 8 : 5;
    const rx = roadAxis === "z" ? 1 : Math.max(1, w / tileScale);
    const ry = roadAxis === "x" ? 1 : Math.max(1, d / tileScale);
    const t = textures.cloneRepeat(base, rx, ry);
    ownedTextures.push(t);
    return new THREE.MeshStandardMaterial({
      map: t,
      roughness: kind === "steel" ? 0.56 : kind === "asphalt" ? 0.88 : 0.92,
      metalness: kind === "steel" ? 0.38 : 0.03,
    });
  };

  // Shared materials updated by sky theme
  const windowMat = new THREE.MeshStandardMaterial({
    map: textures.windowPane(),
    roughness: 0.25,
    metalness: 0.35,
    emissive: new THREE.Color(0xffb84d),
    emissiveIntensity: 0.0,
  });
  const lampBulbMat = new THREE.MeshStandardMaterial({
    color: 0xfff7dc,
    emissive: new THREE.Color(0xffd27d),
    emissiveIntensity: 0.2,
    roughness: 0.2,
  });
  const lampConeMat = new THREE.MeshBasicMaterial({
    color: 0xffe29a,
    transparent: true,
    opacity: 0.0,
    depthWrite: false,
    side: THREE.DoubleSide,
    blending: THREE.AdditiveBlending,
  });
  const cloudMat = new THREE.MeshLambertMaterial({
    color: 0xffffff,
    transparent: true,
    opacity: 0.92,
  });
  const valleyMat = new THREE.MeshLambertMaterial({
    vertexColors: true,
  });
  const billboardMats: THREE.MeshStandardMaterial[] = [];

  const wallMat = new THREE.MeshStandardMaterial({
    map: textures.concreteWall(false),
    roughness: 0.88,
    metalness: 0.04,
  });
  const darkWallMat = new THREE.MeshStandardMaterial({
    map: textures.concreteWall(true),
    roughness: 0.86,
    metalness: 0.08,
  });
  const copingMat = new THREE.MeshStandardMaterial({
    color: 0xcbc6ba,
    roughness: 0.8,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: 1,
  });
  const roofMat = new THREE.MeshStandardMaterial({
    map: textures.roofTar(),
    roughness: 0.9,
    metalness: 0.06,
  });
  const trimMat = new THREE.MeshStandardMaterial({
    color: 0xb7b2a6,
    roughness: 0.82,
    metalness: 0.08,
  });
  const barkMat = new THREE.MeshLambertMaterial({ color: 0x6b4b32 });
  const foliageMats = [
    new THREE.MeshLambertMaterial({ color: 0x3b7a33 }),
    new THREE.MeshLambertMaterial({ color: 0x4d943c }),
    new THREE.MeshLambertMaterial({ color: 0x67b046 }),
  ];

  // 1. Base arena floor
  const baseFloor = new THREE.Mesh(
    new THREE.PlaneGeometry(map.width, map.depth),
    surfaceMat(map.baseSurface, map.width, map.depth)
  );
  baseFloor.rotation.x = -Math.PI / 2;
  baseFloor.receiveShadow = true;
  root.add(baseFloor);

  // 2. Surface patches (roads, plazas, lawns)
  for (const p of map.patches) {
    const mesh = new THREE.Mesh(
      new THREE.PlaneGeometry(p.w, p.d),
      surfaceMat(p.surface, p.w, p.d, p.roadAxis)
    );
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.set(p.x, (p.y ?? 0.008) + 0.006, p.z);
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 3. Elevated plateaus + coping lips + parapets
  for (const p of map.plateaus) {
    const h = p.yTop - p.yBottom;
    const isDark = p.wallTone === "dark";
    const baseWT = textures.concreteWall(isDark);
    const wTexX = textures.cloneRepeat(baseWT, Math.max(1, p.w / 6), 1);
    const wTexZ = textures.cloneRepeat(baseWT, Math.max(1, p.d / 6), 1);
    ownedTextures.push(wTexX, wTexZ);
    const mX = new THREE.MeshStandardMaterial({ map: wTexX, roughness: 0.88, metalness: 0.04 });
    const mZ = new THREE.MeshStandardMaterial({ map: wTexZ, roughness: 0.88, metalness: 0.04 });
    const mTop = surfaceMat(p.surface, p.w, p.d);

    const mesh = new THREE.Mesh(new THREE.BoxGeometry(p.w, h, p.d), [
      mZ,
      mZ,
      mTop,
      mX,
      mX,
      mX,
    ]);
    mesh.position.set(p.x, p.yBottom + h / 2, p.z);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);

    // Subtle crisp coping bevel rim around plateau top
    const rim = new THREE.Mesh(new THREE.BoxGeometry(p.w + 0.24, 0.14, p.d + 0.24), copingMat);
    rim.position.set(p.x, p.yTop - 0.08, p.z);
    rim.receiveShadow = true;
    root.add(rim);

    // Parapet walls (1:1 identical with physics.ts)
    const segs = computeParapetSegments(p);
    for (const s of segs) {
      const len = Math.max(s.w, s.d);
      const barTex = textures.cloneRepeat(textures.barrier("concrete"), Math.max(1, len / 4), 1);
      ownedTextures.push(barTex);
      const pm = new THREE.Mesh(
        new THREE.BoxGeometry(s.w, s.height, s.d),
        new THREE.MeshStandardMaterial({ map: barTex, roughness: 0.85 })
      );
      pm.position.set(s.x, s.yBottom + s.height / 2, s.z);
      pm.castShadow = true;
      pm.receiveShadow = true;
      root.add(pm);

      const cap = new THREE.Mesh(
        new THREE.BoxGeometry(s.w + 0.12, 0.14, s.d + 0.12),
        copingMat
      );
      cap.position.set(s.x, s.yBottom + s.height + 0.04, s.z);
      root.add(cap);
    }
  }

  // 4. Ramps
  for (const r of map.ramps) {
    root.add(makeRampGroup(r, textures, wallMat, copingMat));
  }

  // 5. Bridges
  for (const b of map.bridges) {
    root.add(makeBridgeGroup(b, textures, ownedTextures));
  }

  // 6. Perimeter retaining walls (tall enough to cover elevated edges cleanly)
  const hw = map.width / 2;
  const hd = map.depth / 2;
  const wt = WALL_THICKNESS;
  const maxPlateauH = map.plateaus.reduce((m, p) => Math.max(m, p.yTop), 0);
  const perimH = Math.max(map.wallHeight, maxPlateauH + 2.0);
  const perimTexX = textures.cloneRepeat(textures.concreteWall(true), map.width / 6, 1);
  const perimTexZ = textures.cloneRepeat(textures.concreteWall(true), map.depth / 6, 1);
  ownedTextures.push(perimTexX, perimTexZ);
  const perimMatX = new THREE.MeshStandardMaterial({ map: perimTexX, roughness: 0.86 });
  const perimMatZ = new THREE.MeshStandardMaterial({ map: perimTexZ, roughness: 0.86 });

  const walls: Array<[number, number, number, number, THREE.MeshStandardMaterial]> = [
    [0, -hd + wt / 2, map.width, wt, perimMatX],
    [0, hd - wt / 2, map.width, wt, perimMatX],
    [-hw + wt / 2, 0, wt, map.depth, perimMatZ],
    [hw - wt / 2, 0, wt, map.depth, perimMatZ],
  ];
  const fenceRailMat = new THREE.MeshStandardMaterial({
    color: 0x3b444f,
    roughness: 0.5,
    metalness: 0.55,
  });
  for (const [wx, wz, ww, wd, wm] of walls) {
    const wall = new THREE.Mesh(new THREE.BoxGeometry(ww, perimH, wd), wm);
    wall.position.set(wx, perimH / 2, wz);
    wall.castShadow = true;
    wall.receiveShadow = true;
    root.add(wall);

    const cap = new THREE.Mesh(new THREE.BoxGeometry(ww + 0.16, 0.22, wd + 0.16), copingMat);
    cap.position.set(wx, perimH + 0.1, wz);
    root.add(cap);

    // Subtle steel top security rail (classic Tanki compound fence look!)
    const rail = new THREE.Mesh(
      new THREE.BoxGeometry(ww > wd ? ww : 0.12, 0.1, wd > ww ? wd : 0.12),
      fenceRailMat
    );
    rail.position.set(wx, perimH + 0.72, wz);
    root.add(rail);
  }
  // Corner pillars on perimeter wall
  for (const sx of [-1, 1]) {
    for (const sz of [-1, 1]) {
      const col = new THREE.Mesh(new THREE.BoxGeometry(2.2, perimH + 1.0, 2.2), darkWallMat);
      col.position.set(sx * (hw - wt / 2), (perimH + 1.0) / 2, sz * (hd - wt / 2));
      col.castShadow = true;
      root.add(col);
    }
  }

  // 7. Buildings
  for (const b of map.buildings) {
    root.add(makeBuildingGroup(b, textures, windowMat, roofMat, trimMat, ownedTextures));
  }

  // 8. Shipping containers
  for (const c of map.containers) {
    const len = c.length ?? 5.8;
    const wid = 2.5;
    const h = 2.5;
    const mat = new THREE.MeshStandardMaterial({
      map: textures.container(c.color),
      roughness: 0.62,
      metalness: 0.34,
    });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, h, wid), mat);
    mesh.position.set(c.x, c.yBottom + h / 2, c.z);
    if (c.axis === "z") mesh.rotation.y = Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 9. Wooden crates
  const crateMat = new THREE.MeshStandardMaterial({
    map: textures.crate(),
    roughness: 0.86,
    metalness: 0.05,
  });
  for (const cr of map.crates) {
    const s = cr.size ?? 1.6;
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(s, s, s), crateMat);
    mesh.position.set(cr.x, cr.yBottom + s / 2, cr.z);
    mesh.rotation.y = cr.rotY ?? 0;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 10. Jersey barriers
  for (const bar of map.barriers) {
    const h = bar.height ?? 1.05;
    const scheme = bar.scheme ?? "hazard";
    const bt = textures.cloneRepeat(textures.barrier(scheme), Math.max(1, bar.length / 2.2), 1);
    ownedTextures.push(bt);
    const mat = new THREE.MeshStandardMaterial({ map: bt, roughness: 0.82 });
    const mesh = new THREE.Mesh(new THREE.BoxGeometry(bar.length, h, 0.72), mat);
    mesh.position.set(bar.x, bar.yBottom + h / 2, bar.z);
    if (bar.axis === "z") mesh.rotation.y = Math.PI / 2;
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    root.add(mesh);
  }

  // 11. Industrial silos
  for (const s of map.silos) {
    const sg = new THREE.Group();
    const bodyMat = new THREE.MeshStandardMaterial({
      color: 0xd0d5da,
      roughness: 0.48,
      metalness: 0.35,
    });
    const stripeColor =
      s.teamStripe === "blue" ? 0x2563eb : s.teamStripe === "red" ? 0xdc2626 : 0xd97706;
    const stripeMat = new THREE.MeshStandardMaterial({
      color: stripeColor,
      roughness: 0.5,
      metalness: 0.2,
    });

    const cyl = new THREE.Mesh(new THREE.CylinderGeometry(s.radius, s.radius, s.height, 18), bodyMat);
    cyl.position.y = s.height / 2;
    cyl.castShadow = true;
    cyl.receiveShadow = true;
    sg.add(cyl);

    const band = new THREE.Mesh(
      new THREE.CylinderGeometry(s.radius + 0.06, s.radius + 0.06, 1.5, 18),
      stripeMat
    );
    band.position.y = s.height * 0.74;
    sg.add(band);

    const dome = new THREE.Mesh(
      new THREE.ConeGeometry(s.radius + 0.12, 1.6, 18),
      fenceRailMat
    );
    dome.position.y = s.height + 0.8;
    dome.castShadow = true;
    sg.add(dome);

    sg.position.set(s.x, s.yBottom, s.z);
    root.add(sg);
  }

  // 12. Billboards
  for (const bb of map.billboards) {
    const bg = new THREE.Group();
    const w = bb.width ?? 8.0;
    const h = bb.height ?? 3.4;
    const legH = 2.6;
    const frameMat = fenceRailMat;

    for (const sx of [-1, 1]) {
      const post = new THREE.Mesh(new THREE.BoxGeometry(0.32, legH + h, 0.32), frameMat);
      post.position.set(sx * (w * 0.34), (legH + h) / 2, -0.18);
      post.castShadow = true;
      bg.add(post);
    }
    const backing = new THREE.Mesh(new THREE.BoxGeometry(w + 0.3, h + 0.3, 0.22), frameMat);
    backing.position.set(0, legH + h / 2, 0);
    backing.castShadow = true;
    bg.add(backing);

    const faceTex = textures.billboard(bb.variant);
    const faceMat = new THREE.MeshStandardMaterial({
      map: faceTex,
      emissiveMap: faceTex,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.08,
      roughness: 0.45,
    });
    billboardMats.push(faceMat);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, h), faceMat);
    face.position.set(0, legH + h / 2, 0.13);
    bg.add(face);

    bg.position.set(bb.x, bb.yBottom, bb.z);
    bg.rotation.y = bb.rotY;
    root.add(bg);
  }

  // 13. Trees
  map.trees.forEach((tr, i) => {
    const mesh = makeTree(tr.kind, tr.scale ?? 1, barkMat, foliageMats, i + 1);
    mesh.position.set(tr.x, tr.yBottom, tr.z);
    root.add(mesh);
  });

  // 14. Hideable bushes (animated rustle)
  const bushes: BuiltBush[] = [];
  map.bushes.forEach((bs, i) => {
    const bg = new THREE.Group();
    const s = bs.scale ?? 1;
    const puffs = [
      { x: 0, y: 0.78, z: 0, r: 1.05, m: 1 },
      { x: 0.65, y: 0.58, z: 0.32, r: 0.78, m: 2 },
      { x: -0.62, y: 0.62, z: -0.25, r: 0.82, m: 0 },
      { x: 0.08, y: 0.55, z: -0.6, r: 0.72, m: 1 },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 0), foliageMats[p.m]);
      m.position.set(p.x, p.y, p.z);
      m.rotation.set(i * 0.5, i * 0.9, 0);
      m.castShadow = true;
      m.receiveShadow = true;
      bg.add(m);
    }
    bg.scale.setScalar(s);
    bg.position.set(bs.x, bs.yBottom, bs.z);
    root.add(bg);
    bushes.push({ mesh: bg, x: bs.x, z: bs.z, y: bs.yBottom, rustle: 0, baseScale: s });
  });

  // 15. Streetlamps
  for (const lp of map.lamps) {
    const lg = new THREE.Group();
    const h = lp.height ?? 5.4;
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.14, h, 6), fenceRailMat);
    pole.position.y = h / 2;
    pole.castShadow = true;
    lg.add(pole);

    const arm = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 1.45), fenceRailMat);
    arm.position.set(0, h - 0.1, 0.68);
    arm.rotation.x = -0.18;
    lg.add(arm);

    const hood = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.56), fenceRailMat);
    hood.position.set(0, h + 0.02, 1.32);
    lg.add(hood);

    const bulb = new THREE.Mesh(new THREE.PlaneGeometry(0.32, 0.44), lampBulbMat);
    bulb.rotation.x = Math.PI / 2;
    bulb.position.set(0, h - 0.07, 1.32);
    lg.add(bulb);

    const cone = new THREE.Mesh(new THREE.ConeGeometry(2.8, h - 0.2, 12, 1, true), lampConeMat);
    cone.position.set(0, (h - 0.2) / 2, 1.32);
    lg.add(cone);

    lg.position.set(lp.x, lp.yBottom, lp.z);
    lg.rotation.y = lp.rotY;
    root.add(lg);
  }

  // 16. Drop Zones (decals + hovering supply crates)
  const dropZones: BuiltDropZone[] = [];
  for (const dz of map.dropZones) {
    const dg = new THREE.Group();
    dg.position.set(dz.x, dz.y, dz.z);

    // Painted ground decal
    const decalSize = dz.type === "gold" ? 3.1 : 2.35;
    const decal = new THREE.Mesh(
      new THREE.PlaneGeometry(decalSize, decalSize),
      new THREE.MeshBasicMaterial({
        map: textures.dropIcon(dz.type, true),
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    decal.rotation.x = -Math.PI / 2;
    decal.position.y = 0.04;
    dg.add(decal);

    // Hovering glowing crate
    const boxSize = dz.type === "gold" ? 1.15 : 0.95;
    const boxMat = new THREE.MeshStandardMaterial({
      map: textures.dropIcon(dz.type, false),
      emissive: new THREE.Color(DROP_COLORS[dz.type]),
      emissiveIntensity: dz.type === "gold" ? 0.55 : 0.35,
      roughness: 0.35,
      metalness: dz.type === "gold" ? 0.6 : 0.2,
    });
    const box = new THREE.Mesh(new THREE.BoxGeometry(boxSize, boxSize, boxSize), boxMat);
    box.position.y = 1.25;
    box.castShadow = true;
    dg.add(box);

    // Rotating glow aura ring
    const ring = new THREE.Mesh(
      new THREE.RingGeometry(decalSize * 0.38, decalSize * 0.48, 24),
      new THREE.MeshBasicMaterial({
        color: DROP_COLORS[dz.type],
        transparent: true,
        opacity: 0.55,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 0.08;
    dg.add(ring);

    root.add(dg);
    dropZones.push({
      spec: dz,
      group: dg,
      box,
      ring,
      active: dz.type !== "gold", // Gold box drops dramatically from parachute!
      respawnTimer: 0,
      baseY: 1.25,
    });
    if (dz.type === "gold") {
      box.visible = false;
      ring.visible = false;
    }
  }

  // 17. CTF Flags
  const flags = {} as Record<Team, BuiltFlag>;
  for (const fl of map.flags) {
    const baseGroup = new THREE.Group();
    baseGroup.position.set(fl.x, fl.y, fl.z);
    const teamHex = fl.team === "blue" ? 0x3b82f6 : 0xef4444;

    const pad = new THREE.Mesh(
      new THREE.PlaneGeometry(5.6, 5.6),
      new THREE.MeshBasicMaterial({
        map: textures.basePadDecal(fl.team),
        transparent: true,
        depthWrite: false,
        polygonOffset: true,
        polygonOffsetFactor: -2,
      })
    );
    pad.rotation.x = -Math.PI / 2;
    pad.position.y = 0.04;
    baseGroup.add(pad);

    const baseRing = new THREE.Mesh(
      new THREE.CylinderGeometry(2.4, 2.4, 0.85, 24, 1, true),
      new THREE.MeshBasicMaterial({
        color: teamHex,
        transparent: true,
        opacity: 0.22,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    baseRing.position.y = 0.45;
    baseGroup.add(baseRing);

    const poleGroup = new THREE.Group();
    const pole = new THREE.Mesh(
      new THREE.CylinderGeometry(0.07, 0.09, 4.4, 8),
      new THREE.MeshStandardMaterial({ color: 0xe2e8f0, metalness: 0.75, roughness: 0.25 })
    );
    pole.position.y = 2.2;
    pole.castShadow = true;
    poleGroup.add(pole);

    const finial = new THREE.Mesh(
      new THREE.SphereGeometry(0.18, 10, 8),
      new THREE.MeshBasicMaterial({ color: teamHex })
    );
    finial.position.y = 4.45;
    poleGroup.add(finial);

    const clothGeo = new THREE.PlaneGeometry(2.4, 1.45, 8, 2);
    clothGeo.translate(1.2, 0, 0); // anchor left edge to pole
    const posAttr = clothGeo.attributes.position as THREE.BufferAttribute;
    const clothBaseZ = new Float32Array(posAttr.count);
    for (let i = 0; i < posAttr.count; i++) clothBaseZ[i] = posAttr.getZ(i);

    const clothMat = new THREE.MeshStandardMaterial({
      map: textures.flagCloth(fl.team),
      emissive: new THREE.Color(teamHex),
      emissiveIntensity: 0.42,
      side: THREE.DoubleSide,
      roughness: 0.55,
      transparent: true,
      opacity: 0.94,
    });
    const cloth = new THREE.Mesh(clothGeo, clothMat);
    cloth.position.set(0.05, 3.6, 0);
    poleGroup.add(cloth);

    poleGroup.position.set(fl.x, fl.y, fl.z);
    root.add(baseGroup, poleGroup);

    flags[fl.team] = {
      team: fl.team,
      homePos: new THREE.Vector3(fl.x, fl.y, fl.z),
      baseGroup,
      poleGroup,
      cloth,
      clothBaseZ,
      baseRing,
      state: "home",
      droppedPos: new THREE.Vector3(fl.x, fl.y, fl.z),
    };
  }

  // 18. Surrounding rolling valley & distant landmarks
  root.add(makeSurroundingValley(map, barkMat, foliageMats, valleyMat));

  // 19. Fluffy drifting stylized 3D clouds
  const clouds: Array<{ mesh: THREE.Group; speed: number; wrap: number }> = [];
  for (let i = 0; i < 16; i++) {
    const cg = new THREE.Group();
    const puffs = [
      { x: 0, y: 0, z: 0, r: 5.5 },
      { x: 4.5, y: -0.6, z: 0.8, r: 4.0 },
      { x: -4.4, y: -0.7, z: -0.6, r: 4.2 },
      { x: 1.8, y: 1.6, z: -1.4, r: 3.4 },
      { x: -1.8, y: 1.2, z: 1.8, r: 3.2 },
    ];
    for (const p of puffs) {
      const m = new THREE.Mesh(new THREE.DodecahedronGeometry(p.r, 1), cloudMat);
      m.position.set(p.x, p.y, p.z);
      m.scale.set(1.2, 0.58, 0.95);
      cg.add(m);
    }
    const sc = 0.85 + (i % 5) * 0.35;
    cg.scale.setScalar(sc);
    const cx = -210 + ((i * 73) % 420);
    const cz = -190 + ((i * 119) % 380);
    const cy = 50 + (i % 4) * 7.5;
    cg.position.set(cx, cy, cz);
    cg.rotation.y = i * 0.6;
    root.add(cg);
    clouds.push({ mesh: cg, speed: 1.1 + (i % 4) * 0.42, wrap: 230 });
  }

  const dispose = () => {
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.geometry.dispose();
        if (Array.isArray(obj.material)) {
          obj.material.forEach((m) => m.dispose());
        } else {
          obj.material.dispose();
        }
      }
    });
    for (const t of ownedTextures) t.dispose();
  };

  return {
    root,
    clouds,
    dropZones,
    flags,
    bushes,
    windowMat,
    lampBulbMat,
    lampConeMat,
    billboardMats,
    cloudMat,
    valleyMat,
    ownedTextures,
    dispose,
  };
}
