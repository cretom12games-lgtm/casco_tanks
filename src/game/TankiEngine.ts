import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { SoundEngine } from "./audio";
import { buildMapScene, type BuiltMap } from "./mapBuilder";
import { MAPS } from "./maps";
import { MapCollider } from "./physics";
import { createTankVisual, type TankVisual } from "./tankMesh";
import { TextureLibrary } from "./textures";
import {
  PAINTS,
  TEAM_SIZE,
  TURRETS,
  hullById,
  type CameraMode,
  type HullId,
  type DropType,
  type HudSnapshot,
  type HudToast,
  type MapDefinition,
  type MapId,
  type PaintId,
  type SkyPreset,
  type TurretType,
} from "./types";

const TANK_RADIUS = 1.42;
const PLAYER_BASE_HP = 160;
const BOT_BASE_HP = 90;
const GRAVITY = 26;

/**
 * Parâmetros de condução de um tanque de esteiras (valores em m/s e m/s²).
 * Tanques são pesados: aceleram devagar, freiam mais forte do que aceleram,
 * giram por diferencial de esteiras e derrapam um pouco nas curvas.
 */
const PLAYER_DRIVE = {
  // Ré com a mesma velocidade e aceleração da frente (tanque simétrico).
  vMaxFwd: 14,
  vMaxRev: 14,
  accelFwd: 12,
  accelRev: 12,
  brakeDecel: 18,
  coastDecel: 16,
  pivotRate: 1.35,
  latAccel: 8.5,
  yawResponse: 4.2,
  slip: 0.085,
  grip: 3.2,
};

const BOT_DRIVE: typeof PLAYER_DRIVE = {
  vMaxFwd: 7.6,
  vMaxRev: 7.6,
  accelFwd: 2.8,
  accelRev: 2.8,
  brakeDecel: 6,
  coastDecel: 1.6,
  pivotRate: 0.95,
  latAccel: 6.2,
  yawResponse: 2.8,
  slip: 0.04,
  grip: 2.4,
};

/** Estado interno de direção por tanque (servos, inércia de giro e derrapagem). */
interface DriveState {
  throttleS: number;
  steerS: number;
  yawRate: number;
  vLat: number;
  accelPitch: number;
}

/** Move `cur` em direção a `target` no máximo `maxDelta` por passo. */
function approach(cur: number, target: number, maxDelta: number): number {
  if (cur < target) return Math.min(target, cur + maxDelta);
  return Math.max(target, cur - maxDelta);
}
const PLAYER_MAX_HP = 160;
const RAILGUN_CHARGE = 0.45;

/** Estatísticas por torre: recarga (s), dano base, velocidade do projétil, cor e tamanho. */
const TURRET_STATS: Record<
  TurretType,
  { reload: number; dmg: number; speed: number; color: number; size: number; kick: number }
> = {
  smoky: { reload: 0.92, dmg: 36, speed: 82, color: 0xffd166, size: 1, kick: 0.46 },
  railgun: { reload: 2.05, dmg: 80, speed: 0, color: 0x38bdf8, size: 1, kick: 0.72 },
  twins: { reload: 0.5, dmg: 24, speed: 92, color: 0xb4f461, size: 0.68, kick: 0.3 },
  plasma: { reload: 1.15, dmg: 45, speed: 66, color: 0x38e1ff, size: 1.25, kick: 0.5 },
  thunder: { reload: 1.7, dmg: 70, speed: 58, color: 0xff8a5c, size: 1.65, kick: 0.62 },
};

function normalizeAngle(a: number): number {
  let r = (a + Math.PI) % (Math.PI * 2);
  if (r < 0) r += Math.PI * 2;
  return r - Math.PI;
}

function moveTowardAngle(current: number, target: number, maxStep: number): number {
  const diff = normalizeAngle(target - current);
  if (Math.abs(diff) <= maxStep) return target;
  return current + Math.sign(diff) * maxStep;
}

interface TankEntity {
  id: string;
  isPlayer: boolean;
  team: "blue" | "red";
  hull: HullId;
  name: string;
  x: number;
  y: number;
  z: number;
  vy: number;
  grounded: boolean;
  yaw: number;
  turretWorldYaw: number;
  turretType: TurretType;
  speed: number;
  turnRate: number;
  pitch: number;
  roll: number;
  recoilPitch: number;
  recoilPitchVel: number;
  barrelKick: number;
  hp: number;
  maxHp: number;
  alive: boolean;
  respawnTimer: number;
  reloadTimer: number;
  chargeTimer: number;
  charging: boolean;
  visual: TankVisual;
  dustAccum: number;
  // AI fields
  waypointIdx: number;
  stuckTimer: number;
  lastCheckX: number;
  lastCheckZ: number;
  fireDelay: number;
}

interface Projectile {
  mesh: THREE.Mesh;
  pos: THREE.Vector3;
  vel: THREE.Vector3;
  owner: TankEntity;
  damage: number;
  life: number;
  color: number;
}

interface BeamEffect {
  group: THREE.Group;
  rings: THREE.Mesh[];
  mats: THREE.MeshBasicMaterial[];
  age: number;
  duration: number;
}

interface Particle {
  mesh: THREE.Mesh;
  vel: THREE.Vector3;
  age: number;
  life: number;
  startScale: number;
  endScale: number;
  gravity: number;
  mat: THREE.MeshBasicMaterial;
}

interface GoldParachute {
  group: THREE.Group;
  beacon: THREE.Mesh;
  zoneIdx: number;
  y: number;
  targetY: number;
  x: number;
  z: number;
  age: number;
}

export interface TouchInputState {
  throttle: number; // -1..1
  steer: number; // -1..1
  turretTurn: number; // -1..1
  firing: boolean;
}

const SKY_THEMES: Record<
  SkyPreset,
  {
    fogColor: number;
    fogNear: number;
    fogFar: number;
    sunColor: number;
    sunIntensity: number;
    sunPos: [number, number, number];
    hemiSky: number;
    hemiGround: number;
    hemiIntensity: number;
    windowEmissive: number;
    lampBulbEmissive: number;
    lampConeOpacity: number;
    billboardEmissive: number;
    cloudColor: number;
    cloudOpacity: number;
    valleyTint: number;
    exposure: number;
    starsVisible: boolean;
  }
> = {
  day: {
    fogColor: 0xc2e2f7,
    fogNear: 135,
    fogFar: 360,
    sunColor: 0xfff3d4,
    sunIntensity: 2.35,
    sunPos: [62, 92, 48],
    hemiSky: 0x8cc8ff,
    hemiGround: 0x627c4d,
    hemiIntensity: 1.05,
    windowEmissive: 0.0,
    lampBulbEmissive: 0.15,
    lampConeOpacity: 0.0,
    billboardEmissive: 0.08,
    cloudColor: 0xffffff,
    cloudOpacity: 0.92,
    valleyTint: 0xffffff,
    exposure: 1.08,
    starsVisible: false,
  },
  sunset: {
    fogColor: 0xe8a47c,
    fogNear: 115,
    fogFar: 330,
    sunColor: 0xffa65c,
    sunIntensity: 2.2,
    sunPos: [-95, 34, -55],
    hemiSky: 0x9c82b0,
    hemiGround: 0x5c4738,
    hemiIntensity: 0.85,
    windowEmissive: 0.65,
    lampBulbEmissive: 1.3,
    lampConeOpacity: 0.14,
    billboardEmissive: 0.42,
    cloudColor: 0xffd2b0,
    cloudOpacity: 0.88,
    valleyTint: 0xe0bba0,
    exposure: 1.02,
    starsVisible: false,
  },
  night: {
    fogColor: 0x1e324d,
    fogNear: 95,
    fogFar: 295,
    sunColor: 0x8ab4f8,
    sunIntensity: 1.05,
    sunPos: [55, 78, -60],
    hemiSky: 0x3b5985,
    hemiGround: 0x1e293b,
    hemiIntensity: 0.72,
    windowEmissive: 1.35,
    lampBulbEmissive: 2.4,
    lampConeOpacity: 0.28,
    billboardEmissive: 0.85,
    cloudColor: 0x364f70,
    cloudOpacity: 0.55,
    valleyTint: 0x5a7391,
    exposure: 1.12,
    starsVisible: true,
  },
};

export class TankiEngine {
  private container: HTMLElement;
  private minimapCanvas: HTMLCanvasElement | null = null;
  private onHudUpdate: (snap: HudSnapshot) => void;

  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private orbit: OrbitControls;
  private textures: TextureLibrary;
  private audio = new SoundEngine();

  private sunLight: THREE.DirectionalLight;
  private hemiLight: THREE.HemisphereLight;
  private muzzleLight: THREE.PointLight;
  private muzzleLightTimer = 0;
  private skyDome: THREE.Mesh;
  private sunOrb: THREE.Mesh;
  private starField: THREE.Points;
  private aimReticle: THREE.Mesh;
  private vfxGroup = new THREE.Group();
  private entitiesGroup = new THREE.Group();

  // Shared particle geometries
  private particleGeo = new THREE.DodecahedronGeometry(0.45, 0);
  private shellGeo = new THREE.SphereGeometry(0.22, 8, 6);

  // Current map & simulation state
  private mapId: MapId = "sandbox";
  private mapDef: MapDefinition = MAPS.sandbox;
  private collider!: MapCollider;
  private builtMap: BuiltMap | null = null;
  private sky: SkyPreset = "day";
  private cameraMode: CameraMode = "drive";
  private paintId: PaintId = "olive";
  private botsEnabled = true;

  private player!: TankEntity;
  private bots: TankEntity[] = [];
  private projectiles: Projectile[] = [];
  private beams: BeamEffect[] = [];
  private particles: Particle[] = [];
  private goldParachute: GoldParachute | null = null;
  private goldCooldown = 42;

  private buffs = { armor: 0, damage: 0, nitro: 0 };
  private scoreBlue = 0;
  private scoreRed = 0;
  private crystals = 0;
  private kills = 0;
  private toast: HudToast | null = null;
  private toastTimer = 0;
  private toastSeq = 0;

  // Drive camera & pointer state
  private camYaw = 0;
  private camYawOffset = 0;
  private camPitch = 0.42;
  private camDist = 18.5;
  private camShake = 0;
  private camLookTarget = new THREE.Vector3();
  private isDragging = false;
  private pointerDown = false;
  private dragStartX = 0;
  private dragStartY = 0;
  private lastPointerX = 0;
  private lastPointerY = 0;
  private pointerMovedDist = 0;
  private mouseNdc = new THREE.Vector2(0, 0);
  private aimMode: "mouse" | "manual" | "locked" = "mouse";
  private hasMouseMoved = false;
  // Mouse-lock aiming: mouse moves turret AND camera together
  private aimLocked = false;
  private pointerLocked = false;
  private sensitivity = 1.0;
  private smoothing = true;
  private turretTargetYaw = 0;
  private driveState = new WeakMap<TankEntity, DriveState>();
  // Painel de velocidade do jogador (multiplicadores sobre os valores base)
  private playerSpeedScale = 1;
  private playerAccelScale = 1;
  private playerHull: HullId = "medium";
  private raycaster = new THREE.Raycaster();
  private aimPlane = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  private timeSinceDrag = 10;

  private keys = new Set<string>();
  private touch: TouchInputState = { throttle: 0, steer: 0, turretTurn: 0, firing: false };

  private rafId = 0;
  private lastTime = 0;
  private elapsed = 0;
  private hudAccum = 0;
  private minimapAccum = 0;
  private disposed = false;

  // Scratch vectors to avoid per-frame allocations
  private tmpV1 = new THREE.Vector3();
  private tmpV2 = new THREE.Vector3();
  private tmpV3 = new THREE.Vector3();

