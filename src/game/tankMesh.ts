import * as THREE from "three";
import { GLTFLoader } from "three/examples/jsm/loaders/GLTFLoader.js";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import lightHullModelUrl from "../assets/models/carroceria-leve-sem-torreta.glb?url";
import mediumHullModelUrl from "../assets/models/carroceria-media-sem-torreta.glb?url";
import heavyHullModelUrl from "../assets/models/carroceria-pesada-sem-torreta.glb?url";
import type { TextureLibrary } from "./textures";
import { hullById, type HullId, type PaintConfig, type TurretType } from "./types";

const HULL_MODEL_URLS: Record<HullId, string> = {
  light: lightHullModelUrl,
  medium: mediumHullModelUrl,
  heavy: heavyHullModelUrl,
};

const hullModelCache = new Map<HullId, Promise<THREE.Group>>();
const sharedHullGeometries = new WeakSet<THREE.BufferGeometry>();

type HullPaintRole = "primary" | "secondary";

function mergeHullMeshes(source: THREE.Group): THREE.Group {
  source.updateMatrixWorld(true);
  const geometriesByMaterial = new Map<THREE.Material, THREE.BufferGeometry[]>();
  let hasMaterialArrays = false;

  source.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    if (Array.isArray(object.material)) {
      hasMaterialArrays = true;
      return;
    }
    const geometry = object.geometry.clone();
    geometry.applyMatrix4(object.matrixWorld);
    const geometries = geometriesByMaterial.get(object.material) ?? [];
    geometries.push(geometry);
    geometriesByMaterial.set(object.material, geometries);
  });

  if (hasMaterialArrays || geometriesByMaterial.size === 0) {
    for (const geometries of geometriesByMaterial.values()) {
      geometries.forEach((geometry) => geometry.dispose());
    }
    return source;
  }

  const mergedScene = new THREE.Group();
  for (const [material, geometries] of geometriesByMaterial) {
    const mergedGeometry = mergeGeometries(geometries, false);
    geometries.forEach((geometry) => geometry.dispose());
    if (!mergedGeometry) {
      mergedScene.traverse((object) => {
        if (object instanceof THREE.Mesh) object.geometry.dispose();
      });
      return source;
    }
    const mesh = new THREE.Mesh(mergedGeometry, material);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    mergedScene.add(mesh);
  }

  return mergedScene;
}
interface HullPaintMaterial {
  material: THREE.MeshStandardMaterial;
  role: HullPaintRole;
}

function loadHullModel(hull: HullId): Promise<THREE.Group> {
  let pending = hullModelCache.get(hull);
  if (!pending) {
    pending = new GLTFLoader().loadAsync(HULL_MODEL_URLS[hull]).then(({ scene }) => {
      const hullScene = mergeHullMeshes(scene);
      if (hullScene !== scene) {
        scene.traverse((object) => {
          if (object instanceof THREE.Mesh) object.geometry.dispose();
        });
      }
      hullScene.traverse((object) => {
        if (object instanceof THREE.Mesh) sharedHullGeometries.add(object.geometry);
      });
      return hullScene;
    });
    hullModelCache.set(hull, pending);
  }
  return pending;
}

function cloneHullModel(source: THREE.Group, paint: PaintConfig, hull: HullId) {
  const model = source.clone(true);
  const sourceBounds = new THREE.Box3().setFromObject(source);
  const sourceSize = sourceBounds.getSize(new THREE.Vector3());
  const targetSize: Record<HullId, THREE.Vector3> = {
    light: new THREE.Vector3(2.3, 1.1, 3.35),
    medium: new THREE.Vector3(2.7, 1.3, 3.8),
    heavy: new THREE.Vector3(3.25, 1.5, 4.15),
  };
  const scale = targetSize[hull].divide(sourceSize);
  const center = sourceBounds.getCenter(new THREE.Vector3());
  model.scale.copy(scale);
  model.position.set(-center.x * scale.x, -sourceBounds.min.y * scale.y, -center.z * scale.z);

  const clonedMaterials = new Map<THREE.Material, THREE.Material>();
  const paintMaterials: HullPaintMaterial[] = [];

  model.traverse((object) => {
    if (!(object instanceof THREE.Mesh)) return;
    object.userData.sharedHullGeometry = true;
    object.castShadow = true;
    object.receiveShadow = true;

    const cloneMaterial = (sourceMaterial: THREE.Material) => {
      let material = clonedMaterials.get(sourceMaterial);
      if (!material) {
        material = sourceMaterial.clone();
        clonedMaterials.set(sourceMaterial, material);
        if (material instanceof THREE.MeshStandardMaterial) {
          // The source GLBs use olive-green material slots for the primary and
          // secondary armor. Keep neutral metal/rubber details untouched.
          const color = sourceMaterial instanceof THREE.MeshStandardMaterial
            ? sourceMaterial.color
            : new THREE.Color();
          const role: HullPaintRole | null =
            color.g > color.r * 1.12 && color.g > color.b * 1.12
              ? color.g > 0.085
                ? "primary"
                : "secondary"
              : null;
          if (role) {
            material.userData.hullPaintRole = role;
            paintMaterials.push({ material, role });
          }
        }
      }
      return material;
    };

    object.material = Array.isArray(object.material)
      ? object.material.map(cloneMaterial)
      : cloneMaterial(object.material);
  });

  applyHullPaint(paintMaterials, paint);
  return { model, paintMaterials };
}

