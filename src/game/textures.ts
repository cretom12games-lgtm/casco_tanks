import * as THREE from "three";
import type {
  BillboardSpec,
  ContainerColor,
  DropType,
  SkyPreset,
  Team,
} from "./types";

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function makeCanvas(w: number, h = w): [HTMLCanvasElement, CanvasRenderingContext2D] {
  const canvas = document.createElement("canvas");
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext("2d")!;
  return [canvas, ctx];
}

function toTexture(
  canvas: HTMLCanvasElement,
  repeat = true,
  anisotropy = 8
): THREE.CanvasTexture {
  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = anisotropy;
  if (repeat) {
    tex.wrapS = THREE.RepeatWrapping;
    tex.wrapT = THREE.RepeatWrapping;
  } else {
    tex.wrapS = THREE.ClampToEdgeWrapping;
    tex.wrapT = THREE.ClampToEdgeWrapping;
  }
  tex.needsUpdate = true;
  return tex;
}

export class TextureLibrary {
  private cache = new Map<string, THREE.CanvasTexture>();
  private maxAniso: number;

  constructor(maxAnisotropy = 8) {
    this.maxAniso = Math.min(8, Math.max(1, maxAnisotropy));
  }

  private getOrCreate(key: string, fn: () => THREE.CanvasTexture): THREE.CanvasTexture {
    const existing = this.cache.get(key);
    if (existing) return existing;
    const created = fn();
    this.cache.set(key, created);
    return created;
  }

  /** Clone with independent repeat values sharing the underlying canvas image */
  public cloneRepeat(keyTex: THREE.CanvasTexture, rx: number, ry: number): THREE.CanvasTexture {
    const c = keyTex.clone();
    c.repeat.set(rx, ry);
    c.wrapS = THREE.RepeatWrapping;
    c.wrapT = THREE.RepeatWrapping;
    c.anisotropy = this.maxAniso;
    c.colorSpace = THREE.SRGBColorSpace;
    c.needsUpdate = true;
    return c;
  }