  constructor(container: HTMLElement, onHudUpdate: (snap: HudSnapshot) => void) {
    this.container = container;
    this.onHudUpdate = onHudUpdate;

    // Renderer
    this.renderer = new THREE.WebGLRenderer({ antialias: true, powerPreference: "high-performance" });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(container.clientWidth || window.innerWidth, container.clientHeight || window.innerHeight);
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.08;
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    container.appendChild(this.renderer.domElement);

    this.textures = new TextureLibrary(this.renderer.capabilities.getMaxAnisotropy());

    // Scene
    this.scene = new THREE.Scene();
    this.scene.fog = new THREE.Fog(0xc2e2f7, 135, 360);
    this.scene.add(this.entitiesGroup, this.vfxGroup);

    // Camera
    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.camera = new THREE.PerspectiveCamera(56, aspect, 0.4, 720);

    // OrbitControls (only enabled in Explore mode)
    this.orbit = new OrbitControls(this.camera, this.renderer.domElement);
    this.orbit.enableDamping = true;
    this.orbit.dampingFactor = 0.075;
    this.orbit.minDistance = 8;
    this.orbit.maxDistance = 152;
    this.orbit.maxPolarAngle = Math.PI * 0.475;
    this.orbit.minPolarAngle = 0.14;
    this.orbit.enabled = false;

    // Lights
    this.hemiLight = new THREE.HemisphereLight(0x8cc8ff, 0x627c4d, 1.05);
    this.scene.add(this.hemiLight);

    this.sunLight = new THREE.DirectionalLight(0xfff3d4, 2.35);
    this.sunLight.castShadow = true;
    this.sunLight.shadow.mapSize.set(2048, 2048);
    this.sunLight.shadow.camera.near = 10;
    this.sunLight.shadow.camera.far = 260;
    const d = 66;
    this.sunLight.shadow.camera.left = -d;
    this.sunLight.shadow.camera.right = d;
    this.sunLight.shadow.camera.top = d;
    this.sunLight.shadow.camera.bottom = -d;
    this.sunLight.shadow.bias = -0.00055;
    this.sunLight.shadow.normalBias = 0.035;
    this.scene.add(this.sunLight);

    this.muzzleLight = new THREE.PointLight(0xffd27d, 0, 18, 1.8);
    this.scene.add(this.muzzleLight);

    // Sky dome
    this.skyDome = new THREE.Mesh(
      new THREE.SphereGeometry(420, 24, 16),
      new THREE.MeshBasicMaterial({
        map: this.textures.skyDome("day"),
        side: THREE.BackSide,
        fog: false,
        depthWrite: false,
      })
    );
    this.scene.add(this.skyDome);

    // Visible sun / moon disc aligned with directional light
    this.sunOrb = new THREE.Mesh(
      new THREE.SphereGeometry(14, 18, 14),
      new THREE.MeshBasicMaterial({ color: 0xfff8dc, fog: false, depthWrite: false })
    );
    this.scene.add(this.sunOrb);

    // Subtle stars for night theme
    const starPositions = new Float32Array(360 * 3);
    for (let i = 0; i < 360; i++) {
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.44;
      const r = 370;
      starPositions[i * 3] = r * Math.sin(phi) * Math.cos(theta);
      starPositions[i * 3 + 1] = r * Math.cos(phi);
      starPositions[i * 3 + 2] = r * Math.sin(phi) * Math.sin(theta);
    }
    const starGeo = new THREE.BufferGeometry();
    starGeo.setAttribute("position", new THREE.BufferAttribute(starPositions, 3));
    this.starField = new THREE.Points(
      starGeo,
      new THREE.PointsMaterial({ color: 0xe2e8f0, size: 1.8, fog: false, transparent: true, opacity: 0.85 })
    );
    this.starField.visible = false;
    this.scene.add(this.starField);

    // Subtle ground aim reticle
    this.aimReticle = new THREE.Mesh(
      new THREE.RingGeometry(0.68, 0.92, 24),
      new THREE.MeshBasicMaterial({
        color: 0x7cff3a,
        transparent: true,
        opacity: 0.72,
        side: THREE.DoubleSide,
        depthWrite: false,
      })
    );
    this.aimReticle.rotation.x = -Math.PI / 2;
    this.aimReticle.visible = false;
    this.scene.add(this.aimReticle);

    // Load initial map
    this.loadMap("sandbox");
    this.applySky("day");
    this.bindEvents();

    this.lastTime = performance.now();
    this.emitHud();
    this.loop(this.lastTime);
  }

  public setMinimapCanvas(canvas: HTMLCanvasElement | null) {
    this.minimapCanvas = canvas;
    if (canvas) this.drawMinimap();
  }

  public setTouchInput(patch: Partial<TouchInputState>) {
    Object.assign(this.touch, patch);
  }

  public triggerFire() {
    this.audio.unlock();
    if (this.cameraMode === "drive") {
      this.tryFire(this.player);
    }
  }

  public setMap(id: MapId) {
    if (id === this.mapId) return;
    this.audio.unlock();
    this.loadMap(id);
    this.pushToast(`Mapa: ${this.mapDef.name}`, "info");
    this.emitHud();
  }

  public setSky(preset: SkyPreset) {
    this.audio.unlock();
    this.sky = preset;
    this.applySky(preset);
    this.emitHud();
  }

  public setCameraMode(mode: CameraMode) {
    if (mode === this.cameraMode) return;
    this.audio.unlock();
    this.cameraMode = mode;
    this.orbit.enabled = mode === "explore";
    if (mode === "explore" && this.aimLocked) this.exitAimLock();
    if (mode === "explore") {
      const [px, py, pz] = this.mapDef.exploreCamera.pos;
      const [tx, ty, tz] = this.mapDef.exploreCamera.target;
      this.camera.position.set(px, py, pz);
      this.orbit.target.set(tx, ty, tz);
      this.orbit.update();
      this.aimReticle.visible = false;
      this.pushToast("Modo Câmera Livre — explore o mapa 3D", "info");
    } else {
      this.camYaw = this.player.yaw;
      this.camYawOffset = 0;
      this.snapDriveCamera();
      this.pushToast("Modo Tanque — WASD para dirigir", "green");
    }
    this.emitHud();
  }

  public setTurret(type: TurretType) {
    this.audio.unlock();
    if (this.player.turretType === type) return;
    this.player.turretType = type;
    this.player.charging = false;
    this.player.chargeTimer = 0;
    this.player.visual.railChargeOrb.visible = false;
    this.player.visual.setTurret(type);
    this.emitHud();
  }

  public setPaint(id: PaintId) {
    this.paintId = id;
    const cfg = PAINTS.find((p) => p.id === id) ?? PAINTS[0];
    this.player.visual.setPaint(cfg);
    this.emitHud();
  }

  public setBotsEnabled(enabled: boolean) {
    this.botsEnabled = enabled;
    for (const b of this.bots) {
      b.visual.root.visible = enabled && b.alive;
    }
    this.emitHud();
  }

  public toggleMute() {
    this.audio.unlock();
    this.audio.setMuted(!this.audio.isMuted());
    this.emitHud();
  }

  /** Alterna o modo "Mira Travada": o mouse centralizado gira torre + câmera juntas. */
  public toggleAimLock() {
    this.audio.unlock();
    if (this.cameraMode !== "drive") {
      this.pushToast("Ative o modo Dirigir para travar a mira", "info", 2.0);
      return;
    }
    if (this.aimLocked) this.exitAimLock();
    else this.enterAimLock();
  }

  private enterAimLock() {
    this.aimLocked = true;
    this.aimMode = "locked";
    this.turretTargetYaw = this.player.turretWorldYaw;
    this.camYawOffset = normalizeAngle(this.player.turretWorldYaw - this.camYaw);
    this.hasMouseMoved = true;
    this.isDragging = false;
    this.aimReticle.visible = false;
    const dom = this.renderer.domElement as HTMLElement & { requestPointerLock?: () => void };
    try {
      dom.requestPointerLock?.();
    } catch {
      // Pointer lock indisponível — seguimos com deltas relativos mesmo assim
    }
    this.pushToast("Mouse travado — torre e câmera juntas. ESC para soltar", "info", 2.8);
    this.emitHud();
  }