function applyHullPaint(materials: HullPaintMaterial[], paint: PaintConfig) {
  for (const { material, role } of materials) {
    material.color.set(role === "primary" ? paint.primary : paint.secondary);
  }
}

export interface TankVisual {
  root: THREE.Group;
  bodyPivot: THREE.Group;
  turretPivot: THREE.Group;
  railCoreMat: THREE.MeshBasicMaterial;
  railChargeOrb: THREE.Mesh;
  flagSocket: THREE.Object3D;
  antenna: THREE.Mesh;
  leftTrackTex: THREE.CanvasTexture;
  rightTrackTex: THREE.CanvasTexture;
  headlightMat: THREE.MeshBasicMaterial;
  taillightMat: THREE.MeshBasicMaterial;
  buffRing: THREE.Mesh;
  hpBarGroup: THREE.Group | null;
  hpFill: THREE.Mesh | null;
  setTurret: (type: TurretType) => void;
  getMuzzle: () => THREE.Object3D;
  setBarrelKick: (kick: number) => void;
  setPaint: (paint: PaintConfig) => void;
  setHpRatio: (ratio: number, visible: boolean) => void;
  dispose: () => void;
}

interface Mats {
  primary: THREE.MeshStandardMaterial;
  secondary: THREE.MeshStandardMaterial;
  dark: THREE.MeshStandardMaterial;
  wheel: THREE.MeshStandardMaterial;
  accent: THREE.MeshBasicMaterial;
  headlight: THREE.MeshBasicMaterial;
  taillight: THREE.MeshBasicMaterial;
}

interface TurretBuild {
  group: THREE.Group;
  barrel: THREE.Group;
  muzzle: THREE.Object3D;
}

interface TrackOpts {
  width: number;
  xOffset: number;
  length: number;
  height: number;
  wheelCount: number;
  wheelRadius: number;
  fender: "none" | "skirt" | "slab";
  /** Faróis/lanternas genéricos (Bastião usa os próprios embutidos no escudo) */
  lights?: boolean;
}

function addTracks(bodyPivot: THREE.Group, m: Mats, o: TrackOpts) {
  const trackGeo = new THREE.BoxGeometry(o.width, o.height, o.length);
  const wheelGeo = new THREE.CylinderGeometry(o.wheelRadius, o.wheelRadius, o.width + 0.04, 10);
  wheelGeo.rotateZ(Math.PI / 2);
  const sideMat = new THREE.MeshStandardMaterial({ color: 0x1e2125, roughness: 0.88, metalness: 0.2 });
  const trackMats = bodyPivot.userData.trackMats as [THREE.MeshStandardMaterial, THREE.MeshStandardMaterial];

  for (const side of [-1, 1]) {
    const tMat = side < 0 ? trackMats[0] : trackMats[1];
    const track = new THREE.Mesh(trackGeo, [sideMat, sideMat, tMat, tMat, tMat, tMat]);
    track.position.set(side * o.xOffset, o.height / 2 + 0.02, 0);
    track.castShadow = true;
    track.receiveShadow = true;
    bodyPivot.add(track);

    // Road wheels
    const span = o.length - 0.75;
    for (let i = 0; i < o.wheelCount; i++) {
      const wz = -span / 2 + (span / Math.max(1, o.wheelCount - 1)) * i;
      const wheel = new THREE.Mesh(wheelGeo, m.wheel);
      wheel.position.set(side * o.xOffset, o.wheelRadius + 0.02, wz);
      bodyPivot.add(wheel);
    }

    // Headlight (front -Z) & taillight (rear +Z)
    if (o.lights !== false) {
      const hl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), m.headlight);
      hl.position.set(side * (o.xOffset - 0.08), o.height + 0.44, -(o.length / 2) + 0.04);
      bodyPivot.add(hl);
      const tl = new THREE.Mesh(new THREE.BoxGeometry(0.26, 0.14, 0.08), m.taillight);
      tl.position.set(side * (o.xOffset - 0.08), o.height + 0.44, o.length / 2 - 0.04);
      bodyPivot.add(tl);
    }

    // Fender styles
    if (o.fender === "skirt") {
      const fender = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.12, 0.18, o.length + 0.12), m.secondary);
      fender.position.set(side * o.xOffset, o.height + 0.05, 0);
      fender.castShadow = true;
      bodyPivot.add(fender);
      const skirt = new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.34, o.length - 0.7), m.primary);
      skirt.position.set(side * (o.xOffset + o.width / 2 + 0.03), o.height - 0.12, 0.05);
      bodyPivot.add(skirt);
    } else if (o.fender === "slab") {
      const slab = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.22, o.height + 0.34, o.length + 0.1), m.secondary);
      slab.position.set(side * o.xOffset, (o.height + 0.34) / 2 - 0.06, 0);
      slab.castShadow = true;
      bodyPivot.add(slab);
      // Bolt heads on the slab fender
      const boltGeo = new THREE.CylinderGeometry(0.05, 0.05, 0.06, 6);
      boltGeo.rotateZ(Math.PI / 2);
      for (const bz of [-1.4, -0.7, 0, 0.7, 1.4]) {
        const bolt = new THREE.Mesh(boltGeo, m.dark);
        bolt.position.set(side * (o.xOffset + o.width / 2 + 0.12), o.height + 0.1, bz * (o.length / 4.6));
        bodyPivot.add(bolt);
      }
    } else {
      // "none": short front mudguard wedge
      const guard = new THREE.Mesh(new THREE.BoxGeometry(o.width + 0.08, 0.1, 0.55), m.secondary);
      guard.position.set(side * o.xOffset, o.height + 0.06, -(o.length / 2) + 0.1);
      guard.rotation.x = 0.35;
      bodyPivot.add(guard);
    }
  }
  // Geometrias compartilhadas seguem vivas — o dispose() do TankVisual limpa tudo via traverse.
}

