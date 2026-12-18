export const TILE = 5;

export type MapId = "sandbox" | "polygon" | "silence";
export type SkyPreset = "day" | "sunset" | "night";
export type CameraMode = "drive" | "explore";
export type TurretType = "smoky" | "railgun" | "twins" | "plasma" | "thunder";
export type Team = "blue" | "red";
export type RampDir = "+x" | "-x" | "+z" | "-z";
export type SurfaceKind = "asphalt" | "concrete" | "grass" | "steel";
export type DropType = "repair" | "armor" | "damage" | "nitro" | "gold";
export type ContainerColor = "red" | "blue" | "ochre" | "olive";
export type BuildingStyle = "stucco" | "brick" | "industrial";
export type PaintId = "olive" | "steel" | "cobalt" | "ruby" | "desert";
export type HullId = "light" | "medium" | "heavy";

export interface PaintConfig {
  id: PaintId;
  label: string;
  primary: string;
  secondary: string;
  accent: string;
  swatch: string;
}

export const PAINTS: PaintConfig[] = [
  {
    id: "olive",
    label: "Verde",
    primary: "#4a6b3b",
    secondary: "#354c2a",
    accent: "#7cff3a",
    swatch: "#4a6b3b",
  },
  {
    id: "cobalt",
    label: "Cobalto",
    primary: "#2d5ea8",
    secondary: "#1e3f73",
    accent: "#60a5fa",
    swatch: "#2d5ea8",
  },
  {
    id: "steel",
    label: "Aço",
    primary: "#5b6470",
    secondary: "#3d444d",
    accent: "#38bdf8",
    swatch: "#5b6470",
  },
  {
    id: "desert",
    label: "Deserto",
    primary: "#b8965a",
    secondary: "#876a38",
    accent: "#facc15",
    swatch: "#b8965a",
  },
  {
    id: "ruby",
    label: "Rubi",
    primary: "#9e3333",
    secondary: "#6b1f1f",
    accent: "#fb7185",
    swatch: "#9e3333",
  },
];

export const MAP_META: Array<{ id: MapId; label: string; subtitle: string }> = [
  { id: "sandbox", label: "Sandbox", subtitle: "Platô central" },
  { id: "polygon", label: "Polygon", subtitle: "Arena & ponte" },
  { id: "silence", label: "Silence", subtitle: "Dois níveis" },
];

export const SKY_META: Array<{ id: SkyPreset; label: string }> = [
  { id: "day", label: "Dia" },
  { id: "sunset", label: "Entardecer" },
  { id: "night", label: "Noite" },
];

export interface HullConfig {
  id: HullId;
  label: string;
  /** Nome do modelo aprovado de tanque para esta classe */
  tankName: string;
  /** Torre assinatura do modelo aprovado */
  defaultTurret: TurretType;
  /** Velocidade máxima, frente e ré, em km/h */
  kmh: number;
  /** Tamanho visual e raio de colisão relativo à carroceria média */
  scale: number;
  /** Multiplicador de aceleração (leve responde mais, pesada menos) */
  accelMul: number;
  /** Vida relativa à carroceria média */
  hpMul: number;
  /** Dano relativo à carroceria média */
  dmgMul: number;
  blurb: string;
}

export const HULLS: HullConfig[] = [
  {
    id: "light",
    label: "Leve",
    tankName: "Falcão",
    defaultTurret: "twins",
    kmh: 35,
    scale: 0.82,
    accelMul: 1.35,
    hpMul: 0.72,
    dmgMul: 0.85,
    blurb: "Rápida e frágil",
  },
  {
    id: "medium",
    label: "Mediana",
    tankName: "Valquíria",
    defaultTurret: "plasma",
    kmh: 25,
    scale: 1,
    accelMul: 1,
    hpMul: 1,
    dmgMul: 1,
    blurb: "Equilíbrio",
  },
  {
    id: "heavy",
    label: "Pesada",
    tankName: "Bastião",
    defaultTurret: "thunder",
    kmh: 15,
    scale: 1.22,
    accelMul: 0.72,
    hpMul: 1.45,
    dmgMul: 1.25,
    blurb: "Lenta e resistente",
  },
];

export const TURRETS: Array<{
  id: TurretType;
  label: string;
  key: string;
  blurb: string;
}> = [
  { id: "smoky", label: "Smoky", key: "1", blurb: "Canhão clássico equilibrado" },
  { id: "railgun", label: "Railgun", key: "2", blurb: "Feixe carregado perfurante" },
  { id: "twins", label: "Gêmeo", key: "3", blurb: "Autocanhões duplos velozes" },
  { id: "plasma", label: "Plasma", key: "4", blurb: "Disparo energético médio" },
  { id: "thunder", label: "Trovão", key: "5", blurb: "Obus pesado devastador" },
];

export function hullById(id: HullId): HullConfig {
  return HULLS.find((h) => h.id === id) ?? HULLS[1];
}

export const TEAM_SIZE = 3;

export interface TeamMemberHud {
  id: string;
  name: string;
  team: Team;
  isPlayer: boolean;
  hull: HullId;
  hp: number;
  maxHp: number;
  alive: boolean;
}

export interface GroundPatch {
  /** Center X in meters */
  x: number;
  /** Center Z in meters */
  z: number;
  /** Width along X in meters */
  w: number;
  /** Depth along Z in meters */
  d: number;
  surface: SurfaceKind;
  y?: number;
  roadAxis?: "x" | "z";
}

