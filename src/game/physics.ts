import * as THREE from "three";
import type {
  FloorCollider,
  MapDefinition,
  PlateauSpec,
  RampCollider,
  SolidCollider,
} from "./types";

export const PARAPET_THICKNESS = 0.65;
export const PARAPET_HEIGHT = 0.92;
export const WALL_THICKNESS = 1.4;

export interface BoxSegment {
  x: number;
  z: number;
  w: number;
  d: number;
  yBottom: number;
  height: number;
}

/** Shared helper so visual meshes and colliders match 1:1 */
export function computeParapetSegments(p: PlateauSpec): BoxSegment[] {
  if (!p.parapets || p.parapets.length === 0) return [];
  const segs: BoxSegment[] = [];
  const minX = p.x - p.w / 2;
  const maxX = p.x + p.w / 2;
  const minZ = p.z - p.d / 2;
  const maxZ = p.z + p.d / 2;
  const t = PARAPET_THICKNESS;

  for (const edge of p.parapets) {
    const isHoriz = edge === "n" || edge === "s";
    const spanStart = isHoriz ? minX : minZ;
    const spanEnd = isHoriz ? maxX : maxZ;

    const gaps = (p.parapetGaps ?? [])
      .filter((g) => g.edge === edge)
      .map((g) => ({ from: Math.max(spanStart, g.from), to: Math.min(spanEnd, g.to) }))
      .filter((g) => g.to > g.from)
      .sort((a, b) => a.from - b.from);

    let cursor = spanStart;
    const pieces: Array<[number, number]> = [];
    for (const g of gaps) {
      if (g.from - cursor > 0.35) pieces.push([cursor, g.from]);
      cursor = Math.max(cursor, g.to);
    }
    if (spanEnd - cursor > 0.35) pieces.push([cursor, spanEnd]);

    for (const [a, b] of pieces) {
      const len = b - a;
      const mid = (a + b) / 2;
      if (edge === "n") {
        segs.push({ x: mid, z: minZ + t / 2, w: len, d: t, yBottom: p.yTop, height: PARAPET_HEIGHT });
      } else if (edge === "s") {
        segs.push({ x: mid, z: maxZ - t / 2, w: len, d: t, yBottom: p.yTop, height: PARAPET_HEIGHT });
      } else if (edge === "w") {
        segs.push({ x: minX + t / 2, z: mid, w: t, d: len, yBottom: p.yTop, height: PARAPET_HEIGHT });
      } else {
        segs.push({ x: maxX - t / 2, z: mid, w: t, d: len, yBottom: p.yTop, height: PARAPET_HEIGHT });
      }
    }
  }
  return segs;
}

export function rampHeightAt(r: RampCollider, x: number, z: number): number {
  let t = 0;
  if (r.dir === "+x") t = (x - r.minX) / (r.maxX - r.minX);
  else if (r.dir === "-x") t = (r.maxX - x) / (r.maxX - r.minX);
  else if (r.dir === "+z") t = (z - r.minZ) / (r.maxZ - r.minZ);
  else t = (r.maxZ - z) / (r.maxZ - r.minZ);
  t = Math.max(0, Math.min(1, t));
  return r.yLow + (r.yHigh - r.yLow) * t;
}

export interface RayHit {
  dist: number;
  point: THREE.Vector3;
  normal: THREE.Vector3;
}

export class MapCollider {
  public readonly halfW: number;
  public readonly halfD: number;
  public readonly floors: FloorCollider[] = [];
  public readonly ramps: RampCollider[] = [];
  public readonly solids: SolidCollider[] = [];
  public readonly parapetSegments: BoxSegment[] = [];