/** L-01 FALCÃO — compact wedge scout with narrow exposed tracks & tail fins. */
function buildFalcaoHull(bodyPivot: THREE.Group, m: Mats) {
  addTracks(bodyPivot, m, {
    width: 0.5,
    xOffset: 0.88,
    length: 3.15,
    height: 0.66,
    wheelCount: 5,
    wheelRadius: 0.24,
    fender: "none",
  });

  // Low wedge hull core
  const core = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.5, 2.9), m.primary);
  core.position.set(0, 0.62, 0.06);
  core.castShadow = true;
  core.receiveShadow = true;
  bodyPivot.add(core);

  // Sharply sloped wedge nose
  const nose = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.34, 1.05), m.primary);
  nose.position.set(0, 0.56, -1.42);
  nose.rotation.x = 0.55;
  nose.castShadow = true;
  bodyPivot.add(nose);

  // Slim upper deck
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.18, 0.14, 2.3), m.secondary);
  deck.position.set(0, 0.92, 0.18);
  deck.castShadow = true;
  bodyPivot.add(deck);

  // Glowing lime LED strip across the nose edge
  const led = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.07), m.accent);
  led.position.set(0, 0.74, -1.72);
  led.rotation.x = 0.55;
  bodyPivot.add(led);
  const ledRear = new THREE.Mesh(new THREE.BoxGeometry(1.02, 0.05, 0.07), m.accent);
  ledRear.position.set(0, 0.86, 1.5);
  bodyPivot.add(ledRear);

  // Twin angled rear stabilizer fins
  for (const side of [-1, 1]) {
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.07, 0.44, 0.9), m.secondary);
    fin.position.set(side * 0.42, 1.02, 1.12);
    fin.rotation.z = side * -0.32;
    fin.rotation.x = -0.18;
    fin.castShadow = true;
    bodyPivot.add(fin);
  }

  // Twin outward-tilted exhausts
  for (const side of [-1, 1]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.07, 0.3, 6), m.dark);
    ex.rotation.x = Math.PI / 2;
    ex.rotation.y = side * 0.25;
    ex.position.set(side * 0.4, 0.72, 1.56);
    bodyPivot.add(ex);
  }
}