  private exitAimLock() {
    this.aimLocked = false;
    this.aimMode = "mouse";
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }
    this.camYawOffset = normalizeAngle(this.player.turretWorldYaw - this.camYaw);
    this.hasMouseMoved = false;
    this.emitHud();
  }

  /** Velocidade máxima do jogador (frente e ré), como multiplicador de 0,3x a 3x. */
  public setPlayerSpeedScale(value: number) {
    this.playerSpeedScale = Math.max(0.3, Math.min(3, value));
    this.emitHud();
  }

  /** Aceleração e frenagem do jogador (frente e ré), como multiplicador de 0,3x a 3x. */
  public setPlayerAccelScale(value: number) {
    this.playerAccelScale = Math.max(0.3, Math.min(3, value));
    this.emitHud();
  }

  /** Troca a carroceria do jogador. Aplica na hora, sem reiniciar a partida. */
  public setPlayerHull(id: HullId) {
    if (this.playerHull === id) return;
    this.playerHull = id;
    const hull = hullById(id);
    if (this.player) {
      // Equipa a torre assinatura do modelo aprovado
      this.player.turretType = hull.defaultTurret;
      this.player.charging = false;
      this.player.chargeTimer = 0;
      this.player.visual.railChargeOrb.visible = false;
      this.applyHull(this.player, id, true);
    }
    this.pushToast(`${hull.tankName} (${hull.label}) · ${hull.kmh} km/h`, "info", 2.2);
    this.emitHud();
  }

  public setSensitivity(value: number) {
    this.sensitivity = Math.max(0.35, Math.min(2.6, value));
    this.emitHud();
  }

  public setSmoothing(value: boolean) {
    this.smoothing = value;
    this.emitHud();
  }

  /** Suaviza (damping) um ângulo em direção ao alvo — evita o "tranco" na mira. */
  private dampAngle(cur: number, target: number, k: number, dt: number): number {
    const diff = normalizeAngle(target - cur);
    // Velocidade proporcional ao erro, com teto: rápido de longe, macio perto do alvo.
    const speed = Math.min(k, Math.abs(diff) * 6.5) * this.sensitivity;
    return moveTowardAngle(cur, target, speed * dt);
  }

  public resetPlayer() {
    this.audio.unlock();
    const sp = this.mapDef.playerSpawn;
    this.player.x = sp.x;
    this.player.y = sp.y;
    this.player.z = sp.z;
    this.player.vy = 0;
    this.player.speed = 0;
    this.player.yaw = sp.yaw;
    this.player.turretWorldYaw = sp.yaw;
    this.player.hp = this.player.maxHp;
    this.player.alive = true;
    this.player.respawnTimer = 0;
    this.player.charging = false;
    this.player.visual.root.visible = true;
    this.camYaw = sp.yaw;
    this.camYawOffset = 0;
    this.returnRedFlagHome();
    if (this.cameraMode === "drive") this.snapDriveCamera();
    this.spawnBurst(new THREE.Vector3(sp.x, sp.y + 1, sp.z), 0x7cff3a, 14, 1.0);
    this.emitHud();
  }

  public triggerGoldBoxDrop() {
    this.audio.unlock();
    if (!this.builtMap) return;
    const goldIdx = this.builtMap.dropZones.findIndex((d) => d.spec.type === "gold");
    if (goldIdx === -1) return;
    const zone = this.builtMap.dropZones[goldIdx];
    if (this.goldParachute || zone.active) return;

    const g = new THREE.Group();
    const boxMat = new THREE.MeshStandardMaterial({
      map: this.textures.dropIcon("gold", false),
      emissive: new THREE.Color(0xfbbf24),
      emissiveIntensity: 0.6,
      metalness: 0.65,
      roughness: 0.25,
    });
    const crate = new THREE.Mesh(new THREE.BoxGeometry(1.3, 1.3, 1.3), boxMat);
    crate.castShadow = true;
    g.add(crate);

    // Classic dome parachute canopy
    const canopyMat = new THREE.MeshLambertMaterial({
      color: 0xfef3c7,
      side: THREE.DoubleSide,
    });
    const canopy = new THREE.Mesh(
      new THREE.SphereGeometry(2.8, 12, 8, 0, Math.PI * 2, 0, Math.PI * 0.48),
      canopyMat
    );
    canopy.position.y = 4.6;
    g.add(canopy);

    const trim = new THREE.Mesh(
      new THREE.TorusGeometry(2.75, 0.14, 6, 16),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b })
    );
    trim.rotation.x = Math.PI / 2;
    trim.position.y = 4.75;
    g.add(trim);

    // 4 suspension cords accurately connecting crate corners to parachute rim
    const cordMat = new THREE.MeshBasicMaterial({ color: 0x334155 });
    const upAxis = new THREE.Vector3(0, 1, 0);
    for (let i = 0; i < 4; i++) {
      const ang = (i * Math.PI) / 2 + Math.PI / 4;
      const pBot = new THREE.Vector3(Math.cos(ang) * 0.58, 0.62, Math.sin(ang) * 0.58);
      const pTop = new THREE.Vector3(Math.cos(ang) * 2.55, 4.72, Math.sin(ang) * 2.55);
      const diff = pTop.clone().sub(pBot);
      const len = diff.length();
      const cord = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, len, 4), cordMat);
      cord.position.copy(pBot).addScaledVector(diff, 0.5);
      cord.quaternion.setFromUnitVectors(upAxis, diff.normalize());
      g.add(cord);
    }

    const startY = zone.spec.y + 44;
    g.position.set(zone.spec.x, startY, zone.spec.z);
    this.vfxGroup.add(g);

    // Towering golden beacon pillar over drop pad
    const beacon = new THREE.Mesh(
      new THREE.CylinderGeometry(1.15, 1.45, 50, 16, 1, true),
      new THREE.MeshBasicMaterial({
        color: 0xfbbf24,
        transparent: true,
        opacity: 0.24,
        side: THREE.DoubleSide,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
      })
    );
    beacon.position.set(zone.spec.x, zone.spec.y + 25, zone.spec.z);
    this.vfxGroup.add(beacon);

    zone.ring.visible = true;
    this.goldParachute = {
      group: g,
      beacon,
      zoneIdx: goldIdx,
      y: startY,
      targetY: zone.spec.y + 1.25,
      x: zone.spec.x,
      z: zone.spec.z,
      age: 0,
    };

    this.audio.playGoldSiren();
    this.pushToast("CAIXA DOURADA A CAMINHO!", "gold", 3.6);
    this.emitHud();
  }

  private clearDynamicVfx() {
    for (const p of this.projectiles) {
      this.vfxGroup.remove(p.mesh);
      (p.mesh.material as THREE.Material).dispose();
    }
    this.projectiles = [];

    for (const b of this.beams) {
      this.vfxGroup.remove(b.group);
      b.group.traverse((o) => {
        if (o instanceof THREE.Mesh) o.geometry.dispose();
      });
      b.mats.forEach((m) => m.dispose());
    }
    this.beams = [];

    for (const pt of this.particles) {
      this.vfxGroup.remove(pt.mesh);
      pt.mat.dispose();
    }
    this.particles = [];

    this.disposeGoldParachute();
  }

  private disposeGoldParachute() {
    if (!this.goldParachute) return;
    const { group, beacon } = this.goldParachute;
    this.vfxGroup.remove(group, beacon);
    group.traverse((o) => {
      if (o instanceof THREE.Mesh) {
        o.geometry.dispose();
        if (Array.isArray(o.material)) o.material.forEach((m) => m.dispose());
        else o.material.dispose();
      }
    });
    beacon.geometry.dispose();
    (beacon.material as THREE.Material).dispose();
    this.goldParachute = null;
  }

  private hullRadius(tank: TankEntity): number {
    return TANK_RADIUS * hullById(tank.hull).scale;
  }

  private applyHull(tank: TankEntity, id: HullId, keepRatio: boolean) {
    const hull = hullById(id);
    const base = tank.isPlayer ? PLAYER_BASE_HP : BOT_BASE_HP;
    const ratio = keepRatio && tank.maxHp > 0 ? tank.hp / tank.maxHp : 1;
    const changed = tank.hull !== id;
    tank.hull = id;
    tank.maxHp = Math.round(base * hull.hpMul);
    tank.hp = Math.max(1, Math.round(tank.maxHp * ratio));
    if (changed && tank.visual) this.rebuildTankVisual(tank);
  }

  /** Reconstrói o visual 3D completo do tanque (chassi + torres) ao trocar de modelo. */
  private rebuildTankVisual(tank: TankEntity) {
    const paint = tank.isPlayer
      ? PAINTS.find((p) => p.id === this.paintId) ?? PAINTS[0]
      : tank.team === "blue"
        ? PAINTS.find((p) => p.id === "cobalt")!
        : PAINTS.find((p) => p.id === "ruby")!;
    this.entitiesGroup.remove(tank.visual.root);
    tank.visual.dispose();
    const v = createTankVisual(this.textures, paint, !tank.isPlayer, tank.hull);
    v.setTurret(tank.turretType);
    tank.visual = v;
    this.entitiesGroup.add(v.root);
    v.root.visible = tank.isPlayer ? tank.alive : this.botsEnabled && tank.alive;
    this.syncTankTransform(tank);
  }

  private loadMap(id: MapId) {
    this.mapId = id;
    this.mapDef = MAPS[id];

    // Cleanup old map & entities
    this.clearDynamicVfx();
    if (this.builtMap) {
      this.scene.remove(this.builtMap.root);
      this.builtMap.dispose();
      this.builtMap = null;
    }
    if (this.player) {
      this.entitiesGroup.remove(this.player.visual.root);
      this.player.visual.dispose();
    }
    for (const b of this.bots) {
      this.entitiesGroup.remove(b.visual.root);
      b.visual.dispose();
    }
    this.bots = [];

    // Build map & collider
    this.collider = new MapCollider(this.mapDef);
    this.builtMap = buildMapScene(this.mapDef, this.textures);
    this.scene.add(this.builtMap.root);
    this.applySky(this.sky);

    // Spawn player
    const paint = PAINTS.find((p) => p.id === this.paintId) ?? PAINTS[0];
    const sp = this.mapDef.playerSpawn;
    const prevTurret = this.player?.turretType ?? hullById(this.playerHull).defaultTurret;
    const pVisual = createTankVisual(this.textures, paint, false, this.playerHull);
    pVisual.setTurret(prevTurret);
    this.entitiesGroup.add(pVisual.root);
    this.player = {
      id: "player",
      isPlayer: true,
      team: "blue",
      hull: this.playerHull,
      name: "Você",
      x: sp.x,
      y: sp.y,
      z: sp.z,
      vy: 0,
      grounded: true,
      yaw: sp.yaw,
      turretWorldYaw: sp.yaw,
      turretType: prevTurret,
      speed: 0,
      turnRate: 0,
      pitch: 0,
      roll: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
      barrelKick: 0,
      hp: PLAYER_MAX_HP,
      maxHp: PLAYER_MAX_HP,
      alive: true,
      respawnTimer: 0,
      reloadTimer: 0,
      chargeTimer: 0,
      charging: false,
      visual: pVisual,
      dustAccum: 0,
      waypointIdx: 0,
      stuckTimer: 0,
      lastCheckX: sp.x,
      lastCheckZ: sp.z,
      fireDelay: 0,
    };
    this.applyHull(this.player, this.playerHull, false);
    this.syncTankTransform(this.player);

    // Equipe de até 3 por lado: o jogador conta como 1 azul, o restante são bots.
    const bluePaint = PAINTS.find((p) => p.id === "cobalt")!;
    const redPaint = PAINTS.find((p) => p.id === "ruby")!;
    const hullCycle: HullId[] = ["light", "medium", "heavy"];
    const blueNames = ["Aliado 1", "Aliado 2"];
    const redNames = ["Rival 1", "Rival 2", "Rival 3"];

    for (let slot = 0; slot < TEAM_SIZE - 1; slot++) {
      this.spawnBot("blue", slot, bluePaint, blueNames[slot] ?? `Aliado ${slot + 1}`, hullCycle[(slot + 1) % 3]);
    }
    for (let slot = 0; slot < TEAM_SIZE; slot++) {
      this.spawnBot("red", slot, redPaint, redNames[slot] ?? `Rival ${slot + 1}`, hullCycle[slot]);
    }

    this.buffs = { armor: 0, damage: 0, nitro: 0 };
    this.goldCooldown = 40;
    this.camYaw = sp.yaw;
    this.camYawOffset = 0;
    this.camPitch = 0.4;
    this.camDist = 18.5;

    if (this.cameraMode === "drive") {
      this.snapDriveCamera();
    } else {
      const [px, py, pz] = this.mapDef.exploreCamera.pos;
      const [tx, ty, tz] = this.mapDef.exploreCamera.target;
      this.camera.position.set(px, py, pz);
      this.orbit.target.set(tx, ty, tz);
    }
  }

  private spawnBot(
    team: "blue" | "red",
    slot: number,
    paint: (typeof PAINTS)[number],
    name: string,
    hull: HullId
  ) {
    const anchor = team === "red"
      ? this.mapDef.botSpawns[slot % Math.max(1, this.mapDef.botSpawns.length)]
      : this.mapDef.playerSpawn;
    const side = slot % 2 === 0 ? 1 : -1;
    const offset = 5.2 + slot * 3.4;
    const yaw = anchor.yaw;
    const x = anchor.x + Math.cos(yaw) * side * offset;
    const z = anchor.z - Math.sin(yaw) * side * offset;
    const visual = createTankVisual(this.textures, paint, true, hull);
    const tType: TurretType = hullById(hull).defaultTurret;
    visual.setTurret(tType);
    visual.root.visible = this.botsEnabled;
    this.entitiesGroup.add(visual.root);
    const bot: TankEntity = {
      id: `${team}-${slot}`,
      isPlayer: false,
      team,
      hull,
      name,
      x,
      y: anchor.y,
      z,
      vy: 0,
      grounded: true,
      yaw,
      turretWorldYaw: yaw,
      turretType: tType,
      speed: 0,
      turnRate: 0,
      pitch: 0,
      roll: 0,
      recoilPitch: 0,
      recoilPitchVel: 0,
      barrelKick: 0,
      hp: BOT_BASE_HP,
      maxHp: BOT_BASE_HP,
      alive: true,
      respawnTimer: 0,
      reloadTimer: 1.2 + slot * 0.55,
      chargeTimer: 0,
      charging: false,
      visual,
      dustAccum: 0,
      waypointIdx: (slot * 3 + (team === "blue" ? 2 : 1)) % this.mapDef.waypoints.length,
      stuckTimer: 0,
      lastCheckX: x,
      lastCheckZ: z,
      fireDelay: 1.6 + slot * 0.7,
    };
    this.applyHull(bot, hull, false);
    this.syncTankTransform(bot);
    this.bots.push(bot);
  }

  private teamHud() {
    const members = [this.player, ...this.bots].filter(Boolean);
    return members.map((t) => ({
      id: t.id,
      name: t.name,
      team: t.team,
      isPlayer: t.isPlayer,
      hull: t.hull,
      hp: Math.ceil(t.hp),
      maxHp: t.maxHp,
      alive: t.alive,
    }));
  }

  private applySky(preset: SkyPreset) {
    const t = SKY_THEMES[preset];
    this.scene.fog = new THREE.Fog(t.fogColor, t.fogNear, t.fogFar);
    this.sunLight.color.setHex(t.sunColor);
    this.sunLight.intensity = t.sunIntensity;
    this.sunLight.position.set(...t.sunPos);
    this.hemiLight.color.setHex(t.hemiSky);
    this.hemiLight.groundColor.setHex(t.hemiGround);
    this.hemiLight.intensity = t.hemiIntensity;
    this.renderer.toneMappingExposure = t.exposure;
    this.starField.visible = t.starsVisible;

    const skyMat = this.skyDome.material as THREE.MeshBasicMaterial;
    skyMat.map = this.textures.skyDome(preset);
    skyMat.needsUpdate = true;

    const sunDir = new THREE.Vector3(...t.sunPos).normalize();
    this.sunOrb.position.copy(sunDir).multiplyScalar(340);
    (this.sunOrb.material as THREE.MeshBasicMaterial).color.setHex(
      preset === "day" ? 0xfff8dc : preset === "sunset" ? 0xffb366 : 0xe2ecff
    );
    this.sunOrb.scale.setScalar(preset === "sunset" ? 1.55 : preset === "night" ? 0.72 : 1.0);

    if (this.builtMap) {
      this.builtMap.windowMat.emissiveIntensity = t.windowEmissive;
      this.builtMap.lampBulbMat.emissiveIntensity = t.lampBulbEmissive;
      this.builtMap.lampConeMat.opacity = t.lampConeOpacity;
      this.builtMap.cloudMat.color.setHex(t.cloudColor);
      this.builtMap.cloudMat.opacity = t.cloudOpacity;
      this.builtMap.valleyMat.color.setHex(t.valleyTint);
      for (const bm of this.builtMap.billboardMats) {
        bm.emissiveIntensity = t.billboardEmissive;
      }
    }
  }

  private pushToast(text: string, tone: HudToast["tone"], duration = 2.4) {
    this.toastSeq++;
    this.toast = { id: this.toastSeq, text, tone };
    this.toastTimer = duration;
    this.emitHud();
  }

  private returnRedFlagHome() {
    if (!this.builtMap) return;
    const rf = this.builtMap.flags.red;
    if (rf.state !== "home") {
      rf.state = "home";
      this.builtMap.root.add(rf.poleGroup);
      rf.poleGroup.position.copy(rf.homePos);
      rf.poleGroup.scale.setScalar(1);
    }
  }

  private snapDriveCamera() {
    const p = this.player;
    this.camLookTarget.set(p.x, p.y + 1.85, p.z);
    const totalYaw = this.camYaw + this.camYawOffset;
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    this.camera.position.set(
      this.camLookTarget.x + Math.sin(totalYaw) * horiz,
      this.camLookTarget.y + vert,
      this.camLookTarget.z + Math.cos(totalYaw) * horiz
    );
    this.camera.lookAt(this.camLookTarget);
  }

  private bindEvents() {
    window.addEventListener("resize", this.handleResize);
    window.addEventListener("keydown", this.handleKeyDown);
    window.addEventListener("keyup", this.handleKeyUp);

    const dom = this.renderer.domElement;
    dom.addEventListener("pointerdown", this.handlePointerDown);
    window.addEventListener("pointermove", this.handlePointerMove);
    window.addEventListener("pointerup", this.handlePointerUp);
    dom.addEventListener("wheel", this.handleWheel, { passive: false });
    dom.addEventListener("contextmenu", this.handleContextMenu);
    document.addEventListener("pointerlockchange", this.handlePointerLockChange);
  }

  private handlePointerLockChange = () => {
    this.pointerLocked = document.pointerLockElement === this.renderer.domElement;
    // ESC (ou perda de foco) solta a mira travada
    if (!this.pointerLocked && this.aimLocked) this.exitAimLock();
  };

  private handleResize = () => {
    if (this.disposed) return;
    const w = this.container.clientWidth || window.innerWidth;
    const h = Math.max(1, this.container.clientHeight || window.innerHeight);
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(w, h);
  };

  private handleContextMenu = (e: MouseEvent) => {
    e.preventDefault();
  };

  private handleKeyDown = (e: KeyboardEvent) => {
    const target = e.target as HTMLElement | null;
    if (target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA")) return;

    const code = e.code;
    if (
      ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Space"].includes(code)
    ) {
      e.preventDefault();
    }
    this.audio.unlock();
    this.keys.add(code);

    if (code === "KeyV") {
      this.setCameraMode(this.cameraMode === "drive" ? "explore" : "drive");
    } else if (/^Digit[1-5]$/.test(code)) {
      const idx = Number(code.slice(5)) - 1;
      const meta = TURRETS[idx];
      if (meta) this.setTurret(meta.id);
    } else if (code === "KeyC" && this.cameraMode === "drive") {
      this.aimMode = "manual";
      this.player.turretWorldYaw = this.player.yaw;
      this.camYawOffset = 0;
    } else if (code === "KeyM") {
      this.toggleMute();
    } else if (code === "KeyT") {
      this.toggleAimLock();
    } else if (code === "Space" && this.cameraMode === "drive") {
      this.tryFire(this.player);
    }
  };

  private handleKeyUp = (e: KeyboardEvent) => {
    this.keys.delete(e.code);
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.audio.unlock();
    if (this.cameraMode !== "drive") return;
    this.pointerDown = true;
    this.isDragging = false;
    this.dragStartX = e.clientX;
    this.dragStartY = e.clientY;
    this.lastPointerX = e.clientX;
    this.lastPointerY = e.clientY;
    this.pointerMovedDist = 0;
    this.updateMouseNdc(e);
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.cameraMode !== "drive") return;

    // Modo mira travada: deltas relativos controlam torre + câmera juntas
    if (this.aimLocked) {
      const dx = e.movementX ?? e.clientX - this.lastPointerX;
      const dy = e.movementY ?? e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      const yawStep = 0.0026 * this.sensitivity;
      const pitchStep = 0.0016 * this.sensitivity;
      this.player.turretWorldYaw = normalizeAngle(this.player.turretWorldYaw - dx * yawStep);
      this.turretTargetYaw = this.player.turretWorldYaw;
      this.camPitch = Math.max(0.14, Math.min(1.15, this.camPitch + dy * pitchStep));
      return;
    }

    const prevX = this.mouseNdc.x;
    const prevY = this.mouseNdc.y;
    this.updateMouseNdc(e);

    if (this.pointerDown) {
      const dx = e.clientX - this.lastPointerX;
      const dy = e.clientY - this.lastPointerY;
      this.lastPointerX = e.clientX;
      this.lastPointerY = e.clientY;
      this.pointerMovedDist = Math.hypot(e.clientX - this.dragStartX, e.clientY - this.dragStartY);
      if (this.pointerMovedDist > 6 || e.buttons === 2) {
        this.isDragging = true;
        this.camYawOffset -= dx * 0.0058;
        this.camPitch = Math.max(0.14, Math.min(1.18, this.camPitch + dy * 0.0046));
        this.timeSinceDrag = 0;
      }
    } else if (Math.hypot(this.mouseNdc.x - prevX, this.mouseNdc.y - prevY) > 0.003) {
      this.aimMode = "mouse";
      this.hasMouseMoved = true;
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    if (this.cameraMode !== "drive") {
      this.pointerDown = false;
      this.isDragging = false;
      return;
    }
    if (this.pointerDown && !this.isDragging && e.button === 0 && this.pointerMovedDist <= 6) {
      this.tryFire(this.player);
    }
    this.pointerDown = false;
    this.isDragging = false;
  };

  private handleWheel = (e: WheelEvent) => {
    if (this.cameraMode !== "drive") return;
    e.preventDefault();
    this.camDist = Math.max(9.5, Math.min(34, this.camDist + e.deltaY * 0.015));
  };

  private updateMouseNdc(e: PointerEvent) {
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.mouseNdc.x = ((e.clientX - rect.left) / Math.max(1, rect.width)) * 2 - 1;
    this.mouseNdc.y = -((e.clientY - rect.top) / Math.max(1, rect.height)) * 2 + 1;
  }

  private tryFire(tank: TankEntity) {
    if (!tank.alive || tank.reloadTimer > 0 || tank.charging) return;

    if (tank.turretType === "railgun") {
      tank.charging = true;
      tank.chargeTimer = RAILGUN_CHARGE;
      tank.visual.railChargeOrb.visible = true;
      if (tank.isPlayer) this.audio.playRailgunCharge();
    } else {
      this.executeProjectileShot(tank);
    }
  }

  private executeProjectileShot(tank: TankEntity) {
    const stats = TURRET_STATS[tank.turretType];
    tank.reloadTimer = tank.isPlayer ? stats.reload : stats.reload * 2.4 + Math.random() * 0.8;
    tank.barrelKick = stats.kick;
    tank.recoilPitchVel += 0.9 + stats.kick;
    tank.speed -= 0.4 + stats.kick * 0.6;

    tank.visual.root.updateMatrixWorld(true);
    const muzzle = new THREE.Vector3();
    tank.visual.getMuzzle().getWorldPosition(muzzle);

    const dir = new THREE.Vector3(-Math.sin(tank.turretWorldYaw), 0, -Math.cos(tank.turretWorldYaw));
    if (!tank.isPlayer) {
      // Gentle inaccuracy so rival bots feel lively and fair
      const jitter = (Math.random() - 0.5) * 0.09;
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), jitter);
      // Match player vertical offset slightly when shooting across elevation
      const dist = Math.hypot(this.player.x - tank.x, this.player.z - tank.z);
      if (dist > 3) {
        dir.y = Math.max(-0.22, Math.min(0.22, (this.player.y - tank.y) / dist));
        dir.normalize();
      }
    } else {
      // Classic Tanki Online vertical auto-aim toward aligned bot across elevations
      let snapped = false;
      if (this.botsEnabled) {
        let bestDist = Infinity;
        let bestPitch = 0;
        for (const b of this.bots) {
          if (!b.alive) continue;
          const bdx = b.x - muzzle.x;
          const bdz = b.z - muzzle.z;
          const hDist = Math.hypot(bdx, bdz);
          if (hDist < 2 || hDist > 90) continue;
          const angDiff = Math.abs(normalizeAngle(Math.atan2(-bdx, -bdz) - tank.turretWorldYaw));
          if (angDiff < 0.08 && hDist < bestDist) {
            bestDist = hDist;
            bestPitch = Math.max(-0.26, Math.min(0.26, (b.y + 1.0 - muzzle.y) / hDist));
            snapped = true;
          }
        }
        if (snapped) {
          dir.y = bestPitch;
          dir.normalize();
        }
      }
      if (!snapped && this.aimReticle.visible) {
        const hDist = Math.hypot(this.aimReticle.position.x - muzzle.x, this.aimReticle.position.z - muzzle.z);
        if (hDist > 5) {
          dir.y = Math.max(-0.2, Math.min(0.2, (this.aimReticle.position.y + 1.0 - muzzle.y) / hDist));
          dir.normalize();
        }
      }
    }

    const dmgBoost = tank.isPlayer && this.buffs.damage > 0 ? 2 : 1;
    const baseDmg = (tank.isPlayer ? stats.dmg : stats.dmg * 0.4) * hullById(tank.hull).dmgMul;
    const color = tank.isPlayer
      ? dmgBoost > 1
        ? 0xff4d6d
        : stats.color
      : 0xff6b4a;

    const mat = new THREE.MeshBasicMaterial({ color });
    const mesh = new THREE.Mesh(this.shellGeo, mat);
    mesh.scale.setScalar(stats.size);
    mesh.position.copy(muzzle);
    this.vfxGroup.add(mesh);

    this.projectiles.push({
      mesh,
      pos: muzzle.clone(),
      vel: dir.multiplyScalar(tank.isPlayer ? stats.speed : stats.speed * 0.66),
      owner: tank,
      damage: baseDmg * dmgBoost,
      life: 1.9,
      color,
    });

    this.spawnBurst(muzzle, color, 7, 0.4 + stats.size * 0.22);
    this.muzzleLight.color.setHex(color);
    this.muzzleLight.position.copy(muzzle);
    this.muzzleLight.intensity = 8 + stats.size * 4;
    this.muzzleLightTimer = 0.08;

    if (tank.isPlayer) {
      this.camShake = Math.max(this.camShake, 0.14 + stats.kick * 0.35);
      this.audio.playSmoky(0.7 + stats.size * 0.15);
    } else {
      const d = Math.hypot(tank.x - this.player.x, tank.z - this.player.z);
      if (d < 55) this.audio.playSmoky(Math.max(0.12, 0.42 * (1 - d / 55)));
    }
  }

  private executeRailgunShot(tank: TankEntity) {
    tank.charging = false;
    tank.chargeTimer = 0;
    tank.visual.railChargeOrb.visible = false;
    tank.reloadTimer = tank.isPlayer
      ? TURRET_STATS.railgun.reload
      : TURRET_STATS.railgun.reload * 1.9 + Math.random() * 1.1;
    tank.barrelKick = TURRET_STATS.railgun.kick;
    tank.recoilPitchVel += 2.75;
    tank.speed -= 3.1; // iconic Tanki Railgun knockback!

    tank.visual.root.updateMatrixWorld(true);
    const muzzle = new THREE.Vector3();
    tank.visual.getMuzzle().getWorldPosition(muzzle);
    const dir = new THREE.Vector3(-Math.sin(tank.turretWorldYaw), 0, -Math.cos(tank.turretWorldYaw));
    if (!tank.isPlayer) {
      const dist = Math.hypot(this.player.x - tank.x, this.player.z - tank.z);
      if (dist > 3) {
        dir.y = Math.max(-0.22, Math.min(0.22, (this.player.y - tank.y) / dist));
        dir.normalize();
      }
      dir.applyAxisAngle(new THREE.Vector3(0, 1, 0), (Math.random() - 0.5) * 0.11);
    } else if (this.botsEnabled) {
      // Classic Tanki Online vertical auto-aim toward aligned target across ramps/tiers
      let bestDist = Infinity;
      let bestPitch = 0;
      for (const b of this.bots) {
        if (!b.alive) continue;
        const bdx = b.x - muzzle.x;
        const bdz = b.z - muzzle.z;
        const hDist = Math.hypot(bdx, bdz);
        if (hDist < 2 || hDist > 125) continue;
        const angDiff = Math.abs(normalizeAngle(Math.atan2(-bdx, -bdz) - tank.turretWorldYaw));
        if (angDiff < 0.09 && hDist < bestDist) {
          bestDist = hDist;
          bestPitch = Math.max(-0.28, Math.min(0.28, (b.y + 1.0 - muzzle.y) / hDist));
        }
      }
      if (bestDist < Infinity) {
        dir.y = bestPitch;
        dir.normalize();
      }
    }

    const maxRange = 135;
    const wallHit = this.collider.raycast(muzzle, dir, maxRange);
    const endDist = wallHit ? wallHit.dist : maxRange;
    const endPoint = muzzle.clone().addScaledVector(dir, endDist);

    // Check piercing tank hits along the segment
    const dmgBoost = tank.isPlayer && this.buffs.damage > 0 ? 2 : 1;
    const dmg = (tank.isPlayer ? 80 : 18) * hullById(tank.hull).dmgMul * dmgBoost;
    const targets = tank.isPlayer ? this.bots : [this.player];
    for (const target of targets) {
      if (!target.alive) continue;
      if (!target.isPlayer && !this.botsEnabled) continue;
      const toT = this.tmpV1.set(target.x - muzzle.x, target.y + 1.0 - muzzle.y, target.z - muzzle.z);
      const proj = toT.dot(dir);
      if (proj < 0 || proj > endDist) continue;
      const closest = this.tmpV2.copy(muzzle).addScaledVector(dir, proj);
      const perp = Math.hypot(closest.x - target.x, closest.z - target.z);
      const dy = Math.abs(closest.y - (target.y + 1.0));
      if (perp < 1.95 && dy < 1.8) {
        this.damageTank(target, dmg, tank);
        this.spawnBurst(closest, 0x38bdf8, 16, 1.15);
      }
    }

    // Blazing dual-layer beam + expanding shockwave rings
    const beamGroup = new THREE.Group();
    const coreColor = tank.isPlayer ? (dmgBoost > 1 ? 0xfda4af : 0xffffff) : 0xfecaca;
    const haloColor = tank.isPlayer ? (dmgBoost > 1 ? 0xf43f5e : 0x38bdf8) : 0xef4444;
    const coreMat = new THREE.MeshBasicMaterial({ color: coreColor, transparent: true, opacity: 1 });
    const haloMat = new THREE.MeshBasicMaterial({
      color: haloColor,
      transparent: true,
      opacity: 0.68,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    });

    const core = new THREE.Mesh(new THREE.CylinderGeometry(0.11, 0.11, endDist, 8), coreMat);
    const halo = new THREE.Mesh(new THREE.CylinderGeometry(0.32, 0.32, endDist, 10), haloMat);
    core.rotation.x = Math.PI / 2;
    halo.rotation.x = Math.PI / 2;

    const mid = muzzle.clone().addScaledVector(dir, endDist * 0.5);
    beamGroup.position.copy(mid);
    beamGroup.lookAt(endPoint);
    beamGroup.add(core, halo);

    const rings: THREE.Mesh[] = [];
    const mats: THREE.MeshBasicMaterial[] = [coreMat, haloMat];
    const ringCount = Math.min(5, Math.max(2, Math.floor(endDist / 16)));
    for (let i = 1; i <= ringCount; i++) {
      const rm = new THREE.MeshBasicMaterial({
        color: haloColor,
        transparent: true,
        opacity: 0.8,
        side: THREE.DoubleSide,
        depthWrite: false,
      });
      mats.push(rm);
      const ring = new THREE.Mesh(new THREE.RingGeometry(0.32, 0.5, 16), rm);
      ring.position.z = -endDist * 0.5 + (endDist * i) / (ringCount + 1);
      beamGroup.add(ring);
      rings.push(ring);
    }

    this.vfxGroup.add(beamGroup);
    this.beams.push({ group: beamGroup, rings, mats, age: 0, duration: 0.62 });

    this.spawnBurst(endPoint, haloColor, 18, 1.2);
    this.muzzleLight.color.setHex(haloColor);
    this.muzzleLight.position.copy(muzzle);
    this.muzzleLight.intensity = 16;
    this.muzzleLightTimer = 0.12;

    if (tank.isPlayer) {
      this.camShake = Math.max(this.camShake, 0.42);
      this.audio.playRailgunFire();
    } else {
      const d = Math.hypot(tank.x - this.player.x, tank.z - this.player.z);
      if (d < 65) this.audio.playSmoky(Math.max(0.15, 0.5 * (1 - d / 65)));
    }
  }

  private damageTank(target: TankEntity, rawDamage: number, attacker: TankEntity) {
    if (!target.alive) return;
    let dmg = rawDamage;
    if (target.isPlayer && this.buffs.armor > 0) {
      dmg *= 0.45;
    }
    target.hp -= dmg;
    if (target.hp <= 0) {
      target.hp = 0;
      target.alive = false;
      target.charging = false;
      target.visual.railChargeOrb.visible = false;
      target.visual.root.visible = false;
      target.respawnTimer = target.isPlayer ? 3.0 : 6.0;

      const pos = new THREE.Vector3(target.x, target.y + 1.0, target.z);
      this.spawnBurst(pos, 0xff7b29, 26, 1.65);
      this.spawnBurst(pos, 0xffe066, 14, 1.25);
      this.spawnBurst(pos, 0x334155, 10, 1.5);
      this.audio.playExplosion(target.isPlayer ? 1.15 : 0.9);
      this.camShake = Math.max(this.camShake, target.isPlayer ? 0.55 : 0.25);

      if (attacker.isPlayer && !target.isPlayer) {
        this.kills++;
        this.crystals += 25;
        this.pushToast("TANQUE DESTRUÍDO! +25 cristais", "green", 2.0);
      } else if (target.isPlayer) {
        this.returnRedFlagHome();
        this.pushToast("Tanque destruído — reaparecendo...", "red", 2.8);
      }
      this.emitHud();
    }
  }

  private spawnBurst(origin: THREE.Vector3, color: number, count: number, scale: number) {
    for (let i = 0; i < count; i++) {
      const mat = new THREE.MeshBasicMaterial({ color, transparent: true, opacity: 0.95 });
      const mesh = new THREE.Mesh(this.particleGeo, mat);
      mesh.position.copy(origin);
      const speed = (3 + Math.random() * 11) * scale;
      const theta = Math.random() * Math.PI * 2;
      const phi = Math.random() * Math.PI * 0.72;
      const vel = new THREE.Vector3(
        Math.sin(phi) * Math.cos(theta) * speed,
        Math.cos(phi) * speed * 0.95 + 1.5,
        Math.sin(phi) * Math.sin(theta) * speed
      );
      const s = (0.35 + Math.random() * 0.65) * scale;
      mesh.scale.setScalar(s);
      this.vfxGroup.add(mesh);
      this.particles.push({
        mesh,
        vel,
        age: 0,
        life: 0.35 + Math.random() * 0.45,
        startScale: s,
        endScale: 0.05,
        gravity: 16,
        mat,
      });
    }
  }

  private spawnDust(x: number, y: number, z: number, nitro: boolean) {
    const mat = new THREE.MeshBasicMaterial({
      color: nitro ? 0xfde68a : 0xd6d1c4,
      transparent: true,
      opacity: nitro ? 0.48 : 0.34,
      depthWrite: false,
    });
    const mesh = new THREE.Mesh(this.particleGeo, mat);
    mesh.position.set(x, y + 0.25, z);
    const s = nitro ? 0.65 : 0.48;
    mesh.scale.setScalar(s);
    this.vfxGroup.add(mesh);
    this.particles.push({
      mesh,
      vel: new THREE.Vector3((Math.random() - 0.5) * 1.4, 1.1 + Math.random() * 0.9, (Math.random() - 0.5) * 1.4),
      age: 0,
      life: 0.42 + Math.random() * 0.22,
      startScale: s,
      endScale: s * 2.1,
      gravity: -0.8,
      mat,
    });
  }

  private updateTankPhysics(tank: TankEntity, throttleIn: number, steerIn: number, dt: number) {
    let st = this.driveState.get(tank);
    if (!st) {
      st = { throttleS: 0, steerS: 0, yawRate: 0, vLat: 0, accelPitch: 0 };
      this.driveState.set(tank, st);
    }
    const spec: typeof PLAYER_DRIVE = tank.isPlayer ? PLAYER_DRIVE : BOT_DRIVE;
    const boost = tank.isPlayer && this.buffs.nitro > 0;
    // Multiplicadores ajustados pelo painel de velocidade (somente jogador)
    const scaleV = tank.isPlayer ? this.playerSpeedScale : 1;
    const scaleA = tank.isPlayer ? this.playerAccelScale : 1;
    const hull = hullById(tank.hull);
    const hullV = hull.kmh / 3.6;
    const hullA = hull.accelMul;
    const vMaxF = Math.min(spec.vMaxFwd, hullV) * scaleV * (boost ? 1.3 : 1);
    const vMaxR = Math.min(spec.vMaxRev, hullV) * scaleV * (boost ? 1.3 : 1);
    const accelF = spec.accelFwd * hullA * scaleA * (boost ? 1.5 : 1);
    const accelR = spec.accelRev * hullA * scaleA * (boost ? 1.5 : 1);
    const brake = spec.brakeDecel * hullA * scaleA;

    // Engine response is quick, while steering keeps its heavier tank feel.
    const releasingThrottle = Math.abs(throttleIn) < 0.02;
    const throttleResponse = releasingThrottle ? 18 : 10;
    st.throttleS = approach(st.throttleS, throttleIn, throttleResponse * dt);
    st.steerS = approach(st.steerS, steerIn, 3.4 * dt);
    const thr = st.throttleS;

    // 2. Longitudinal drive: responsive throttle, strong braking and engine braking on release.
    let v = tank.speed;
    let a = 0;
    if (releasingThrottle && Math.abs(v) < 0.35) {
      // Hold still at rest instead of creeping down a slope or drifting on the spot.
      v = 0;
      st.vLat = 0;
    } else if (!releasingThrottle && throttleIn > 0.02) {
      if (v < -0.3) a = brake; // brake reverse before moving forward
      else a = Math.max(0, thr) * accelF * Math.max(0.12, 1 - Math.max(0, v) / vMaxF);
    } else if (!releasingThrottle && throttleIn < -0.02) {
      if (v > 0.3) a = -brake; // brake forward before reversing
      else a = -Math.max(0, -thr) * accelR * Math.max(0.12, 1 - Math.max(0, -v) / vMaxR);
    } else {
      a = -Math.sign(v) * spec.coastDecel;
    }
    if (!(releasingThrottle && v === 0)) {
      a -= 9.81 * Math.sin(tank.pitch) * 0.9;
      a -= v * 0.04;
      a -= Math.sign(v) * Math.abs(st.yawRate) * Math.abs(v) * 0.05;
    }

    let nv = v + a * dt;
    if (releasingThrottle && Math.abs(nv) < 0.4) {
      nv = 0;
      st.vLat = 0;
    }
    if (v !== 0 && Math.sign(nv) !== Math.sign(v) && releasingThrottle) nv = 0;
    nv = Math.max(-vMaxR * 1.05, Math.min(vMaxF * 1.05, nv));
    v = nv;
    tank.speed = v;
    st.accelPitch = Math.max(-0.08, Math.min(0.08, a * 0.012));

    // 3. Esterço por diferencial de esteiras: limitado pela tração (aceleração lateral)
    // e pela capacidade de girar parado (pivot turn)
    const absV = Math.max(Math.abs(v), 0.001);
    const yawCap = Math.min(spec.pivotRate, spec.latAccel / Math.max(absV, 2.4));
    const yawTarget = -st.steerS * yawCap;
    st.yawRate += (yawTarget - st.yawRate) * Math.min(1, dt * spec.yawResponse);

    // 4. Derrapagem: nas curvas em velocidade, o tanque escorrega para fora
    const slipTarget = st.yawRate * absV * spec.slip;
    st.vLat += (slipTarget - st.vLat) * Math.min(1, dt * spec.grip);
    st.vLat = Math.max(-3, Math.min(3, st.vLat));

    tank.turnRate = st.yawRate;
    tank.yaw = normalizeAngle(tank.yaw + st.yawRate * dt);
    if (tank.isPlayer && this.aimMode === "manual") {
      // Keep turret heading relative to hull when driving manually with Q/E
      tank.turretWorldYaw = normalizeAngle(tank.turretWorldYaw + st.yawRate * dt);
    }

    // 5. Movimento: frente (-sin, -cos) + deslize lateral (direita = cos, -sin)
    const fx = -Math.sin(tank.yaw);
    const fz = -Math.cos(tank.yaw);
    const rx = Math.cos(tank.yaw);
    const rz = -Math.sin(tank.yaw);
    const pos = {
      x: tank.x + (fx * v + rx * st.vLat) * dt,
      z: tank.z + (fz * v + rz * st.vLat) * dt,
    };

    // Colisão com paredes/prédios: perde velocidade ao raspar ou bater
    const hit = this.collider.resolveHorizontal(pos, tank.y, this.hullRadius(tank));
    if (hit) {
      tank.speed *= 0.96;
      st.vLat *= 0.85;
    }
    tank.x = pos.x;
    tank.z = pos.z;

    // Sample vertical walkable elevation & apply gravity
    const groundY = this.collider.sampleGround(tank.x, tank.z, tank.y, tank.grounded ? 1.35 : 0.7);
    if (tank.y <= groundY + 0.08 && tank.vy <= 0.1) {
      if (!tank.grounded && tank.vy < -5.5) {
        // Juicy landing suspension thump + dust!
        tank.recoilPitchVel -= 1.6;
        this.spawnDust(tank.x - 1, groundY, tank.z, false);
        this.spawnDust(tank.x + 1, groundY, tank.z, false);
      }
      tank.y = groundY;
      tank.vy = 0;
      tank.grounded = true;
    } else {
      tank.grounded = false;
      tank.vy -= GRAVITY * dt;
      tank.y += tank.vy * dt;
      if (tank.y <= groundY) {
        tank.y = groundY;
        tank.vy = 0;
        tank.grounded = true;
      }
    }

    // Smooth slope pitch & roll + spring-damper recoil suspension
    const tilt = this.collider.sampleTankTilt(tank.x, tank.z, tank.y, tank.yaw);
    const tiltLerp = Math.min(1, dt * 11);
    tank.pitch += (tilt.pitch - tank.pitch) * tiltLerp;
    // Rolagem da carroceria pela força centrífuga: o lado externo da curva abaixa
    const lean = Math.max(-0.1, Math.min(0.1, -st.yawRate * Math.abs(tank.speed) * 0.012));
    tank.roll += (tilt.roll + lean - tank.roll) * tiltLerp;

    const springK = 88;
    const dampC = 11.5;
    // Mola/amortecedor também puxa a frente para cima ao acelerar e para baixo ao frear
    const dStateAccel = this.driveState.get(tank)?.accelPitch ?? 0;
    const accPitch = -springK * (tank.recoilPitch - dStateAccel) - dampC * tank.recoilPitchVel;
    tank.recoilPitchVel += accPitch * dt;
    tank.recoilPitch += tank.recoilPitchVel * dt;
    tank.barrelKick = Math.max(0, tank.barrelKick - dt * 2.2);

    // Scroll caterpillar track UVs independently
    const leftVel = tank.speed - tank.turnRate * 1.4;
    const rightVel = tank.speed + tank.turnRate * 1.4;
    tank.visual.leftTrackTex.offset.y -= leftVel * dt * 0.42;
    tank.visual.rightTrackTex.offset.y -= rightVel * dt * 0.42;

    // Slight whip antenna sway
    tank.visual.antenna.rotation.x = Math.max(-0.32, Math.min(0.32, -tank.speed * 0.015));
    tank.visual.antenna.rotation.z = Math.max(-0.28, Math.min(0.28, -tank.turnRate * 0.12));

    // Tread dust puffs
    if (tank.grounded && Math.abs(tank.speed) > 4.2) {
      tank.dustAccum += dt * (Math.abs(tank.speed) / 9);
      if (tank.dustAccum > 0.14) {
        tank.dustAccum = 0;
        const rx = Math.cos(tank.yaw) * 0.95;
        const rz = -Math.sin(tank.yaw) * 0.95;
        const bx = tank.x - fx * 1.75;
        const bz = tank.z - fz * 1.75;
        const isNitro = tank.isPlayer && this.buffs.nitro > 0;
        this.spawnDust(bx + rx, tank.y, bz + rz, isNitro);
        this.spawnDust(bx - rx, tank.y, bz - rz, isNitro);
      }
    }

    // Reload & Railgun charge
    if (tank.reloadTimer > 0) tank.reloadTimer = Math.max(0, tank.reloadTimer - dt);
    if (tank.charging) {
      tank.chargeTimer -= dt;
      const prog = Math.max(0, Math.min(1, 1 - tank.chargeTimer / RAILGUN_CHARGE));
      tank.visual.railChargeOrb.scale.setScalar(0.35 + prog * 1.15);
      tank.visual.railCoreMat.color.setHex(prog > 0.65 ? 0xe0f2fe : 0x38bdf8);
      if (tank.chargeTimer <= 0) {
        this.executeRailgunShot(tank);
      }
    } else if (tank.turretType === "railgun") {
      tank.visual.railCoreMat.color.setHex(tank.reloadTimer > 0 ? 0x1e3a5f : 0x38bdf8);
    }

    this.syncTankTransform(tank);
  }

  private syncTankTransform(tank: TankEntity) {
    tank.visual.root.position.set(tank.x, tank.y, tank.z);
    tank.visual.root.rotation.y = tank.yaw;
    tank.visual.bodyPivot.rotation.order = "YXZ";
    tank.visual.bodyPivot.rotation.x = tank.pitch + tank.recoilPitch;
    tank.visual.bodyPivot.rotation.z = tank.roll;
    tank.visual.turretPivot.rotation.y = normalizeAngle(tank.turretWorldYaw - tank.yaw);
    tank.visual.setBarrelKick(tank.barrelKick);

    if (tank.isPlayer) {
      const hasBuff = this.buffs.armor > 0 || this.buffs.damage > 0 || this.buffs.nitro > 0;
      tank.visual.buffRing.visible = hasBuff;
      if (hasBuff) {
        const mat = tank.visual.buffRing.material as THREE.MeshBasicMaterial;
        const col =
          this.buffs.damage > 0 ? 0xf87171 : this.buffs.armor > 0 ? 0x38bdf8 : 0xfacc15;
        mat.color.setHex(col);
        mat.opacity = 0.35 + Math.sin(this.elapsed * 7) * 0.16;
      }
    }
  }

  private updatePlayer(dt: number) {
    const p = this.player;
    if (!p.alive) {
      p.respawnTimer -= dt;
      this.audio.updateEngine(0, false, false);
      if (p.respawnTimer <= 0) {
        this.resetPlayer();
      }
      return;
    }

    if (this.cameraMode !== "drive") {
      // Gently decelerate parked tank when exploring map
      this.updateTankPhysics(p, 0, 0, dt);
      this.audio.updateEngine(0, false, false);
      return;
    }

    let throttle = this.touch.throttle;
    if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) throttle += 1;
    if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) throttle -= 1;
    throttle = Math.max(-1, Math.min(1, throttle));

    let steer = this.touch.steer;
    if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) steer += 1;
    if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) steer -= 1;
    steer = Math.max(-1, Math.min(1, steer));

    let manualTurret = this.touch.turretTurn;
    if (this.keys.has("KeyQ") || this.keys.has("KeyZ")) manualTurret += 1;
    if (this.keys.has("KeyE") || this.keys.has("KeyX")) manualTurret -= 1;
    if (Math.abs(manualTurret) > 0.01 && !this.aimLocked) {
      this.aimMode = "manual";
      this.turretTargetYaw = normalizeAngle(p.turretWorldYaw + manualTurret * 3.2 * dt);
    }

    this.updateTankPhysics(p, throttle, steer, dt);

    // Mira travada: torre e câmera já foram atualizadas pelo movimento do mouse.
    if (this.aimLocked) {
      this.aimReticle.visible = false;
    } else if (this.aimMode === "mouse" && this.hasMouseMoved && !this.isDragging) {
      // Mouse aiming turret tracking (com damping para não travar)
      this.raycaster.setFromCamera(this.mouseNdc, this.camera);
      this.aimPlane.constant = -(p.y + 0.15);
      const hit = this.tmpV3;
      if (this.raycaster.ray.intersectPlane(this.aimPlane, hit)) {
        const clampedX = Math.max(-this.collider.halfW + 1, Math.min(this.collider.halfW - 1, hit.x));
        const clampedZ = Math.max(-this.collider.halfD + 1, Math.min(this.collider.halfD - 1, hit.z));
        const groundY = this.collider.sampleGround(clampedX, clampedZ, p.y + 4, 5);
        this.aimReticle.position.set(clampedX, groundY + 0.14, clampedZ);
        this.aimReticle.visible = true;
        this.aimReticle.rotation.z = this.elapsed * 1.4;

        const dx = clampedX - p.x;
        const dz = clampedZ - p.z;
        if (dx * dx + dz * dz > 1.5) {
          this.turretTargetYaw = Math.atan2(-dx, -dz);
        }
      }
      p.turretWorldYaw = this.dampAngle(p.turretWorldYaw, this.turretTargetYaw, this.smoothing ? 9 : 18, dt);
    } else if (this.aimMode === "manual") {
      p.turretWorldYaw = this.dampAngle(p.turretWorldYaw, this.turretTargetYaw, this.smoothing ? 12 : 22, dt);
    } else {
      this.aimReticle.visible = false;
    }

    if (this.keys.has("Space") || this.touch.firing) {
      this.tryFire(p);
    }

    this.audio.updateEngine(p.speed / 16, Math.abs(steer) > 0.1, true);
  }

  private updateBots(dt: number) {
    const waypoints = this.mapDef.waypoints;
    for (let i = 0; i < this.bots.length; i++) {
      const b = this.bots[i];
      if (!this.botsEnabled) {
        b.visual.root.visible = false;
        continue;
      }
      if (!b.alive) {
        b.respawnTimer -= dt;
        if (b.respawnTimer <= 0) {
          const bs = this.mapDef.botSpawns[i % this.mapDef.botSpawns.length];
          b.x = bs.x;
          b.y = bs.y;
          b.z = bs.z;
          b.yaw = bs.yaw;
          b.turretWorldYaw = bs.yaw;
          b.hp = b.maxHp;
          b.speed = 0;
          b.alive = true;
          b.visual.root.visible = true;
          this.spawnBurst(new THREE.Vector3(bs.x, bs.y + 1, bs.z), 0xef4444, 12, 0.9);
        }
        continue;
      }

      // Patrol waypoint steering
      const wp = waypoints[b.waypointIdx];
      const dx = wp.x - b.x;
      const dz = wp.z - b.z;
      const distWp = Math.hypot(dx, dz);
      if (distWp < 4.5) {
        b.waypointIdx = Math.floor(Math.random() * waypoints.length);
      }

      b.stuckTimer += dt;
      if (b.stuckTimer > 2.4) {
        if (Math.hypot(b.x - b.lastCheckX, b.z - b.lastCheckZ) < 1.2) {
          b.waypointIdx = Math.floor(Math.random() * waypoints.length);
        }
        b.lastCheckX = b.x;
        b.lastCheckZ = b.z;
        b.stuckTimer = 0;
      }

      const desiredYaw = Math.atan2(-dx, -dz);
      const diff = normalizeAngle(desiredYaw - b.yaw);
      const steer = Math.abs(diff) > 0.14 ? (diff > 0 ? -1 : 1) : 0;
      const throttle = Math.abs(diff) < 1.05 ? 1 : 0.2;

      this.updateTankPhysics(b, throttle, steer, dt);

      // Gentle engagement in drive mode
      const foes = this.bots.filter((o) => o.alive && o.team !== b.team).concat(this.player.alive && this.player.team !== b.team ? [this.player] : []);
      let target = foes[0];
      let pDist = Infinity;
      for (const foe of foes) {
        const d = Math.hypot(foe.x - b.x, foe.z - b.z);
        if (d < pDist) {
          pDist = d;
          target = foe;
        }
      }
      if (this.cameraMode === "drive" && target && pDist < 42) {
        const aimYaw = Math.atan2(-(target.x - b.x), -(target.z - b.z));
        b.turretWorldYaw = moveTowardAngle(b.turretWorldYaw, aimYaw, 1.85 * dt);
        b.visual.turretPivot.rotation.y = normalizeAngle(b.turretWorldYaw - b.yaw);

        b.fireDelay -= dt;
        if (b.fireDelay <= 0 && Math.abs(normalizeAngle(aimYaw - b.turretWorldYaw)) < 0.18) {
          const origin = this.tmpV1.set(b.x, b.y + 1.45, b.z);
          const dir = this.tmpV2.set(target.x - b.x, target.y + 1.1 - (b.y + 1.45), target.z - b.z).normalize();
          const hit = this.collider.raycast(origin, dir, pDist - 1.5);
          if (!hit) {
            this.tryFire(b);
            b.fireDelay =
              TURRET_STATS[b.turretType].reload * (b.turretType === "railgun" ? 1.8 : 2.2) +
              Math.random() * 0.6;
          } else {
            b.fireDelay = 0.6;
          }
        }
      } else {
        b.turretWorldYaw = moveTowardAngle(b.turretWorldYaw, b.yaw, 1.4 * dt);
        b.visual.turretPivot.rotation.y = normalizeAngle(b.turretWorldYaw - b.yaw);
      }

      // Billboard floating HP bar toward camera
      const showHp = b.hp < b.maxHp || (this.cameraMode === "drive" && pDist < 48);
      b.visual.setHpRatio(b.hp / b.maxHp, showHp);
      if (b.visual.hpBarGroup && showHp) {
        b.visual.hpBarGroup.quaternion.copy(this.camera.quaternion);
      }
    }
  }

  private updateWorldItems(dt: number) {
    if (!this.builtMap) return;

    // 1. Clouds
    for (const c of this.builtMap.clouds) {
      c.mesh.position.x += c.speed * dt;
      if (c.mesh.position.x > c.wrap) c.mesh.position.x = -c.wrap;
    }

    // 2. Waving CTF flags
    for (const team of ["blue", "red"] as const) {
      const fl = this.builtMap.flags[team];
      const pos = fl.cloth.geometry.attributes.position as THREE.BufferAttribute;
      for (let i = 0; i < pos.count; i++) {
        const vx = pos.getX(i);
        const wave = Math.sin(this.elapsed * 5.2 - vx * 2.1 + (team === "red" ? 1.5 : 0)) * (vx * 0.14);
        pos.setZ(i, fl.clothBaseZ[i] + wave);
      }
      pos.needsUpdate = true;
      fl.baseRing.rotation.y += dt * 0.9;
    }

    // 3. CTF capture logic (player carries enemy Red flag home to Blue pad)
    if (this.player.alive && this.cameraMode === "drive") {
      const rf = this.builtMap.flags.red;
      const bf = this.builtMap.flags.blue;
      if (rf.state === "home") {
        const d = Math.hypot(this.player.x - rf.homePos.x, this.player.z - rf.homePos.z);
        const dy = Math.abs(this.player.y - rf.homePos.y);
        if (d < 3.4 && dy < 2.2) {
          rf.state = "carried";
          this.player.visual.flagSocket.add(rf.poleGroup);
          rf.poleGroup.position.set(0, 0, 0);
          rf.poleGroup.scale.setScalar(0.62);
          this.audio.playFlag(false);
          this.pushToast("Você pegou a bandeira vermelha! Leve à base azul.", "blue", 3.2);
        }
      } else if (rf.state === "carried") {
        const d = Math.hypot(this.player.x - bf.homePos.x, this.player.z - bf.homePos.z);
        const dy = Math.abs(this.player.y - bf.homePos.y);
        if (d < 3.6 && dy < 2.2) {
          this.scoreBlue++;
          this.crystals += 50;
          this.returnRedFlagHome();
          this.audio.playFlag(true);
          this.spawnBurst(bf.homePos.clone().add(new THREE.Vector3(0, 1.5, 0)), 0x60a5fa, 28, 1.4);
          this.pushToast("BANDEIRA CAPTURADA! +50 cristais", "blue", 3.4);
        }
      }
    }

    // 4. Bushes gentle rustle when tanks pass through
    const allTanks = [this.player, ...this.bots];
    for (const bs of this.builtMap.bushes) {
      let touched = false;
      for (const t of allTanks) {
        if (!t.alive) continue;
        if (Math.hypot(t.x - bs.x, t.z - bs.z) < 2.15 && Math.abs(t.y - bs.y) < 1.6) {
          touched = true;
          break;
        }
      }
      if (touched) bs.rustle = 1;
      else bs.rustle = Math.max(0, bs.rustle - dt * 2.5);
      const sway = bs.rustle * Math.sin(this.elapsed * 18) * 0.14;
      bs.mesh.rotation.z = sway;
      bs.mesh.scale.setScalar(bs.baseScale * (1 - bs.rustle * 0.08));
    }

    // 5. Drop zones spin, respawn & pickup
    for (const dz of this.builtMap.dropZones) {
      if (dz.active) {
        dz.box.rotation.y += dt * 1.45;
        dz.box.rotation.x = Math.sin(this.elapsed * 1.8) * 0.16;
        dz.box.position.y = dz.baseY + Math.sin(this.elapsed * 2.9 + dz.spec.x) * 0.2;
        dz.ring.rotation.z -= dt * 1.1;

        if (this.player.alive && this.cameraMode === "drive") {
          const d = Math.hypot(this.player.x - dz.spec.x, this.player.z - dz.spec.z);
          const dy = Math.abs(this.player.y - dz.spec.y);
          if (d < 2.65 && dy < 2.0) {
            this.collectDrop(dz.spec.type, new THREE.Vector3(dz.spec.x, dz.spec.y + 1.1, dz.spec.z));
            dz.active = false;
            dz.box.visible = false;
            dz.ring.visible = false;
            dz.respawnTimer = dz.spec.type === "gold" ? 9999 : 14;
          }
        }
      } else if (dz.spec.type !== "gold") {
        dz.respawnTimer -= dt;
        if (dz.respawnTimer <= 0) {
          dz.active = true;
          dz.box.visible = true;
          dz.ring.visible = true;
          this.spawnBurst(new THREE.Vector3(dz.spec.x, dz.spec.y + 1.0, dz.spec.z), 0xffffff, 8, 0.55);
        }
      }
    }

    // 6. Periodic & parachuting Gold Box
    if (this.goldParachute) {
      const gp = this.goldParachute;
      gp.age += dt;
      gp.y -= 6.8 * dt;
      gp.group.position.set(
        gp.x + Math.sin(gp.age * 2.1) * 0.45,
        gp.y,
        gp.z + Math.cos(gp.age * 1.7) * 0.35
      );
      gp.group.rotation.z = Math.sin(gp.age * 2.1) * 0.14;
      gp.group.rotation.y += dt * 0.6;
      (gp.beacon.material as THREE.MeshBasicMaterial).opacity =
        0.16 + Math.sin(this.elapsed * 5) * 0.08;

      if (gp.y <= gp.targetY) {
        const zone = this.builtMap.dropZones[gp.zoneIdx];
        zone.active = true;
        zone.box.visible = true;
        zone.ring.visible = true;
        this.spawnBurst(new THREE.Vector3(gp.x, gp.targetY + 1, gp.z), 0xfbbf24, 20, 1.15);
        this.disposeGoldParachute();
        this.goldCooldown = 58;
        this.emitHud();
      }
    } else if (this.cameraMode === "drive") {
      const goldZone = this.builtMap.dropZones.find((d) => d.spec.type === "gold");
      if (goldZone && !goldZone.active) {
        this.goldCooldown -= dt;
        if (this.goldCooldown <= 0) {
          this.triggerGoldBoxDrop();
        }
      }
    }

    // 7. Decay buffs
    if (this.buffs.armor > 0) this.buffs.armor = Math.max(0, this.buffs.armor - dt);
    if (this.buffs.damage > 0) this.buffs.damage = Math.max(0, this.buffs.damage - dt);
    if (this.buffs.nitro > 0) this.buffs.nitro = Math.max(0, this.buffs.nitro - dt);
  }

  private collectDrop(type: DropType, pos: THREE.Vector3) {
    if (type === "repair") {
      this.player.hp = this.player.maxHp;
      this.spawnBurst(pos, 0x4ade80, 16, 1.0);
      this.audio.playPickup(false);
      this.pushToast("+REPARO COMPLETO", "green", 1.8);
    } else if (type === "armor") {
      this.buffs.armor = 15;
      this.spawnBurst(pos, 0x38bdf8, 16, 1.0);
      this.audio.playPickup(false);
      this.pushToast("+BLINDAGEM DOBRADA (15s)", "blue", 1.8);
    } else if (type === "damage") {
      this.buffs.damage = 15;
      this.spawnBurst(pos, 0xf87171, 16, 1.0);
      this.audio.playPickup(false);
      this.pushToast("+DANO DOBRADO (15s)", "red", 1.8);
    } else if (type === "nitro") {
      this.buffs.nitro = 15;
      this.spawnBurst(pos, 0xfacc15, 16, 1.0);
      this.audio.playPickup(false);
      this.pushToast("+NITRO VELOCIDADE (15s)", "gold", 1.8);
    } else if (type === "gold") {
      this.crystals += 100;
      this.player.hp = this.player.maxHp;
      this.spawnBurst(pos, 0xfbbf24, 34, 1.6);
      this.audio.playPickup(true);
      this.pushToast("CAIXA DOURADA! +100 cristais", "gold", 3.6);
    }
    this.emitHud();
  }

  private updateVfx(dt: number) {
    // Muzzle light flash decay
    if (this.muzzleLightTimer > 0) {
      this.muzzleLightTimer -= dt;
      if (this.muzzleLightTimer <= 0) this.muzzleLight.intensity = 0;
    }

    // Projectiles (swept raycast for zero tunneling)
    for (let i = this.projectiles.length - 1; i >= 0; i--) {
      const pr = this.projectiles[i];
      pr.life -= dt;
      const stepDist = pr.vel.length() * dt;
      const dir = this.tmpV1.copy(pr.vel).normalize();

      let hit = false;
      const hitPoint = this.tmpV2.copy(pr.pos).addScaledVector(dir, stepDist);

      // Tank collision
      const targets = pr.owner.isPlayer ? this.bots : [this.player];
      for (const t of targets) {
        if (!t.alive) continue;
        if (!t.isPlayer && !this.botsEnabled) continue;
        const d = Math.hypot(hitPoint.x - t.x, hitPoint.z - t.z);
        const dy = Math.abs(hitPoint.y - (t.y + 1.0));
        if (d < 1.85 && dy < 1.45) {
          this.damageTank(t, pr.damage, pr.owner);
          this.spawnBurst(hitPoint, pr.color, 14, 0.95);
          this.audio.playExplosion(0.42);
          hit = true;
          break;
        }
      }

      // World solid collision
      if (!hit) {
        const wHit = this.collider.raycast(pr.pos, dir, stepDist + 0.15);
        if (wHit) {
          this.spawnBurst(wHit.point, 0xffd166, 10, 0.72);
          this.spawnBurst(wHit.point, 0x94a3b8, 5, 0.65);
          hit = true;
        }
      }

      if (hit || pr.life <= 0) {
        this.vfxGroup.remove(pr.mesh);
        (pr.mesh.material as THREE.Material).dispose();
        this.projectiles.splice(i, 1);
      } else {
        pr.pos.copy(hitPoint);
        pr.mesh.position.copy(pr.pos);
      }
    }

    // Railgun beams fade
    for (let i = this.beams.length - 1; i >= 0; i--) {
      const b = this.beams[i];
      b.age += dt;
      const t = b.age / b.duration;
      if (t >= 1) {
        this.vfxGroup.remove(b.group);
        b.group.traverse((o) => {
          if (o instanceof THREE.Mesh) o.geometry.dispose();
        });
        b.mats.forEach((m) => m.dispose());
        this.beams.splice(i, 1);
        continue;
      }
      const alpha = 1 - t;
      b.mats[0].opacity = alpha;
      b.mats[1].opacity = alpha * 0.65;
      for (let r = 0; r < b.rings.length; r++) {
        b.rings[r].scale.setScalar(1 + t * 4.2);
        b.mats[r + 2].opacity = alpha * 0.75;
      }
    }

    // Particles
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.age += dt;
      const t = pt.age / pt.life;
      if (t >= 1) {
        this.vfxGroup.remove(pt.mesh);
        pt.mat.dispose();
        this.particles.splice(i, 1);
        continue;
      }
      pt.vel.y -= pt.gravity * dt;
      pt.mesh.position.addScaledVector(pt.vel, dt);
      pt.mesh.rotation.x += dt * 4;
      pt.mesh.rotation.y += dt * 3;
      const s = pt.startScale + (pt.endScale - pt.startScale) * t;
      pt.mesh.scale.setScalar(s);
      pt.mat.opacity = (1 - t) * 0.9;
    }

    // Toast expiry
    if (this.toast && this.toastTimer > 0) {
      this.toastTimer -= dt;
      if (this.toastTimer <= 0) {
        this.toast = null;
        this.emitHud();
      }
    }
  }

  private updateCamera(dt: number) {
    if (this.cameraMode === "explore") {
      // Smooth WASD / Arrow keyboard panning in Explore mode
      let fwd = 0;
      let right = 0;
      if (this.keys.has("KeyW") || this.keys.has("ArrowUp")) fwd += 1;
      if (this.keys.has("KeyS") || this.keys.has("ArrowDown")) fwd -= 1;
      if (this.keys.has("KeyD") || this.keys.has("ArrowRight")) right += 1;
      if (this.keys.has("KeyA") || this.keys.has("ArrowLeft")) right -= 1;
      if (fwd !== 0 || right !== 0) {
        const panSpeed = 38 * dt;
        const lookDir = this.tmpV1;
        this.camera.getWorldDirection(lookDir);
        lookDir.y = 0;
        if (lookDir.lengthSq() > 0.001) lookDir.normalize();
        const rightDir = this.tmpV2.set(-lookDir.z, 0, lookDir.x);
        const move = this.tmpV3
          .set(0, 0, 0)
          .addScaledVector(lookDir, fwd * panSpeed)
          .addScaledVector(rightDir, right * panSpeed);
        this.orbit.target.add(move);
        this.camera.position.add(move);
        this.orbit.target.x = Math.max(-75, Math.min(75, this.orbit.target.x));
        this.orbit.target.z = Math.max(-75, Math.min(75, this.orbit.target.z));
      }
      this.orbit.update();
      return;
    }

    // Drive mode: smooth Tanki Online elevated chase camera
    const p = this.player;
    this.camLookTarget.lerp(this.tmpV1.set(p.x, p.y + 1.85, p.z), Math.min(1, dt * 8.5));

    // Mira travada: a câmera acompanha exatamente a direção da torre.
    const locked = this.aimLocked;
    if (!locked && !this.isDragging) {
      this.timeSinceDrag += dt;
      // Gently align camera base yaw with hull heading
      const yawDiff = normalizeAngle(p.yaw - this.camYaw);
      this.camYaw = normalizeAngle(this.camYaw + yawDiff * Math.min(1, dt * 4.2));
      // Softly recenter manual orbit offset after driving forward for a bit
      if (this.timeSinceDrag > 3.2 && Math.abs(p.speed) > 4.5 && Math.abs(this.camYawOffset) > 0.01) {
        this.camYawOffset *= Math.max(0, 1 - dt * 1.1);
      }
    }

    const totalYaw = locked ? p.turretWorldYaw : this.camYaw + this.camYawOffset;
    const horiz = Math.cos(this.camPitch) * this.camDist;
    const vert = Math.sin(this.camPitch) * this.camDist;
    let cx = this.camLookTarget.x + Math.sin(totalYaw) * horiz;
    let cy = this.camLookTarget.y + vert;
    let cz = this.camLookTarget.z + Math.cos(totalYaw) * horiz;

    if (this.camShake > 0.002) {
      cx += (Math.random() - 0.5) * this.camShake;
      cy += (Math.random() - 0.5) * this.camShake;
      cz += (Math.random() - 0.5) * this.camShake;
      this.camShake = Math.max(0, this.camShake - dt * 1.6);
    }

    this.camera.position.lerp(this.tmpV2.set(cx, cy, cz), Math.min(1, dt * 12));
    this.camera.lookAt(this.camLookTarget);
  }

  private drawMinimap() {
    const canvas = this.minimapCanvas;
    if (!canvas || !this.builtMap) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const size = 148;
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    if (canvas.width !== size * dpr || canvas.height !== size * dpr) {
      canvas.width = size * dpr;
      canvas.height = size * dpr;
    }
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    const pad = 8;
    const inner = size - pad * 2;
    const span = Math.max(this.mapDef.width, this.mapDef.depth);
    const scale = inner / span;
    const ox = size / 2;
    const oz = size / 2;
    const mx = (x: number) => ox + x * scale;
    const mz = (z: number) => oz + z * scale;

    ctx.clearRect(0, 0, size, size);
    ctx.fillStyle = "rgba(12, 19, 28, 0.88)";
    ctx.fillRect(0, 0, size, size);

    // Arena footprint
    ctx.fillStyle = this.mapDef.baseSurface === "grass" ? "#2e4b2a" : this.mapDef.baseSurface === "concrete" ? "#474b4f" : "#2f353d";
    ctx.fillRect(
      mx(-this.mapDef.width / 2),
      mz(-this.mapDef.depth / 2),
      this.mapDef.width * scale,
      this.mapDef.depth * scale
    );

    // Roads / patches
    for (const p of this.mapDef.patches) {
      ctx.fillStyle =
        p.surface === "asphalt" ? "#3b424c" : p.surface === "grass" ? "#2f4e2a" : "#5c6064";
      ctx.fillRect(mx(p.x - p.w / 2), mz(p.z - p.d / 2), p.w * scale, p.d * scale);
    }

    // Elevated plateaus
    for (const pl of this.mapDef.plateaus) {
      ctx.fillStyle = "#7a8086";
      ctx.fillRect(mx(pl.x - pl.w / 2), mz(pl.z - pl.d / 2), pl.w * scale, pl.d * scale);
      ctx.strokeStyle = "rgba(255,255,255,0.22)";
      ctx.lineWidth = 1;
      ctx.strokeRect(mx(pl.x - pl.w / 2), mz(pl.z - pl.d / 2), pl.w * scale, pl.d * scale);
    }

    // Ramps (amber highlight strips!)
    for (const r of this.mapDef.ramps) {
      ctx.fillStyle = "rgba(234, 179, 8, 0.72)";
      ctx.fillRect(mx(r.x - r.w / 2), mz(r.z - r.d / 2), r.w * scale, r.d * scale);
    }

    // Bridges
    for (const br of this.mapDef.bridges) {
      ctx.fillStyle = "#5f7c99";
      ctx.fillRect(mx(br.x - br.w / 2), mz(br.z - br.d / 2), br.w * scale, br.d * scale);
    }

    // Buildings
    ctx.fillStyle = "#18202a";
    for (const b of this.mapDef.buildings) {
      ctx.fillRect(mx(b.x - b.w / 2), mz(b.z - b.d / 2), b.w * scale, b.d * scale);
    }

    // Containers
    ctx.fillStyle = "#26303d";
    for (const c of this.mapDef.containers) {
      const len = c.length ?? 5.8;
      const w = c.axis === "x" ? len : 2.5;
      const d = c.axis === "z" ? len : 2.5;
      ctx.fillRect(mx(c.x - w / 2), mz(c.z - d / 2), w * scale, d * scale);
    }

    // Active drop zones
    for (const dz of this.builtMap.dropZones) {
      if (!dz.active && !(this.goldParachute && dz.spec.type === "gold")) continue;
      ctx.fillStyle =
        dz.spec.type === "gold"
          ? "#fbbf24"
          : dz.spec.type === "repair"
            ? "#4ade80"
            : dz.spec.type === "armor"
              ? "#38bdf8"
              : dz.spec.type === "damage"
                ? "#f87171"
                : "#facc15";
      ctx.beginPath();
      ctx.arc(mx(dz.spec.x), mz(dz.spec.z), dz.spec.type === "gold" ? 3.2 : 1.9, 0, Math.PI * 2);
      ctx.fill();
    }

    // Flags
    for (const fl of this.mapDef.flags) {
      ctx.fillStyle = fl.team === "blue" ? "#3b82f6" : "#ef4444";
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 1.2;
      ctx.beginPath();
      ctx.arc(mx(fl.x), mz(fl.z), 3.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    }

    // Bots
    if (this.botsEnabled) {
      ctx.fillStyle = "#fb7185";
      for (const b of this.bots) {
        if (!b.alive) continue;
        ctx.beginPath();
        ctx.arc(mx(b.x), mz(b.z), 2.8, 0, Math.PI * 2);
        ctx.fill();
      }
    }

    // Player marker + turret sight cone
    if (this.player.alive) {
      const px = mx(this.player.x);
      const pz = mz(this.player.z);
      const ang = Math.atan2(-Math.cos(this.player.turretWorldYaw), -Math.sin(this.player.turretWorldYaw));
      ctx.fillStyle = "rgba(124, 255, 58, 0.2)";
      ctx.beginPath();
      ctx.moveTo(px, pz);
      ctx.arc(px, pz, 16, ang - 0.36, ang + 0.36);
      ctx.closePath();
      ctx.fill();

      ctx.save();
      ctx.translate(px, pz);
      ctx.rotate(-this.player.yaw);
      ctx.fillStyle = "#7cff3a";
      ctx.beginPath();
      ctx.moveTo(0, -4.8);
      ctx.lineTo(3.4, 3.8);
      ctx.lineTo(0, 2.0);
      ctx.lineTo(-3.4, 3.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();
    }

    // Border around arena
    ctx.strokeStyle = "rgba(255,255,255,0.28)";
    ctx.lineWidth = 1;
    ctx.strokeRect(
      mx(-this.mapDef.width / 2),
      mz(-this.mapDef.depth / 2),
      this.mapDef.width * scale,
      this.mapDef.depth * scale
    );
  }

  private emitHud() {
    const p = this.player;
    const maxReload = TURRET_STATS[p.turretType].reload;
    const reload = p.charging ? 0 : Math.max(0, Math.min(1, 1 - p.reloadTimer / maxReload));
    const charge = p.charging ? Math.max(0, Math.min(1, 1 - p.chargeTimer / RAILGUN_CHARGE)) : 0;

    this.onHudUpdate({
      mapId: this.mapId,
      sky: this.sky,
      cameraMode: this.cameraMode,
      turret: p.turretType,
      paint: this.paintId,
      botsEnabled: this.botsEnabled,
      muted: this.audio.isMuted(),
      hp: Math.ceil(p.hp),
      maxHp: p.maxHp,
      reload,
      charge,
      respawnTimer: p.alive ? 0 : Math.ceil(p.respawnTimer),
      scoreBlue: this.scoreBlue,
      scoreRed: this.scoreRed,
      crystals: this.crystals,
      kills: this.kills,
      carryingFlag: this.builtMap?.flags.red.state === "carried",
      buffs: {
        armor: Math.ceil(this.buffs.armor),
        damage: Math.ceil(this.buffs.damage),
        nitro: Math.ceil(this.buffs.nitro),
      },
      goldIncoming: this.goldParachute !== null,
      speedKmh: Math.round(Math.abs(p.speed) * 3.6),
      speedScale: this.playerSpeedScale,
      accelScale: this.playerAccelScale,
      maxSpeedKmh: Math.round(hullById(this.playerHull).kmh * this.playerSpeedScale),
      accelSeconds: Math.round(
        ((hullById(this.playerHull).kmh / 3.6) /
          (PLAYER_DRIVE.accelFwd * hullById(this.playerHull).accelMul * this.playerAccelScale)) *
          10
      ) / 10,
      hull: this.playerHull,
      team: this.teamHud(),
      aimLocked: this.aimLocked,
      sensitivity: this.sensitivity,
      smoothing: this.smoothing,
      toast: this.toast,
    });
  }

  private loop = (now: number) => {
    if (this.disposed) return;
    this.rafId = requestAnimationFrame(this.loop);

    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;
    this.elapsed += dt;

    this.updatePlayer(dt);
    this.updateBots(dt);
    this.updateWorldItems(dt);
    this.updateVfx(dt);
    this.updateCamera(dt);

    this.renderer.render(this.scene, this.camera);

    this.minimapAccum += dt;
    if (this.minimapAccum >= 0.065) {
      this.minimapAccum = 0;
      this.drawMinimap();
    }

    this.hudAccum += dt;
    if (this.hudAccum >= 0.08) {
      this.hudAccum = 0;
      this.emitHud();
    }
  };

  public dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.rafId);

    window.removeEventListener("resize", this.handleResize);
    window.removeEventListener("keydown", this.handleKeyDown);
    window.removeEventListener("keyup", this.handleKeyUp);
    window.removeEventListener("pointermove", this.handlePointerMove);
    window.removeEventListener("pointerup", this.handlePointerUp);
    document.removeEventListener("pointerlockchange", this.handlePointerLockChange);
    if (document.pointerLockElement === this.renderer.domElement) {
      try {
        document.exitPointerLock();
      } catch {
        // ignore
      }
    }

    const dom = this.renderer.domElement;
    dom.removeEventListener("pointerdown", this.handlePointerDown);
    dom.removeEventListener("wheel", this.handleWheel);
    dom.removeEventListener("contextmenu", this.handleContextMenu);

    this.clearDynamicVfx();
    this.builtMap?.dispose();
    this.player?.visual.dispose();
    this.bots.forEach((b) => b.visual.dispose());
    this.particleGeo.dispose();
    this.shellGeo.dispose();
    this.skyDome.geometry.dispose();
    (this.skyDome.material as THREE.Material).dispose();
    this.sunOrb.geometry.dispose();
    (this.sunOrb.material as THREE.Material).dispose();
    this.starField.geometry.dispose();
    (this.starField.material as THREE.Material).dispose();
    this.aimReticle.geometry.dispose();
    (this.aimReticle.material as THREE.Material).dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.orbit.dispose();
    this.renderer.dispose();

    if (dom.parentElement === this.container) {
      this.container.removeChild(dom);
    }
  }
}