  constructor(map: MapDefinition) {
    this.halfW = map.width / 2;
    this.halfD = map.depth / 2;

    // Base ground floor
    this.floors.push({
      minX: -this.halfW - 2,
      maxX: this.halfW + 2,
      minZ: -this.halfD - 2,
      maxZ: this.halfD + 2,
      y: 0,
      thickness: 2,
    });

    // Plateaus (top walkable floor + retaining body solid + parapets)
    for (const p of map.plateaus) {
      this.floors.push({
        minX: p.x - p.w / 2,
        maxX: p.x + p.w / 2,
        minZ: p.z - p.d / 2,
        maxZ: p.z + p.d / 2,
        y: p.yTop,
        thickness: p.yTop - p.yBottom,
      });
      this.solids.push({
        minX: p.x - p.w / 2,
        maxX: p.x + p.w / 2,
        minZ: p.z - p.d / 2,
        maxZ: p.z + p.d / 2,
        minY: p.yBottom,
        maxY: p.yTop - 0.04,
        blocksShot: true,
      });
      const segs = computeParapetSegments(p);
      for (const s of segs) {
        this.parapetSegments.push(s);
        this.solids.push({
          minX: s.x - s.w / 2,
          maxX: s.x + s.w / 2,
          minZ: s.z - s.d / 2,
          maxZ: s.z + s.d / 2,
          minY: s.yBottom,
          maxY: s.yBottom + s.height,
          blocksShot: true,
        });
      }
    }

    // Ramps (walkable sloped surface + small margin on ends so sampling never dips at the seam)
    for (const r of map.ramps) {
      this.ramps.push({
        minX: r.x - r.w / 2,
        maxX: r.x + r.w / 2,
        minZ: r.z - r.d / 2,
        maxZ: r.z + r.d / 2,
        yLow: r.yLow,
        yHigh: r.yHigh,
        dir: r.dir,
      });

      // Side retaining blocks under the tall half of the ramp so you can't clip sideways underneath it
      if (r.sideCurbs) {
        const curbT = 0.28;
        const avgY = r.yLow + (r.yHigh - r.yLow) * 0.55;
        if (r.dir === "+z" || r.dir === "-z") {
          for (const sx of [-1, 1]) {
            const cx = r.x + sx * (r.w / 2 - curbT / 2);
            this.solids.push({
              minX: cx - curbT / 2,
              maxX: cx + curbT / 2,
              minZ: r.z - r.d / 2 + 0.4,
              maxZ: r.z + r.d / 2 - 0.4,
              minY: r.yLow,
              maxY: avgY + 0.35,
              blocksShot: false,
            });
          }
        } else {
          for (const sz of [-1, 1]) {
            const cz = r.z + sz * (r.d / 2 - curbT / 2);
            this.solids.push({
              minX: r.x - r.w / 2 + 0.4,
              maxX: r.x + r.w / 2 - 0.4,
              minZ: cz - curbT / 2,
              maxZ: cz + curbT / 2,
              minY: r.yLow,
              maxY: avgY + 0.35,
              blocksShot: false,
            });
          }
        }
      }
    }

    // Bridges (elevated floor + side railings + optional support pillars)
    for (const b of map.bridges) {
      const thick = b.thickness ?? 0.5;
      this.floors.push({
        minX: b.x - b.w / 2,
        maxX: b.x + b.w / 2,
        minZ: b.z - b.d / 2,
        maxZ: b.z + b.d / 2,
        y: b.yTop,
        thickness: thick,
        isBridge: true,
      });

      // Deck slab collider (for shots & headroom)
      this.solids.push({
        minX: b.x - b.w / 2,
        maxX: b.x + b.w / 2,
        minZ: b.z - b.d / 2,
        maxZ: b.z + b.d / 2,
        minY: b.yTop - thick,
        maxY: b.yTop - 0.04,
        blocksShot: true,
      });

      // Side safety railings
      const railT = 0.42;
      const railH = 1.05;
      if (b.axis === "z") {
        for (const sx of [-1, 1]) {
          const rx = b.x + sx * (b.w / 2 - railT / 2);
          this.solids.push({
            minX: rx - railT / 2,
            maxX: rx + railT / 2,
            minZ: b.z - b.d / 2,
            maxZ: b.z + b.d / 2,
            minY: b.yTop,
            maxY: b.yTop + railH,
            blocksShot: false,
          });
        }
      } else {
        for (const sz of [-1, 1]) {
          const rz = b.z + sz * (b.d / 2 - railT / 2);
          this.solids.push({
            minX: b.x - b.w / 2,
            maxX: b.x + b.w / 2,
            minZ: rz - railT / 2,
            maxZ: rz + railT / 2,
            minY: b.yTop,
            maxY: b.yTop + railH,
            blocksShot: false,
          });
        }
      }

      // Support pillars (placed inset slightly so central drive-under stays wide open)
      if (b.pillars) {
        const pr = 0.45;
        if (b.axis === "z") {
          for (const sx of [-1, 1]) {
            for (const sz of [-1, 1]) {
              const px = b.x + sx * (b.w / 2 - pr - 0.15);
              const pz = b.z + sz * (b.d / 2 - 4.0);
              this.solids.push({
                minX: px - pr,
                maxX: px + pr,
                minZ: pz - pr,
                maxZ: pz + pr,
                minY: 0,
                maxY: b.yTop - thick,
                blocksShot: true,
              });
            }
          }
        }
      }
    }

    // Buildings
    for (const b of map.buildings) {
      this.solids.push({
        minX: b.x - b.w / 2,
        maxX: b.x + b.w / 2,
        minZ: b.z - b.d / 2,
        maxZ: b.z + b.d / 2,
        minY: b.yBottom,
        maxY: b.yBottom + b.height,
        blocksShot: true,
      });
    }

    // Containers
    for (const c of map.containers) {
      const len = c.length ?? 5.8;
      const wid = 2.5;
      const h = 2.5;
      const w = c.axis === "x" ? len : wid;
      const d = c.axis === "z" ? len : wid;
      this.solids.push({
        minX: c.x - w / 2,
        maxX: c.x + w / 2,
        minZ: c.z - d / 2,
        maxZ: c.z + d / 2,
        minY: c.yBottom,
        maxY: c.yBottom + h,
        blocksShot: true,
      });
    }

    // Crates
    for (const cr of map.crates) {
      const s = (cr.size ?? 1.6) * 0.96;
      this.solids.push({
        minX: cr.x - s / 2,
        maxX: cr.x + s / 2,
        minZ: cr.z - s / 2,
        maxZ: cr.z + s / 2,
        minY: cr.yBottom,
        maxY: cr.yBottom + (cr.size ?? 1.6),
        blocksShot: true,
      });
    }

    // Barriers
    for (const bar of map.barriers) {
      const t = 0.72;
      const h = bar.height ?? 1.05;
      const w = bar.axis === "x" ? bar.length : t;
      const d = bar.axis === "z" ? bar.length : t;
      this.solids.push({
        minX: bar.x - w / 2,
        maxX: bar.x + w / 2,
        minZ: bar.z - d / 2,
        maxZ: bar.z + d / 2,
        minY: bar.yBottom,
        maxY: bar.yBottom + h,
        blocksShot: true,
      });
    }

    // Silos (approximated as tight inscribed square for crisp tank sliding)
    for (const s of map.silos) {
      const r = s.radius * 0.92;
      this.solids.push({
        minX: s.x - r,
        maxX: s.x + r,
        minZ: s.z - r,
        maxZ: s.z + r,
        minY: s.yBottom,
        maxY: s.yBottom + s.height,
        blocksShot: true,
      });
    }

    // Tree trunks (only trunks block slightly; foliage is overhead)
    for (const tr of map.trees) {
      const r = 0.48 * (tr.scale ?? 1);
      this.solids.push({
        minX: tr.x - r,
        maxX: tr.x + r,
        minZ: tr.z - r,
        maxZ: tr.z + r,
        minY: tr.yBottom,
        maxY: tr.yBottom + 4.5,
        blocksShot: false,
      });
    }

    // Lamp poles (tiny cylinder)
    for (const lp of map.lamps) {
      const r = 0.22;
      this.solids.push({
        minX: lp.x - r,
        maxX: lp.x + r,
        minZ: lp.z - r,
        maxZ: lp.z + r,
        minY: lp.yBottom,
        maxY: lp.yBottom + (lp.height ?? 5.4),
        blocksShot: false,
      });
    }
  }