/** M-02 VALQUÍRIA — trapezoidal tactical assault hull with shoulder armor & side intakes. */
function buildValquiriaHull(bodyPivot: THREE.Group, m: Mats) {
  addTracks(bodyPivot, m, {
    width: 0.62,
    xOffset: 1.02,
    length: 3.8,
    height: 0.76,
    wheelCount: 5,
    wheelRadius: 0.28,
    fender: "skirt",
  });

  // Wide lower hull
  const lower = new THREE.Mesh(new THREE.BoxGeometry(1.72, 0.56, 3.5), m.primary);
  lower.position.set(0, 0.7, 0.05);
  lower.castShadow = true;
  lower.receiveShadow = true;
  bodyPivot.add(lower);

  // Narrower trapezoidal upper hull
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.42, 3.1), m.primary);
  upper.position.set(0, 1.14, 0.08);
  upper.castShadow = true;
  bodyPivot.add(upper);

  // V-shaped chin plate with tow hooks
  const chin = new THREE.Mesh(new THREE.BoxGeometry(1.66, 0.4, 0.9), m.secondary);
  chin.position.set(0, 0.62, -1.62);
  chin.rotation.x = 0.4;
  chin.castShadow = true;
  bodyPivot.add(chin);
  for (const side of [-1, 1]) {
    const hook = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.2, 0.16), m.dark);
    hook.position.set(side * 0.55, 0.6, -1.98);
    bodyPivot.add(hook);
  }

  // Angled shoulder fenders bridging hull and tracks
  for (const side of [-1, 1]) {
    const shoulder = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.16, 3.3), m.secondary);
    shoulder.position.set(side * 1.06, 1.02, 0.05);
    shoulder.rotation.z = side * -0.42;
    shoulder.castShadow = true;
    bodyPivot.add(shoulder);
  }

  // Sculpted side air intakes with slats
  for (const side of [-1, 1]) {
    const intake = new THREE.Mesh(new THREE.BoxGeometry(0.12, 0.36, 1.5), m.dark);
    intake.position.set(side * 0.87, 0.86, 0.55);
    bodyPivot.add(intake);
    for (let i = 0; i < 4; i++) {
      const slat = new THREE.Mesh(new THREE.BoxGeometry(0.04, 0.05, 1.32), m.secondary);
      slat.position.set(side * 0.93, 0.74 + i * 0.09, 0.55);
      bodyPivot.add(slat);
    }
  }

  // Deck plate + cyan accent trim on the glacis
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.44, 0.12, 2.6), m.secondary);
  deck.position.set(0, 1.38, 0.1);
  deck.castShadow = true;
  bodyPivot.add(deck);
  const trim = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.05, 0.08), m.accent);
  trim.position.set(0, 0.98, -1.42);
  trim.rotation.x = 0.4;
  bodyPivot.add(trim);
  const trimRear = new THREE.Mesh(new THREE.BoxGeometry(1.34, 0.05, 0.08), m.accent);
  trimRear.position.set(0, 1.0, 1.62);
  bodyPivot.add(trimRear);

  // Rear radiator grille
  const vent = new THREE.Mesh(new THREE.BoxGeometry(1.1, 0.1, 0.7), m.dark);
  vent.position.set(0, 1.45, 1.05);
  bodyPivot.add(vent);

  // Twin exhausts
  for (const sx of [-0.44, 0.44]) {
    const ex = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 0.28, 6), m.dark);
    ex.rotation.x = Math.PI / 2;
    ex.position.set(sx, 0.9, 1.82);
    bodyPivot.add(ex);
  }
}

/** P-01 BASTIÃO — extra-wide fortress hull with slab fenders & hazard-striped ram shield. */
function buildBastiaoHull(
  bodyPivot: THREE.Group,
  m: Mats,
  hazardTex: THREE.Texture
) {
  addTracks(bodyPivot, m, {
    width: 0.74,
    xOffset: 1.26,
    length: 4.15,
    height: 0.82,
    wheelCount: 6,
    wheelRadius: 0.3,
    fender: "slab",
    lights: false,
  });

  // Massive low hull
  const hull = new THREE.Mesh(new THREE.BoxGeometry(2.0, 0.78, 3.9), m.primary);
  hull.position.set(0, 0.78, 0.05);
  hull.castShadow = true;
  hull.receiveShadow = true;
  bodyPivot.add(hull);

  // Heavy sloped upper plate
  const upper = new THREE.Mesh(new THREE.BoxGeometry(1.8, 0.34, 3.3), m.primary);
  upper.position.set(0, 1.3, 0.1);
  upper.castShadow = true;
  bodyPivot.add(upper);

  // Bulldozer ram shield with hazard-striped face
  const ramMat = new THREE.MeshStandardMaterial({ map: hazardTex, roughness: 0.8, metalness: 0.15 });
  const ram = new THREE.Mesh(new THREE.BoxGeometry(2.5, 0.9, 0.42), [
    m.secondary,
    m.secondary,
    m.secondary,
    m.secondary,
    ramMat,
    m.secondary,
  ]);
  ram.position.set(0, 0.52, -2.12);
  ram.rotation.x = -0.22;
  ram.castShadow = true;
  bodyPivot.add(ram);

  // Recessed armored headlights above the ram
  for (const side of [-1, 1]) {
    const housing = new THREE.Mesh(new THREE.BoxGeometry(0.34, 0.2, 0.12), m.dark);
    housing.position.set(side * 0.82, 1.08, -1.9);
    bodyPivot.add(housing);
    const lens = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.12, 0.05), m.headlight);
    lens.position.set(side * 0.82, 1.08, -1.97);
    bodyPivot.add(lens);
  }

  // Deck plate + warm accent bar
  const deck = new THREE.Mesh(new THREE.BoxGeometry(1.86, 0.12, 2.9), m.secondary);
  deck.position.set(0, 1.5, 0.12);
  deck.castShadow = true;
  bodyPivot.add(deck);
  const bar = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.06, 0.09), m.accent);
  bar.position.set(0, 1.16, -1.62);
  bodyPivot.add(bar);

  // Rear taillights on the engine block
  for (const side of [-1, 1]) {
    const tl = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.08), m.taillight);
    tl.position.set(side * 0.55, 1.6, 1.78);
    bodyPivot.add(tl);
  }

  // Louvered rear engine block
  const engineBlock = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.3, 1.0), m.dark);
  engineBlock.position.set(0, 1.6, 1.25);
  bodyPivot.add(engineBlock);
  for (const sx of [-0.5, 0.5]) {
    const stack = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.34, 6), m.dark);
    stack.position.set(sx, 1.86, 1.45);
    bodyPivot.add(stack);
  }
}