export interface PlateauSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  yBottom: number;
  yTop: number;
  surface: SurfaceKind;
  /** Optional low decorative/blocking parapet segments on edges (1 = add railing/curb) */
  curb?: boolean;
  /** Optional blocking solid edges */
  parapets?: Array<"n" | "s" | "e" | "w">;
  /** Optional gap openings in parapet segments (in world coords along the edge) */
  parapetGaps?: Array<{ edge: "n" | "s" | "e" | "w"; from: number; to: number }>;
  /** Wall color tone */
  wallTone?: "concrete" | "dark";
}

export interface RampSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  yLow: number;
  yHigh: number;
  /** Direction going UP the ramp */
  dir: RampDir;
  /** Whether to add thin low side curbs */
  sideCurbs?: boolean;
}

export interface BridgeSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  yTop: number;
  thickness?: number;
  /** Axis the bridge spans along (railings go along the sides) */
  axis: "x" | "z";
  /** Add vertical steel truss girders */
  truss?: boolean;
  /** Support pillar placement ends */
  pillars?: boolean;
}

export interface BuildingSpec {
  x: number;
  z: number;
  w: number;
  d: number;
  yBottom: number;
  height: number;
  style: BuildingStyle;
  windows?: boolean;
  roofProps?: boolean;
  sign?: { text: string; side: "n" | "s" | "e" | "w"; color?: string };
}

export interface ContainerSpec {
  x: number;
  z: number;
  yBottom: number;
  color: ContainerColor;
  axis: "x" | "z";
  /** Optional 1 for standard 5.6x2.4x2.5, or compact */
  length?: number;
}

export interface CrateSpec {
  x: number;
  z: number;
  yBottom: number;
  size?: number;
  rotY?: number;
}

export interface BarrierSpec {
  x: number;
  z: number;
  yBottom: number;
  length: number;
  axis: "x" | "z";
  scheme?: "hazard" | "redwhite" | "concrete";
  height?: number;
}

export interface SiloSpec {
  x: number;
  z: number;
  yBottom: number;
  radius: number;
  height: number;
  teamStripe?: "blue" | "red" | "amber";
}

export interface BillboardSpec {
  x: number;
  z: number;
  yBottom: number;
  rotY: number;
  variant: "title" | "sandbox" | "polygon" | "silence" | "blue" | "red" | "hazard";
  width?: number;
  height?: number;
}

export interface TreeSpec {
  x: number;
  z: number;
  yBottom: number;
  kind: "pine" | "oak";
  scale?: number;
}

export interface BushSpec {
  x: number;
  z: number;
  yBottom: number;
  scale?: number;
}

export interface LampSpec {
  x: number;
  z: number;
  yBottom: number;
  rotY: number;
  height?: number;
}

export interface DropZoneSpec {
  id: string;
  x: number;
  z: number;
  y: number;
  type: DropType;
}

export interface FlagSpec {
  team: Team;
  x: number;
  z: number;
  y: number;
}

export interface SpawnSpec {
  team: Team;
  x: number;
  z: number;
  y: number;
  yaw: number;
}

export interface MapDefinition {
  id: MapId;
  name: string;
  /** Arena width (X) in meters */
  width: number;
  /** Arena depth (Z) in meters */
  depth: number;
  baseSurface: SurfaceKind;
  /** Perimeter wall height */
  wallHeight: number;
  /** Initial orbit camera view for explore mode */
  exploreCamera: { pos: [number, number, number]; target: [number, number, number] };
  /** Player primary spawn */
  playerSpawn: { x: number; z: number; y: number; yaw: number };
  patches: GroundPatch[];
  plateaus: PlateauSpec[];
  ramps: RampSpec[];
  bridges: BridgeSpec[];
  buildings: BuildingSpec[];
  containers: ContainerSpec[];
  crates: CrateSpec[];
  barriers: BarrierSpec[];
  silos: SiloSpec[];
  billboards: BillboardSpec[];
  trees: TreeSpec[];
  bushes: BushSpec[];
  lamps: LampSpec[];
  dropZones: DropZoneSpec[];
  flags: FlagSpec[];
  botSpawns: SpawnSpec[];
  waypoints: Array<{ x: number; z: number }>;
}

// Collision primitives derived from MapDefinition
export interface FloorCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  y: number;
  thickness: number;
  isBridge?: boolean;
}

export interface RampCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  yLow: number;
  yHigh: number;
  dir: RampDir;
}

export interface SolidCollider {
  minX: number;
  maxX: number;
  minZ: number;
  maxZ: number;
  minY: number;
  maxY: number;
  blocksShot: boolean;
}

export interface HudToast {
  id: number;
  text: string;
  tone: "gold" | "blue" | "red" | "green" | "info";
}

export interface HudSnapshot {
  mapId: MapId;
  sky: SkyPreset;
  cameraMode: CameraMode;
  turret: TurretType;
  paint: PaintId;
  hull: HullId;
  team: TeamMemberHud[];
  botsEnabled: boolean;
  muted: boolean;
  hp: number;
  maxHp: number;
  /** 0 = just fired, 1 = ready */
  reload: number;
  /** 0..1 when railgun is charging */
  charge: number;
  respawnTimer: number;
  scoreBlue: number;
  scoreRed: number;
  crystals: number;
  kills: number;
  carryingFlag: boolean;
  buffs: {
    armor: number;
    damage: number;
    nitro: number;
  };
  goldIncoming: boolean;
  speedKmh: number;
  /** Multiplicadores do painel de velocidade (1 = padrão) */
  speedScale: number;
  accelScale: number;
  /** Velocidade máxima atual em km/h (frente e ré) */
  maxSpeedKmh: number;
  /** Tempo aproximado de 0 até a velocidade máxima, em segundos */
  accelSeconds: number;
  aimLocked: boolean;
  sensitivity: number;
  smoothing: boolean;
  toast: HudToast | null;
}