  /** Find highest walkable floor or ramp beneath (or within stepUp above) currentY */
  public sampleGround(x: number, z: number, currentY: number, stepUp = 1.2): number {
    let best = 0;
    const maxAllowed = currentY + stepUp;

    for (const f of this.floors) {
      if (x >= f.minX - 0.12 && x <= f.maxX + 0.12 && z >= f.minZ - 0.12 && z <= f.maxZ + 0.12) {
        if (f.y <= maxAllowed && f.y > best) {
          best = f.y;
        }
      }
    }

    for (const r of this.ramps) {
      if (x >= r.minX - 0.25 && x <= r.maxX + 0.25 && z >= r.minZ - 0.25 && z <= r.maxZ + 0.25) {
        const h = rampHeightAt(r, x, z);
        if (h <= maxAllowed && h > best) {
          best = h;
        }
      }
    }

    return best;
  }

  /** Check whether a horizontal circle is riding a ramp connected to this solid's top lip */
  private isClimbingOntoSolid(x: number, z: number, y: number, radius: number, s: SolidCollider): boolean {
    for (const r of this.ramps) {
      if (Math.abs(s.maxY - r.yHigh) > 0.25) continue;
      if (y < r.yHigh - 1.35) continue;
      const inX = x >= r.minX + 0.15 && x <= r.maxX - 0.15;
      const inZ = z >= r.minZ + 0.15 && z <= r.maxZ - 0.15;
      if (r.dir === "+z" && inX && z >= r.maxZ - radius - 1.2 && z <= r.maxZ + radius) return true;
      if (r.dir === "-z" && inX && z <= r.minZ + radius + 1.2 && z >= r.minZ - radius) return true;
      if (r.dir === "+x" && inZ && x >= r.maxX - radius - 1.2 && x <= r.maxX + radius) return true;
      if (r.dir === "-x" && inZ && x <= r.minX + radius + 1.2 && x >= r.minX - radius) return true;
    }
    return false;
  }