/** Smoky — classic angular cannon. */
function buildSmokyTurret(pivot: THREE.Group, m: Mats): TurretBuild {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.28, 0.56, 1.55), m.primary);
  head.position.set(0, 0.38, 0.06);
  head.castShadow = true;
  g.add(head);

  const bustle = new THREE.Mesh(new THREE.BoxGeometry(1.06, 0.46, 0.52), m.secondary);
  bustle.position.set(0, 0.4, 0.92);
  bustle.castShadow = true;
  g.add(bustle);

  const mantlet = new THREE.Mesh(new THREE.BoxGeometry(0.86, 0.36, 0.32), m.dark);
  mantlet.position.set(0, 0.38, -0.76);
  g.add(mantlet);

  const hatch = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.3, 0.12, 10), m.secondary);
  hatch.position.set(0.24, 0.7, 0.22);
  g.add(hatch);

  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.22, 0.14, 0.24), m.accent);
  optic.position.set(-0.34, 0.7, -0.25);
  g.add(optic);

  const barrel = new THREE.Group();
  const tubeBase = new THREE.Mesh(new THREE.CylinderGeometry(0.16, 0.19, 0.9, 10), m.dark);
  tubeBase.rotation.x = Math.PI / 2;
  tubeBase.position.set(0, 0.38, -1.25);
  barrel.add(tubeBase);
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.13, 1.45, 10), m.dark);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.38, -2.25);
  tube.castShadow = true;
  barrel.add(tube);
  const brake = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.26, 0.36), m.secondary);
  brake.position.set(0, 0.38, -3.0);
  barrel.add(brake);
  g.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.38, -3.25);
  g.add(muzzle);

  pivot.add(g);
  return { group: g, barrel, muzzle };
}

/** Railgun — twin-rail electromagnetic gun with charge orb. */
function buildRailgunTurret(
  pivot: THREE.Group,
  m: Mats,
  railCoreMat: THREE.MeshBasicMaterial
): TurretBuild {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.12, 0.48, 1.65), m.primary);
  head.position.set(0, 0.34, 0.12);
  head.castShadow = true;
  g.add(head);

  const cap = new THREE.Mesh(new THREE.BoxGeometry(1.24, 0.38, 0.85), m.secondary);
  cap.position.set(0, 0.36, 0.95);
  cap.castShadow = true;
  g.add(cap);

  const coreBack = new THREE.Mesh(new THREE.BoxGeometry(0.42, 0.16, 0.95), railCoreMat);
  coreBack.position.set(0, 0.6, 0.62);
  g.add(coreBack);

  const barrel = new THREE.Group();
  const railGeo = new THREE.BoxGeometry(0.18, 0.14, 3.05);
  for (const sx of [-0.17, 0.17]) {
    const rail = new THREE.Mesh(railGeo, m.dark);
    rail.position.set(sx, 0.36, -2.05);
    rail.castShadow = true;
    barrel.add(rail);
  }
  const coreStrip = new THREE.Mesh(new THREE.BoxGeometry(0.14, 0.08, 2.85), railCoreMat);
  coreStrip.position.set(0, 0.36, -2.0);
  barrel.add(coreStrip);
  for (const rz of [-1.15, -2.05, -3.05]) {
    const band = new THREE.Mesh(new THREE.BoxGeometry(0.58, 0.24, 0.14), m.secondary);
    band.position.set(0, 0.36, rz);
    barrel.add(band);
  }
  g.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.36, -3.65);
  g.add(muzzle);

  pivot.add(g);
  return { group: g, barrel, muzzle };
}