  public grass(): THREE.CanvasTexture {
    return this.getOrCreate("grass", () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(101);
      ctx.fillStyle = "#5f9640";
      ctx.fillRect(0, 0, 256, 256);

      // Soft painterly patches (wrapped across edges)
      for (let i = 0; i < 90; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 12 + rand() * 28;
        const tone = rand() > 0.45 ? "rgba(122, 174, 72, 0.22)" : "rgba(63, 108, 39, 0.22)";
        ctx.fillStyle = tone;
        for (const ox of [-256, 0, 256]) {
          for (const oy of [-256, 0, 256]) {
            ctx.beginPath();
            ctx.arc(x + ox, y + oy, r, 0, Math.PI * 2);
            ctx.fill();
          }
        }
      }

      // Subtle grass blade strokes
      for (let i = 0; i < 1100; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const len = 3 + rand() * 5;
        ctx.strokeStyle =
          rand() > 0.5 ? "rgba(148, 198, 86, 0.35)" : "rgba(49, 86, 30, 0.28)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + (rand() - 0.5) * 3, y - len);
        ctx.stroke();
      }

      // Faint Tanki modular grid seam (super subtle)
      ctx.strokeStyle = "rgba(40, 72, 24, 0.08)";
      ctx.lineWidth = 2;
      ctx.strokeRect(1, 1, 254, 254);

      return toTexture(c, true, this.maxAniso);
    });
  }

  public asphalt(withStripe: "none" | "x" | "z" = "none"): THREE.CanvasTexture {
    return this.getOrCreate(`asphalt_${withStripe}`, () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(202);
      ctx.fillStyle = "#52575e";
      ctx.fillRect(0, 0, 256, 256);

      // Warm/cool tonal variation
      for (let i = 0; i < 70; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const r = 14 + rand() * 32;
        ctx.fillStyle = rand() > 0.5 ? "rgba(104,110,118,0.16)" : "rgba(48,52,58,0.18)";
        ctx.beginPath();
        ctx.arc(x, y, r, 0, Math.PI * 2);
        ctx.fill();
      }

      // Mineral aggregate speckles
      for (let i = 0; i < 2400; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        const v = 60 + Math.floor(rand() * 58);
        ctx.fillStyle = `rgba(${v},${v + 2},${v + 4},0.34)`;
        ctx.fillRect(x, y, 1.5, 1.5);
      }

      // Faint dashed road stripe
      if (withStripe !== "none") {
        ctx.fillStyle = "rgba(232, 224, 198, 0.55)";
        if (withStripe === "x") {
          ctx.fillRect(28, 122, 86, 12);
          ctx.fillRect(150, 122, 78, 12);
        } else {
          ctx.fillRect(122, 28, 12, 86);
          ctx.fillRect(122, 150, 12, 78);
        }
      }

      return toTexture(c, true, this.maxAniso);
    });
  }

  public concreteFloor(): THREE.CanvasTexture {
    return this.getOrCreate("concreteFloor", () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(303);
      ctx.fillStyle = "#b7b2a6";
      ctx.fillRect(0, 0, 256, 256);

      // 2x2 precast slabs inside one 5m tile
      const half = 128;
      for (let gx = 0; gx < 2; gx++) {
        for (let gy = 0; gy < 2; gy++) {
          const shift = Math.floor((rand() - 0.5) * 14);
          ctx.fillStyle = `rgb(${182 + shift},${177 + shift},${165 + shift})`;
          ctx.fillRect(gx * half + 2, gy * half + 2, half - 4, half - 4);
        }
      }

      // Subtle concrete speckle & blotches
      for (let i = 0; i < 1600; i++) {
        const x = rand() * 256;
        const y = rand() * 256;
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,252,244,0.16)" : "rgba(74,70,62,0.15)";
        ctx.fillRect(x, y, 2, 2);
      }

      // Crisp expansion joints with subtle highlight bevel
      ctx.strokeStyle = "rgba(78, 74, 66, 0.55)";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(0, 128);
      ctx.lineTo(256, 128);
      ctx.moveTo(128, 0);
      ctx.lineTo(128, 256);
      ctx.strokeRect(1.5, 1.5, 253, 253);
      ctx.stroke();

      ctx.strokeStyle = "rgba(240, 236, 224, 0.35)";
      ctx.lineWidth = 1.5;
      ctx.strokeRect(4, 4, 120, 120);
      ctx.strokeRect(132, 4, 120, 120);
      ctx.strokeRect(4, 132, 120, 120);
      ctx.strokeRect(132, 132, 120, 120);

      return toTexture(c, true, this.maxAniso);
    });
  }

  public concreteWall(dark = false): THREE.CanvasTexture {
    return this.getOrCreate(`concreteWall_${dark}`, () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(dark ? 405 : 404);
      ctx.fillStyle = dark ? "#7c8085" : "#a9a59b";
      ctx.fillRect(0, 0, 256, 256);

      // Vertical segmented retaining-wall panels
      const cols = 4;
      const cw = 256 / cols;
      for (let i = 0; i < cols; i++) {
        const d = Math.floor((rand() - 0.5) * 14);
        const base = dark ? 124 : 168;
        ctx.fillStyle = `rgb(${base + d},${base - 2 + d},${base - 8 + d})`;
        ctx.fillRect(i * cw + 2, 0, cw - 4, 256);

        // Recessed decorative panel groove
        ctx.strokeStyle = "rgba(50,52,54,0.22)";
        ctx.lineWidth = 2;
        ctx.strokeRect(i * cw + 10, 28, cw - 20, 194);
      }

      // Vertical seams
      ctx.fillStyle = "rgba(45,45,42,0.5)";
      for (let i = 0; i < cols; i++) {
        ctx.fillRect(i * cw, 0, 3, 256);
      }

      // Grain
      for (let i = 0; i < 1200; i++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.1)" : "rgba(40,40,36,0.12)";
        ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
      }

      // Top light concrete coping band
      ctx.fillStyle = dark ? "#9ea2a6" : "#d0cbc0";
      ctx.fillRect(0, 0, 256, 18);
      ctx.fillStyle = "rgba(40,40,38,0.35)";
      ctx.fillRect(0, 18, 256, 3);

      // Subtle earthy moss/grime along bottom edge (classic Tanki touch!)
      const grad = ctx.createLinearGradient(0, 190, 0, 256);
      grad.addColorStop(0, "rgba(54, 62, 42, 0)");
      grad.addColorStop(1, "rgba(48, 56, 38, 0.52)");
      ctx.fillStyle = grad;
      ctx.fillRect(0, 190, 256, 66);

      return toTexture(c, true, this.maxAniso);
    });
  }

  /** Ramp surface: U runs across width, V runs from 0 (bottom/low) to 1 (top/high) */
  public rampSurface(): THREE.CanvasTexture {
    return this.getOrCreate("rampSurface", () => {
      const [c, ctx] = makeCanvas(256, 512);
      const rand = mulberry32(505);
      ctx.fillStyle = "#5c6169";
      ctx.fillRect(0, 0, 256, 512);

      // Ribbed concrete traction ridges
      for (let y = 0; y < 512; y += 16) {
        ctx.fillStyle = "rgba(35,38,42,0.32)";
        ctx.fillRect(0, y, 256, 4);
        ctx.fillStyle = "rgba(180,186,192,0.14)";
        ctx.fillRect(0, y + 4, 256, 2);
      }

      // Aggregate noise
      for (let i = 0; i < 2000; i++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.08)" : "rgba(20,22,25,0.14)";
        ctx.fillRect(rand() * 256, rand() * 512, 2, 2);
      }

      // Side yellow guide lines
      ctx.fillStyle = "rgba(235, 186, 44, 0.72)";
      ctx.fillRect(10, 0, 8, 512);
      ctx.fillRect(238, 0, 8, 512);

      // Bold chevron hazard bands at top and bottom lip
      const drawHazardBand = (yStart: number, h: number) => {
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, yStart, 256, h);
        ctx.clip();
        ctx.fillStyle = "#e6b422";
        ctx.fillRect(0, yStart, 256, h);
        ctx.fillStyle = "#26282b";
        for (let x = -64; x < 340; x += 40) {
          ctx.beginPath();
          ctx.moveTo(x, yStart);
          ctx.lineTo(x + 20, yStart);
          ctx.lineTo(x + 4, yStart + h);
          ctx.lineTo(x - 16, yStart + h);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
        ctx.fillStyle = "rgba(0,0,0,0.4)";
        ctx.fillRect(0, yStart, 256, 2);
        ctx.fillRect(0, yStart + h - 2, 256, 2);
      };

      drawHazardBand(0, 32);
      drawHazardBand(480, 32);

      // Subtle painted upward chevron arrow in center
      ctx.strokeStyle = "rgba(240, 232, 200, 0.28)";
      ctx.lineWidth = 14;
      ctx.lineCap = "square";
      ctx.lineJoin = "miter";
      for (const cy of [185, 325]) {
        ctx.beginPath();
        ctx.moveTo(74, cy + 36);
        ctx.lineTo(128, cy - 18);
        ctx.lineTo(182, cy + 36);
        ctx.stroke();
      }

      return toTexture(c, false, this.maxAniso);
    });
  }

  public steelDeck(): THREE.CanvasTexture {
    return this.getOrCreate("steelDeck", () => {
      const [c, ctx] = makeCanvas(256);
      ctx.fillStyle = "#52606e";
      ctx.fillRect(0, 0, 256, 256);

      // Panel seams
      ctx.strokeStyle = "#313b45";
      ctx.lineWidth = 4;
      ctx.strokeRect(2, 2, 124, 124);
      ctx.strokeRect(130, 2, 124, 124);
      ctx.strokeRect(2, 130, 124, 124);
      ctx.strokeRect(130, 130, 124, 124);

      // Diamond plate tread bumps
      ctx.strokeStyle = "rgba(182, 204, 224, 0.26)";
      ctx.lineWidth = 2;
      for (let y = 16; y < 256; y += 24) {
        for (let x = 16; x < 256; x += 24) {
          ctx.beginPath();
          if (((x + y) / 24) % 2 === 0) {
            ctx.moveTo(x - 5, y - 3);
            ctx.lineTo(x + 5, y + 3);
          } else {
            ctx.moveTo(x - 5, y + 3);
            ctx.lineTo(x + 5, y - 3);
          }
          ctx.stroke();
        }
      }

      // Rivets at panel corners
      ctx.fillStyle = "#2b343d";
      for (const px of [12, 116, 140, 244]) {
        for (const py of [12, 116, 140, 244]) {
          ctx.beginPath();
          ctx.arc(px, py, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      return toTexture(c, true, this.maxAniso);
    });
  }

  public brickWall(): THREE.CanvasTexture {
    return this.getOrCreate("brickWall", () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(606);
      // Mortar base
      ctx.fillStyle = "#c9beae";
      ctx.fillRect(0, 0, 256, 256);

      const rows = 12;
      const cols = 6;
      const bh = 256 / rows;
      const bw = 256 / cols;
      for (let r = 0; r < rows; r++) {
        const offset = (r % 2) * (bw * 0.5);
        for (let col = -1; col <= cols; col++) {
          const v = Math.floor((rand() - 0.5) * 28);
          ctx.fillStyle = `rgb(${164 + v},${82 + Math.floor(v * 0.6)},${62 + Math.floor(v * 0.5)})`;
          ctx.fillRect(col * bw + offset + 2, r * bh + 2, bw - 4, bh - 4);
        }
      }

      // Concrete base plinth
      ctx.fillStyle = "#8f8b82";
      ctx.fillRect(0, 212, 256, 44);
      ctx.fillStyle = "#b5b0a6";
      ctx.fillRect(0, 208, 256, 5);

      return toTexture(c, true, this.maxAniso);
    });
  }

  public stuccoWall(industrial = false): THREE.CanvasTexture {
    return this.getOrCreate(`stucco_${industrial}`, () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(industrial ? 708 : 707);
      ctx.fillStyle = industrial ? "#c2c7cc" : "#dfd2b8";
      ctx.fillRect(0, 0, 256, 256);

      for (let i = 0; i < 1600; i++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(255,255,255,0.14)" : "rgba(70,62,48,0.1)";
        ctx.fillRect(rand() * 256, rand() * 256, 2.5, 2.5);
      }

      // Subtle painted industrial stripe
      ctx.fillStyle = industrial ? "#4f6d8a" : "#c4844c";
      ctx.fillRect(0, 168, 256, 22);

      // Lower concrete plinth
      ctx.fillStyle = "#8a8d90";
      ctx.fillRect(0, 198, 256, 58);
      ctx.fillStyle = "#aeb2b5";
      ctx.fillRect(0, 194, 256, 5);

      // Top parapet trim
      ctx.fillStyle = industrial ? "#8f969e" : "#c7b99b";
      ctx.fillRect(0, 0, 256, 16);

      return toTexture(c, true, this.maxAniso);
    });
  }

  public roofTar(): THREE.CanvasTexture {
    return this.getOrCreate("roofTar", () => {
      const [c, ctx] = makeCanvas(256);
      const rand = mulberry32(808);
      ctx.fillStyle = "#6e7278";
      ctx.fillRect(0, 0, 256, 256);
      for (let i = 0; i < 1800; i++) {
        ctx.fillStyle = rand() > 0.5 ? "rgba(210,214,220,0.14)" : "rgba(32,34,38,0.18)";
        ctx.fillRect(rand() * 256, rand() * 256, 2, 2);
      }
      ctx.strokeStyle = "rgba(42,45,50,0.45)";
      ctx.lineWidth = 3;
      for (let x = 0; x <= 256; x += 64) {
        ctx.beginPath();
        ctx.moveTo(x, 0);
        ctx.lineTo(x, 256);
        ctx.stroke();
      }
      return toTexture(c, true, this.maxAniso);
    });
  }

  public windowPane(): THREE.CanvasTexture {
    return this.getOrCreate("windowPane", () => {
      const [c, ctx] = makeCanvas(128, 128);
      // Frame
      ctx.fillStyle = "#2d353e";
      ctx.fillRect(0, 0, 128, 128);
      // Glass gradient
      const g = ctx.createLinearGradient(0, 0, 0, 128);
      g.addColorStop(0, "#4c6e8c");
      g.addColorStop(0.55, "#2b4257");
      g.addColorStop(1, "#1e2e3d");
      ctx.fillStyle = g;
      ctx.fillRect(8, 8, 112, 112);

      // Diagonal crisp reflection glint
      ctx.fillStyle = "rgba(205, 232, 255, 0.28)";
      ctx.beginPath();
      ctx.moveTo(16, 112);
      ctx.lineTo(54, 16);
      ctx.lineTo(74, 16);
      ctx.lineTo(36, 112);
      ctx.closePath();
      ctx.fill();

      ctx.fillStyle = "rgba(205, 232, 255, 0.14)";
      ctx.beginPath();
      ctx.moveTo(58, 112);
      ctx.lineTo(92, 16);
      ctx.lineTo(100, 16);
      ctx.lineTo(66, 112);
      ctx.closePath();
      ctx.fill();

      // Mullions
      ctx.fillStyle = "#2d353e";
      ctx.fillRect(61, 8, 6, 112);
      ctx.fillRect(8, 61, 112, 6);

      return toTexture(c, false, this.maxAniso);
    });
  }

  public container(color: ContainerColor): THREE.CanvasTexture {
    return this.getOrCreate(`container_${color}`, () => {
      const palette: Record<ContainerColor, { base: string; dark: string; light: string; code: string }> = {
        red: { base: "#b4433b", dark: "#7d2822", light: "#cf6057", code: "TK-42" },
        blue: { base: "#2f64a1", dark: "#1d426e", light: "#4a80bd", code: "TK-09" },
        ochre: { base: "#c88f32", dark: "#8c6018", light: "#e0ab4c", code: "TK-17" },
        olive: { base: "#577043", dark: "#3a4d2b", light: "#718c5a", code: "TK-88" },
      };
      const p = palette[color];
      const [c, ctx] = makeCanvas(256, 128);
      ctx.fillStyle = p.base;
      ctx.fillRect(0, 0, 256, 128);

      // Corrugated steel ribs
      for (let x = 14; x < 242; x += 14) {
        ctx.fillStyle = p.dark;
        ctx.fillRect(x, 12, 5, 104);
        ctx.fillStyle = p.light;
        ctx.fillRect(x + 5, 12, 4, 104);
      }

      // Top & bottom frame beams
      ctx.fillStyle = p.dark;
      ctx.fillRect(0, 0, 256, 12);
      ctx.fillRect(0, 116, 256, 12);
      ctx.fillRect(0, 0, 12, 128);
      ctx.fillRect(244, 0, 12, 128);

      // Corner castings
      ctx.fillStyle = "#2b2f33";
      for (const [cx, cy] of [[0, 0], [242, 0], [0, 114], [242, 114]]) {
        ctx.fillRect(cx, cy, 14, 14);
      }

      // Subtle crisp stencil text
      ctx.fillStyle = "rgba(248, 246, 236, 0.85)";
      ctx.font = "bold 20px monospace";
      ctx.fillText(p.code, 24, 42);
      ctx.fillRect(24, 48, 48, 3);

      // Light grime at bottom
      const g = ctx.createLinearGradient(0, 96, 0, 128);
      g.addColorStop(0, "rgba(0,0,0,0)");
      g.addColorStop(1, "rgba(20,18,16,0.34)");
      ctx.fillStyle = g;
      ctx.fillRect(0, 96, 256, 32);

      return toTexture(c, false, this.maxAniso);
    });
  }

  public crate(): THREE.CanvasTexture {
    return this.getOrCreate("crate", () => {
      const [c, ctx] = makeCanvas(128);
      ctx.fillStyle = "#b98a52";
      ctx.fillRect(0, 0, 128, 128);

      // Horizontal planks
      for (let y = 16; y < 112; y += 19) {
        ctx.fillStyle = y % 2 === 0 ? "#c3945c" : "#ad7e48";
        ctx.fillRect(14, y, 100, 17);
        ctx.fillStyle = "#755029";
        ctx.fillRect(14, y + 17, 100, 2);
      }

      // Diagonal brace
      ctx.strokeStyle = "#9c6f3b";
      ctx.lineWidth = 14;
      ctx.beginPath();
      ctx.moveTo(16, 112);
      ctx.lineTo(112, 16);
      ctx.stroke();

      // Outer wooden frame
      ctx.strokeStyle = "#8a6032";
      ctx.lineWidth = 16;
      ctx.strokeRect(8, 8, 112, 112);

      // Border line
      ctx.strokeStyle = "#543819";
      ctx.lineWidth = 3;
      ctx.strokeRect(1.5, 1.5, 125, 125);
      ctx.strokeRect(16, 16, 96, 96);

      // Metal corner brackets
      ctx.fillStyle = "#3c4045";
      for (const [x, y] of [[2, 2], [112, 2], [2, 112], [112, 112]]) {
        ctx.fillRect(x, y, 14, 14);
      }

      return toTexture(c, false, this.maxAniso);
    });
  }

  public barrier(scheme: "hazard" | "redwhite" | "concrete"): THREE.CanvasTexture {
    return this.getOrCreate(`barrier_${scheme}`, () => {
      const [c, ctx] = makeCanvas(256, 64);
      ctx.fillStyle = "#b5b1a7";
      ctx.fillRect(0, 0, 256, 64);

      if (scheme !== "concrete") {
        const colA = scheme === "hazard" ? "#e5b224" : "#d9433b";
        const colB = scheme === "hazard" ? "#26282b" : "#f2f0e9";
        ctx.fillStyle = colB;
        ctx.fillRect(0, 0, 256, 30);
        ctx.save();
        ctx.beginPath();
        ctx.rect(0, 0, 256, 30);
        ctx.clip();
        ctx.fillStyle = colA;
        for (let x = -40; x < 300; x += 36) {
          ctx.beginPath();
          ctx.moveTo(x, 0);
          ctx.lineTo(x + 18, 0);
          ctx.lineTo(x + 4, 30);
          ctx.lineTo(x - 14, 30);
          ctx.closePath();
          ctx.fill();
        }
        ctx.restore();
      }

      ctx.fillStyle = "rgba(40,40,38,0.45)";
      ctx.fillRect(0, 30, 256, 3);
      ctx.fillRect(0, 56, 256, 8);

      return toTexture(c, true, this.maxAniso);
    });
  }

  public billboard(variant: BillboardSpec["variant"]): THREE.CanvasTexture {
    return this.getOrCreate(`billboard_${variant}`, () => {
      const [c, ctx] = makeCanvas(512, 224);
      const presets: Record<
        BillboardSpec["variant"],
        { bg1: string; bg2: string; accent: string; title: string; sub: string }
      > = {
        title: {
          bg1: "#1a2b1c",
          bg2: "#264028",
          accent: "#7cff3a",
          title: "TANKI ARENA",
          sub: "SETOR DE COMBATE 3D",
        },
        sandbox: {
          bg1: "#253447",
          bg2: "#18222e",
          accent: "#facc15",
          title: "SANDBOX",
          sub: "ZONA CLÁSSICA · 01",
        },
        polygon: {
          bg1: "#2f2a22",
          bg2: "#1d1a15",
          accent: "#fb923c",
          title: "POLYGON",
          sub: "ARENA CENTRAL · 02",
        },
        silence: {
          bg1: "#202b38",
          bg2: "#141c24",
          accent: "#38bdf8",
          title: "SILENCE",
          sub: "BASE SUPERIOR · 03",
        },
        blue: {
          bg1: "#153259",
          bg2: "#0e223d",
          accent: "#60a5fa",
          title: "BASE AZUL",
          sub: "SETOR DEFENSIVO",
        },
        red: {
          bg1: "#591919",
          bg2: "#3b1010",
          accent: "#f87171",
          title: "BASE VERMELHA",
          sub: "PERÍMETRO ATIVO",
        },
        hazard: {
          bg1: "#232528",
          bg2: "#17181a",
          accent: "#facc15",
          title: "ATENÇÃO",
          sub: "ACESSO DE RAMPAS",
        },
      };
      const p = presets[variant];
      const g = ctx.createLinearGradient(0, 0, 512, 224);
      g.addColorStop(0, p.bg1);
      g.addColorStop(1, p.bg2);
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 512, 224);

      // Diagonal industrial hazard strip on left
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, 34, 224);
      ctx.clip();
      ctx.fillStyle = p.accent;
      ctx.fillRect(0, 0, 34, 224);
      ctx.fillStyle = "rgba(0,0,0,0.45)";
      for (let y = -40; y < 280; y += 32) {
        ctx.beginPath();
        ctx.moveTo(0, y);
        ctx.lineTo(34, y + 18);
        ctx.lineTo(34, y + 32);
        ctx.lineTo(0, y + 14);
        ctx.closePath();
        ctx.fill();
      }
      ctx.restore();

      // Subtle border
      ctx.strokeStyle = p.accent;
      ctx.lineWidth = 6;
      ctx.strokeRect(10, 10, 492, 204);

      // Title
      ctx.fillStyle = "#f8fafc";
      ctx.font = "700 62px 'Chakra Petch', sans-serif";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(p.title, 266, 98);

      // Subtitle
      ctx.fillStyle = p.accent;
      ctx.font = "700 24px 'Chakra Petch', sans-serif";
      ctx.fillText(p.sub, 266, 158);

      return toTexture(c, false, this.maxAniso);
    });
  }

  public dropIcon(type: DropType, isDecal = false): THREE.CanvasTexture {
    return this.getOrCreate(`drop_${type}_${isDecal}`, () => {
      const [c, ctx] = makeCanvas(128);
      const colors: Record<DropType, { main: string; bg: string }> = {
        repair: { main: "#4ade80", bg: "#14532d" },
        armor: { main: "#38bdf8", bg: "#0c4a6e" },
        damage: { main: "#f87171", bg: "#7f1d1d" },
        nitro: { main: "#facc15", bg: "#713f12" },
        gold: { main: "#fbbf24", bg: "#78350f" },
      };
      const col = colors[type];

      if (isDecal) {
        ctx.clearRect(0, 0, 128, 128);
        // Painted ground circle ring
        ctx.strokeStyle = col.main;
        ctx.lineWidth = 7;
        ctx.beginPath();
        ctx.arc(64, 64, 52, 0, Math.PI * 2);
        ctx.stroke();

        ctx.fillStyle = "rgba(18, 22, 28, 0.36)";
        ctx.beginPath();
        ctx.arc(64, 64, 48, 0, Math.PI * 2);
        ctx.fill();

        // Corner ticks
        ctx.lineWidth = 4;
        for (let a = 0; a < 4; a++) {
          const ang = (a * Math.PI) / 2 + Math.PI / 4;
          ctx.beginPath();
          ctx.moveTo(64 + Math.cos(ang) * 40, 64 + Math.sin(ang) * 40);
          ctx.lineTo(64 + Math.cos(ang) * 58, 64 + Math.sin(ang) * 58);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = col.bg;
        ctx.fillRect(0, 0, 128, 128);
        ctx.strokeStyle = col.main;
        ctx.lineWidth = 10;
        ctx.strokeRect(5, 5, 118, 118);
      }

      // Draw crisp icon symbol
      ctx.fillStyle = type === "gold" ? "#fef08a" : isDecal ? col.main : "#ffffff";
      ctx.strokeStyle = col.main;
      if (type === "repair") {
        ctx.fillRect(52, 30, 24, 68);
        ctx.fillRect(30, 52, 68, 24);
      } else if (type === "armor") {
        ctx.beginPath();
        ctx.moveTo(64, 26);
        ctx.lineTo(96, 40);
        ctx.lineTo(90, 76);
        ctx.lineTo(64, 102);
        ctx.lineTo(38, 76);
        ctx.lineTo(32, 40);
        ctx.closePath();
        ctx.fill();
      } else if (type === "damage") {
        // Bold double chevron / diamond spike
        ctx.beginPath();
        ctx.moveTo(64, 24);
        ctx.lineTo(78, 52);
        ctx.lineTo(104, 64);
        ctx.lineTo(78, 76);
        ctx.lineTo(64, 104);
        ctx.lineTo(50, 76);
        ctx.lineTo(24, 64);
        ctx.lineTo(50, 52);
        ctx.closePath();
        ctx.fill();
      } else if (type === "nitro") {
        // Lightning bolt
        ctx.beginPath();
        ctx.moveTo(72, 24);
        ctx.lineTo(38, 68);
        ctx.lineTo(62, 68);
        ctx.lineTo(54, 104);
        ctx.lineTo(90, 58);
        ctx.lineTo(66, 58);
        ctx.closePath();
        ctx.fill();
      } else {
        // 5-point gold star
        ctx.beginPath();
        for (let i = 0; i < 10; i++) {
          const r = i % 2 === 0 ? 36 : 16;
          const ang = -Math.PI / 2 + (i * Math.PI) / 5;
          const px = 64 + Math.cos(ang) * r;
          const py = 64 + Math.sin(ang) * r;
          if (i === 0) ctx.moveTo(px, py);
          else ctx.lineTo(px, py);
        }
        ctx.closePath();
        ctx.fill();
      }

      return toTexture(c, false, this.maxAniso);
    });
  }

  public basePadDecal(team: Team): THREE.CanvasTexture {
    return this.getOrCreate(`basePad_${team}`, () => {
      const [c, ctx] = makeCanvas(256);
      const col = team === "blue" ? "#3b82f6" : "#ef4444";
      const light = team === "blue" ? "#93c5fd" : "#fca5a5";
      ctx.clearRect(0, 0, 256, 256);

      ctx.fillStyle = team === "blue" ? "rgba(30, 64, 175, 0.24)" : "rgba(153, 27, 27, 0.24)";
      ctx.beginPath();
      ctx.arc(128, 128, 114, 0, Math.PI * 2);
      ctx.fill();

      ctx.strokeStyle = col;
      ctx.lineWidth = 10;
      ctx.beginPath();
      ctx.arc(128, 128, 108, 0, Math.PI * 2);
      ctx.stroke();

      ctx.strokeStyle = light;
      ctx.lineWidth = 4;
      ctx.setLineDash([22, 14]);
      ctx.beginPath();
      ctx.arc(128, 128, 86, 0, Math.PI * 2);
      ctx.stroke();
      ctx.setLineDash([]);

      // Inner emblem chevron
      ctx.strokeStyle = light;
      ctx.lineWidth = 8;
      ctx.beginPath();
      ctx.moveTo(88, 142);
      ctx.lineTo(128, 102);
      ctx.lineTo(168, 142);
      ctx.stroke();

      return toTexture(c, false, this.maxAniso);
    });
  }

  public flagCloth(team: Team): THREE.CanvasTexture {
    return this.getOrCreate(`flag_${team}`, () => {
      const [c, ctx] = makeCanvas(128, 80);
      ctx.fillStyle = team === "blue" ? "#2563eb" : "#dc2626";
      ctx.fillRect(0, 0, 128, 80);
      ctx.fillStyle = team === "blue" ? "#1d4ed8" : "#b91c1c";
      ctx.fillRect(0, 0, 128, 14);
      ctx.fillRect(0, 66, 128, 14);
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.moveTo(64, 18);
      ctx.lineTo(84, 40);
      ctx.lineTo(64, 62);
      ctx.lineTo(44, 40);
      ctx.closePath();
      ctx.fill();
      return toTexture(c, false, this.maxAniso);
    });
  }

  /** Returns a fresh cloneable tank caterpillar track texture for UV scrolling */
  public createTankTrack(): THREE.CanvasTexture {
    const base = this.getOrCreate("tankTrack", () => {
      const [c, ctx] = makeCanvas(64, 128);
      ctx.fillStyle = "#222426";
      ctx.fillRect(0, 0, 64, 128);
      for (let y = 0; y < 128; y += 16) {
        ctx.fillStyle = "#34383d";
        ctx.fillRect(4, y + 2, 56, 10);
        ctx.fillStyle = "#4b5057";
        ctx.fillRect(8, y + 3, 20, 4);
        ctx.fillRect(36, y + 3, 20, 4);
        ctx.fillStyle = "#151618";
        ctx.fillRect(0, y + 13, 64, 3);
      }
      return toTexture(c, true, this.maxAniso);
    });
    const clone = base.clone();
    clone.wrapS = THREE.RepeatWrapping;
    clone.wrapT = THREE.RepeatWrapping;
    clone.repeat.set(1, 5);
    clone.needsUpdate = true;
    return clone;
  }

  public skyDome(preset: SkyPreset): THREE.CanvasTexture {
    return this.getOrCreate(`sky_${preset}`, () => {
      const [c, ctx] = makeCanvas(32, 256);
      const g = ctx.createLinearGradient(0, 0, 0, 256);
      if (preset === "day") {
        // Iconic vibrant crisp Tanki Online summer sky!
        g.addColorStop(0.0, "#1c6fd1");
        g.addColorStop(0.32, "#4ca1f0");
        g.addColorStop(0.49, "#a9dcfa");
        g.addColorStop(0.54, "#e6f2f5");
        g.addColorStop(0.62, "#8db07c");
        g.addColorStop(1.0, "#5b7d4e");
      } else if (preset === "sunset") {
        g.addColorStop(0.0, "#243763");
        g.addColorStop(0.28, "#6f5b7b");
        g.addColorStop(0.45, "#d97a54");
        g.addColorStop(0.52, "#ffd08a");
        g.addColorStop(0.59, "#8c6956");
        g.addColorStop(1.0, "#3b3532");
      } else {
        g.addColorStop(0.0, "#0c1629");
        g.addColorStop(0.34, "#162a47");
        g.addColorStop(0.5, "#264063");
        g.addColorStop(0.56, "#2c3f54");
        g.addColorStop(1.0, "#131b24");
      }
      ctx.fillStyle = g;
      ctx.fillRect(0, 0, 32, 256);
      const tex = new THREE.CanvasTexture(c);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.wrapS = THREE.ClampToEdgeWrapping;
      tex.wrapT = THREE.ClampToEdgeWrapping;
      tex.needsUpdate = true;
      return tex;
    });
  }

  public dispose() {
    for (const tex of this.cache.values()) {
      tex.dispose();
    }
    this.cache.clear();
  }
}