  /** Resolve horizontal circle-vs-AABB collisions with smooth wall sliding & outer clamp */
  public resolveHorizontal(
    pos: { x: number; z: number },
    y: number,
    radius: number,
    tankHeight = 1.65
  ): boolean {
    let hit = false;
    const footY = y + 0.42; // allows smooth climbing over tiny curbs and ramp seams
    const headY = y + tankHeight;

    // Two relaxation passes prevent corner tunneling
    for (let pass = 0; pass < 2; pass++) {
      for (const s of this.solids) {
        if (s.maxY <= footY || s.minY >= headY) continue;
        if (this.isClimbingOntoSolid(pos.x, pos.z, y, radius, s)) continue;

        const closestX = Math.max(s.minX, Math.min(pos.x, s.maxX));
        const closestZ = Math.max(s.minZ, Math.min(pos.z, s.maxZ));
        const dx = pos.x - closestX;
        const dz = pos.z - closestZ;
        const distSq = dx * dx + dz * dz;

        if (distSq < radius * radius) {
          hit = true;
          if (distSq > 1e-6) {
            const dist = Math.sqrt(distSq);
            const push = radius - dist;
            pos.x += (dx / dist) * push;
            pos.z += (dz / dist) * push;
          } else {
            // Center is inside box — push out along shallowest axis
            const left = Math.abs(pos.x - s.minX);
            const right = Math.abs(s.maxX - pos.x);
            const front = Math.abs(pos.z - s.minZ);
            const back = Math.abs(s.maxZ - pos.z);
            const m = Math.min(left, right, front, back);
            if (m === left) pos.x = s.minX - radius;
            else if (m === right) pos.x = s.maxX + radius;
            else if (m === front) pos.z = s.minZ - radius;
            else pos.z = s.maxZ + radius;
          }
        }
      }

      // Clamp to interior of perimeter walls
      const limitX = this.halfW - WALL_THICKNESS - radius;
      const limitZ = this.halfD - WALL_THICKNESS - radius;
      if (pos.x < -limitX) {
        pos.x = -limitX;
        hit = true;
      } else if (pos.x > limitX) {
        pos.x = limitX;
        hit = true;
      }
      if (pos.z < -limitZ) {
        pos.z = -limitZ;
        hit = true;
      } else if (pos.z > limitZ) {
        pos.z = limitZ;
        hit = true;
      }
    }

    return hit;
  }