/** Gêmeo Rápido (L-01 Falcão) — compact twin autocannons with glowing muzzle rings. */
function buildTwinsTurret(pivot: THREE.Group, m: Mats): TurretBuild {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.0, 0.42, 1.15), m.primary);
  head.position.set(0, 0.3, 0.04);
  head.castShadow = true;
  g.add(head);

  const visor = new THREE.Mesh(new THREE.BoxGeometry(0.62, 0.1, 0.08), m.accent);
  visor.position.set(0, 0.42, -0.56);
  g.add(visor);

  const topVent = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.08, 0.5), m.dark);
  topVent.position.set(0, 0.55, 0.15);
  g.add(topVent);

  const barrel = new THREE.Group();
  for (const sx of [-0.17, 0.17]) {
    const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.08, 1.55, 8), m.dark);
    tube.rotation.x = Math.PI / 2;
    tube.position.set(sx, 0.3, -1.3);
    tube.castShadow = true;
    barrel.add(tube);
    // Cooling rings
    for (const rz of [-0.85, -1.35, -1.85]) {
      const ring = new THREE.Mesh(new THREE.CylinderGeometry(0.1, 0.1, 0.07, 8), m.secondary);
      ring.rotation.x = Math.PI / 2;
      ring.position.set(sx, 0.3, rz);
      barrel.add(ring);
    }
    // Glowing muzzle ring
    const glow = new THREE.Mesh(new THREE.TorusGeometry(0.085, 0.028, 6, 12), m.accent);
    glow.position.set(sx, 0.3, -2.08);
    barrel.add(glow);
  }
  const bridge = new THREE.Mesh(new THREE.BoxGeometry(0.44, 0.16, 0.3), m.secondary);
  bridge.position.set(0, 0.3, -0.72);
  barrel.add(bridge);
  g.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.3, -2.15);
  g.add(muzzle);

  pivot.add(g);
  return { group: g, barrel, muzzle };
}

/** Canhão de Plasma (M-02 Valquíria) — shrouded energy cannon with glowing muzzle ring & cheek cells. */
function buildPlasmaTurret(pivot: THREE.Group, m: Mats): TurretBuild {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.16, 0.5, 1.35), m.primary);
  head.position.set(0, 0.34, 0.06);
  head.castShadow = true;
  g.add(head);

  // Vertical glowing power-cell strips on the cheeks
  for (const side of [-1, 1]) {
    const cell = new THREE.Mesh(new THREE.BoxGeometry(0.08, 0.34, 0.9), m.accent);
    cell.position.set(side * 0.62, 0.34, 0.06);
    g.add(cell);
  }

  const canopy = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.16, 0.6), m.dark);
  canopy.position.set(0, 0.64, 0.3);
  g.add(canopy);

  const barrel = new THREE.Group();
  // Wide-bore rounded shroud
  const shroud = new THREE.Mesh(new THREE.CylinderGeometry(0.17, 0.2, 2.2, 12), m.dark);
  shroud.rotation.x = Math.PI / 2;
  shroud.position.set(0, 0.34, -1.75);
  shroud.castShadow = true;
  barrel.add(shroud);
  // Inner glowing plasma core
  const core = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 2.35, 8), m.accent);
  core.rotation.x = Math.PI / 2;
  core.position.set(0, 0.34, -1.8);
  barrel.add(core);
  // Illuminated muzzle ring
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.2, 0.05, 8, 14), m.accent);
  ring.position.set(0, 0.34, -2.9);
  barrel.add(ring);
  g.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.34, -2.98);
  g.add(muzzle);

  pivot.add(g);
  return { group: g, barrel, muzzle };
}

/** Trovão (P-01 Bastião) — boxy siege turret with spaced cheeks & heavy single cannon. */
function buildThunderTurret(pivot: THREE.Group, m: Mats): TurretBuild {
  const g = new THREE.Group();
  const head = new THREE.Mesh(new THREE.BoxGeometry(1.5, 0.62, 1.7), m.primary);
  head.position.set(0, 0.4, 0.08);
  head.castShadow = true;
  g.add(head);

  // Spaced angled cheek armor
  for (const side of [-1, 1]) {
    const cheek = new THREE.Mesh(new THREE.BoxGeometry(0.16, 0.5, 1.2), m.secondary);
    cheek.position.set(side * 0.82, 0.4, 0.1);
    cheek.rotation.y = side * 0.14;
    cheek.castShadow = true;
    g.add(cheek);
  }

  // Twin rear ammo bustles
  for (const side of [-1, 1]) {
    const bustle = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.46, 0.62), m.secondary);
    bustle.position.set(side * 0.42, 0.42, 1.12);
    bustle.castShadow = true;
    g.add(bustle);
  }

  const optic = new THREE.Mesh(new THREE.BoxGeometry(0.3, 0.14, 0.2), m.accent);
  optic.position.set(-0.35, 0.76, -0.4);
  g.add(optic);

  const barrel = new THREE.Group();
  // Massive single cannon
  const tube = new THREE.Mesh(new THREE.CylinderGeometry(0.19, 0.22, 2.6, 12), m.dark);
  tube.rotation.x = Math.PI / 2;
  tube.position.set(0, 0.4, -2.0);
  tube.castShadow = true;
  barrel.add(tube);
  // Square recoil shroud
  const shroud = new THREE.Mesh(new THREE.BoxGeometry(0.52, 0.52, 1.1), m.primary);
  shroud.position.set(0, 0.4, -1.6);
  shroud.castShadow = true;
  barrel.add(shroud);
  // Heavy muzzle collar
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.25, 0.25, 0.32, 12), m.secondary);
  collar.rotation.x = Math.PI / 2;
  collar.position.set(0, 0.4, -3.18);
  barrel.add(collar);
  g.add(barrel);

  const muzzle = new THREE.Object3D();
  muzzle.position.set(0, 0.4, -3.4);
  g.add(muzzle);

  pivot.add(g);
  return { group: g, barrel, muzzle };
}

export function createTankVisual(
  textures: TextureLibrary,
  paint: PaintConfig,
  showHpBar = false,
  hull: HullId = "medium"
): TankVisual {
  const root = new THREE.Group();
  const bodyPivot = new THREE.Group();
  const hullPivot = new THREE.Group();
  root.add(bodyPivot);
  bodyPivot.add(hullPivot);

  const m: Mats = {
    primary: new THREE.MeshStandardMaterial({
      color: new THREE.Color(paint.primary),
      roughness: 0.44,
      metalness: 0.34,
    }),
    secondary: new THREE.MeshStandardMaterial({
      color: new THREE.Color(paint.secondary),
      roughness: 0.56,
      metalness: 0.28,
    }),
    dark: new THREE.MeshStandardMaterial({ color: 0x262a30, roughness: 0.58, metalness: 0.55 }),
    wheel: new THREE.MeshStandardMaterial({ color: 0x3a4048, roughness: 0.72, metalness: 0.35 }),
    accent: new THREE.MeshBasicMaterial({ color: new THREE.Color(paint.accent) }),
    headlight: new THREE.MeshBasicMaterial({ color: 0xfff8dc }),
    taillight: new THREE.MeshBasicMaterial({ color: 0xef4444 }),
  };

  // Scrolling track textures (left/right independent for pivot turns)
  const leftTrackTex = textures.createTankTrack();
  const rightTrackTex = textures.createTankTrack();
  const leftTrackMat = new THREE.MeshStandardMaterial({ map: leftTrackTex, roughness: 0.92, metalness: 0.1 });
  const rightTrackMat = new THREE.MeshStandardMaterial({ map: rightTrackTex, roughness: 0.92, metalness: 0.1 });
  hullPivot.userData.trackMats = [leftTrackMat, rightTrackMat];

  // Procedural hull is shown immediately while the matching GLB loads, and
  // also remains as a fallback if a model cannot be fetched.
  if (hull === "light") buildFalcaoHull(hullPivot, m);
  else if (hull === "heavy") buildBastiaoHull(hullPivot, m, textures.barrier("hazard"));
  else buildValquiriaHull(hullPivot, m);
  bodyPivot.scale.setScalar(hullById(hull).scale);

  let disposed = false;
  let currentPaint = paint;
  let importedHullPaintMaterials: HullPaintMaterial[] = [];
  void loadHullModel(hull)
    .then((source) => {
      if (disposed) return;
      const { model, paintMaterials } = cloneHullModel(source, currentPaint, hull);
      for (const fallbackPart of [...hullPivot.children]) {
        fallbackPart.traverse((object) => {
          if (object instanceof THREE.Mesh) object.geometry.dispose();
        });
      }
      hullPivot.clear();
      hullPivot.add(model);
      importedHullPaintMaterials = paintMaterials;
    })
    .catch((error: unknown) => {
      console.warn(`Não foi possível carregar a carroceria ${hull}; usando o modelo de reserva.`, error);
    });

  // Flexible whip radio antenna
  const antenna = new THREE.Mesh(new THREE.CylinderGeometry(0.015, 0.03, 1.25, 5), m.dark);
  antenna.geometry.translate(0, 0.625, 0);
  antenna.position.set(-0.62, 1.08, 1.48);
  bodyPivot.add(antenna);

  // Carried CTF flag socket
  const flagSocket = new THREE.Object3D();
  flagSocket.position.set(0, 1.05, 1.15);
  bodyPivot.add(flagSocket);

  // Turret pivot + ring collar
  const turretPivot = new THREE.Group();
  turretPivot.position.set(0, 1.1, -0.05);
  bodyPivot.add(turretPivot);
  const collar = new THREE.Mesh(new THREE.CylinderGeometry(0.72, 0.78, 0.14, 14), m.dark);
  collar.position.y = 0.07;
  turretPivot.add(collar);

  // Build all five turrets; toggle visibility
  const railCoreMat = new THREE.MeshBasicMaterial({ color: 0x38bdf8 });
  const turrets: Record<TurretType, TurretBuild> = {
    smoky: buildSmokyTurret(turretPivot, m),
    railgun: buildRailgunTurret(turretPivot, m, railCoreMat),
    twins: buildTwinsTurret(turretPivot, m),
    plasma: buildPlasmaTurret(turretPivot, m),
    thunder: buildThunderTurret(turretPivot, m),
  };
  const barrelGroups = Object.values(turrets).map((t) => t.barrel);
  let currentTurret: TurretType = "smoky";

  // Railgun charge-up orb at rail tip
  const railChargeOrb = new THREE.Mesh(
    new THREE.SphereGeometry(0.32, 12, 10),
    new THREE.MeshBasicMaterial({ color: 0xe0f2fe, transparent: true, opacity: 0.95 })
  );
  railChargeOrb.position.set(0, 0.36, -3.65);
  railChargeOrb.visible = false;
  turrets.railgun.group.add(railChargeOrb);

  const setTurret = (type: TurretType) => {
    currentTurret = type;
    for (const key of Object.keys(turrets) as TurretType[]) {
      turrets[key].group.visible = key === type;
    }
  };

  const getMuzzle = () => turrets[currentTurret].muzzle;
  const setBarrelKick = (kick: number) => {
    for (const b of barrelGroups) b.position.z = kick;
  };

  // Active buff ground halo ring
  const buffRing = new THREE.Mesh(
    new THREE.RingGeometry(1.9, 2.15, 28),
    new THREE.MeshBasicMaterial({
      color: 0x38bdf8,
      transparent: true,
      opacity: 0.5,
      side: THREE.DoubleSide,
      depthWrite: false,
    })
  );
  buffRing.rotation.x = -Math.PI / 2;
  buffRing.position.y = 0.09;
  buffRing.visible = false;
  root.add(buffRing);

  // Optional floating health bar for bots
  let hpBarGroup: THREE.Group | null = null;
  let hpFill: THREE.Mesh | null = null;
  if (showHpBar) {
    hpBarGroup = new THREE.Group();
    hpBarGroup.position.set(0, 2.75, 0);
    const bg = new THREE.Mesh(
      new THREE.PlaneGeometry(2.3, 0.28),
      new THREE.MeshBasicMaterial({
        color: 0x0f172a,
        transparent: true,
        opacity: 0.78,
        side: THREE.DoubleSide,
        depthTest: false,
      })
    );
    hpFill = new THREE.Mesh(
      new THREE.PlaneGeometry(2.14, 0.16),
      new THREE.MeshBasicMaterial({ color: 0xef4444, side: THREE.DoubleSide, depthTest: false })
    );
    hpFill.position.z = 0.01;
    hpBarGroup.add(bg, hpFill);
    hpBarGroup.renderOrder = 20;
    bg.renderOrder = 20;
    hpFill.renderOrder = 21;
    root.add(hpBarGroup);
  }

  const setPaint = (p: PaintConfig) => {
    currentPaint = p;
    m.primary.color.set(p.primary);
    m.secondary.color.set(p.secondary);
    m.accent.color.set(p.accent);
    applyHullPaint(importedHullPaintMaterials, p);
  };

  const setHpRatio = (ratio: number, visible: boolean) => {
    if (!hpBarGroup || !hpFill) return;
    hpBarGroup.visible = visible;
    const clamped = Math.max(0.001, Math.min(1, ratio));
    hpFill.scale.x = clamped;
    hpFill.position.x = -(1 - clamped) * 1.07;
    const mat = hpFill.material as THREE.MeshBasicMaterial;
    if (clamped > 0.55) mat.color.setHex(0xef4444);
    else if (clamped > 0.25) mat.color.setHex(0xf97316);
    else mat.color.setHex(0xfacc15);
  };

  const dispose = () => {
    disposed = true;
    root.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        if (!obj.userData.sharedHullGeometry) obj.geometry.dispose();
        if (Array.isArray(obj.material)) obj.material.forEach((mm) => mm.dispose());
        else obj.material.dispose();
      }
    });
    leftTrackTex.dispose();
    rightTrackTex.dispose();
  };

  return {
    root,
    bodyPivot,
    turretPivot,
    railCoreMat,
    railChargeOrb,
    flagSocket,
    antenna,
    leftTrackTex,
    rightTrackTex,
    headlightMat: m.headlight,
    taillightMat: m.taillight,
    buffRing,
    hpBarGroup,
    hpFill,
    setTurret,
    getMuzzle,
    setBarrelKick,
    setPaint,
    setHpRatio,
    dispose,
  };
}