  /** Compute smoothed tank pitch & roll from 4 hull corner samples */
  public sampleTankTilt(
    x: number,
    z: number,
    y: number,
    yaw: number,
    halfLen = 1.65,
    halfWid = 1.05
  ): { pitch: number; roll: number } {
    const fx = -Math.sin(yaw);
    const fz = -Math.cos(yaw);
    const rx = Math.cos(yaw);
    const rz = -Math.sin(yaw);

    const hF = this.sampleGround(x + fx * halfLen, z + fz * halfLen, y, 0.9);
    const hB = this.sampleGround(x - fx * halfLen, z - fz * halfLen, y, 0.9);
    const hR = this.sampleGround(x + rx * halfWid, z + rz * halfWid, y, 0.9);
    const hL = this.sampleGround(x - rx * halfWid, z - rz * halfWid, y, 0.9);

    // Clamp sudden drop-offs when hovering on a ledge so tilt stays natural
    const diffFB = Math.max(-1.1, Math.min(1.1, hF - hB));
    const diffRL = Math.max(-0.7, Math.min(0.7, hL - hR));

    // Positive X rotation pitches -Z (forward) nose UP
    const pitch = Math.atan2(diffFB, halfLen * 2);
    // Positive Z rotation rolls +X (right) side UP (left side down)
    const roll = Math.atan2(diffRL, halfWid * 2);
    return { pitch, roll };
  }

  /** Exact slab raycast against blocking solids, ground, and outer walls */
  public raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): RayHit | null {
    let bestT = maxDist;
    const bestNormal = new THREE.Vector3(0, 1, 0);
    let found = false;

    const invX = Math.abs(dir.x) > 1e-7 ? 1 / dir.x : 1e12;
    const invY = Math.abs(dir.y) > 1e-7 ? 1 / dir.y : 1e12;
    const invZ = Math.abs(dir.z) > 1e-7 ? 1 / dir.z : 1e12;

    const testBox = (
      minX: number,
      maxX: number,
      minY: number,
      maxY: number,
      minZ: number,
      maxZ: number
    ) => {
      let tx1 = (minX - origin.x) * invX;
      let tx2 = (maxX - origin.x) * invX;
      let nx = -1;
      if (tx1 > tx2) {
        const tmp = tx1;
        tx1 = tx2;
        tx2 = tmp;
        nx = 1;
      }

      let ty1 = (minY - origin.y) * invY;
      let ty2 = (maxY - origin.y) * invY;
      let ny = -1;
      if (ty1 > ty2) {
        const tmp = ty1;
        ty1 = ty2;
        ty2 = tmp;
        ny = 1;
      }

      let tz1 = (minZ - origin.z) * invZ;
      let tz2 = (maxZ - origin.z) * invZ;
      let nz = -1;
      if (tz1 > tz2) {
        const tmp = tz1;
        tz1 = tz2;
        tz2 = tmp;
        nz = 1;
      }

      let tMin = tx1;
      let hitNx = nx;
      let hitNy = 0;
      let hitNz = 0;

      if (ty1 > tMin) {
        tMin = ty1;
        hitNx = 0;
        hitNy = ny;
        hitNz = 0;
      }
      if (tz1 > tMin) {
        tMin = tz1;
        hitNx = 0;
        hitNy = 0;
        hitNz = nz;
      }

      const tMax = Math.min(tx2, ty2, tz2);
      if (tMax >= Math.max(0, tMin) && tMin > 0.05 && tMin < bestT) {
        bestT = tMin;
        bestNormal.set(hitNx, hitNy, hitNz);
        found = true;
      }
    };

    for (const s of this.solids) {
      if (!s.blocksShot) continue;
      testBox(s.minX, s.maxX, s.minY, s.maxY, s.minZ, s.maxZ);
    }

    // Perimeter outer walls
    const wh = 4.2;
    const hw = this.halfW;
    const hd = this.halfD;
    const wt = WALL_THICKNESS;
    testBox(-hw, hw, 0, wh, -hd, -hd + wt);
    testBox(-hw, hw, 0, wh, hd - wt, hd);
    testBox(-hw, -hw + wt, 0, wh, -hd, hd);
    testBox(hw - wt, hw, 0, wh, -hd, hd);

    // Ground plane y = 0
    if (dir.y < -1e-5 && origin.y > 0) {
      const t = -origin.y / dir.y;
      if (t > 0.05 && t < bestT) {
        bestT = t;
        bestNormal.set(0, 1, 0);
        found = true;
      }
    }

    if (!found) return null;
    return {
      dist: bestT,
      point: origin.clone().addScaledVector(dir, bestT),
      normal: bestNormal,
    };
  }
}
