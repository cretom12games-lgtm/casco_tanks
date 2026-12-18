import { useEffect, useRef, useState } from "react";
import {
  Bot,
  Gauge,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ChevronUp,
  Compass,
  Crosshair,
  Flag,
  Gamepad2,
  Gem,
  Images,
  Moon,
  MousePointer2,
  RotateCcw,
  Shield,
  SlidersHorizontal,
  Sparkles,
  Sun,
  Sunset,
  Swords,
  Volume2,
  VolumeX,
  Zap,
} from "lucide-react";
import { TankiEngine } from "@/game/TankiEngine";
import { SpeedPanel } from "@/components/SpeedPanel";
import { TankConceptGallery } from "@/components/TankConceptGallery";
import type { ConceptDecision } from "@/data/tankConcepts";
import {
  HULLS,
  MAP_META,
  PAINTS,
  SKY_META,
  TURRETS,
  type HullId,
  type HudSnapshot,
  type SkyPreset,
  type TurretType,
} from "@/game/types";

/** Cor de destaque de cada torre no dock inferior */
const TURRET_ACTIVE_CLASS: Record<TurretType, string> = {
  smoky: "bg-amber-400 text-[#120e02]",
  railgun: "bg-sky-400 text-[#03131f]",
  twins: "bg-lime-400 text-[#0d1402]",
  plasma: "bg-cyan-300 text-[#032025]",
  thunder: "bg-orange-400 text-[#1c0b02]",
};

const HULL_BADGE_CLASS: Record<HullId, string> = {
  light: "bg-emerald-400/15 text-emerald-200 border-emerald-400/35",
  medium: "bg-sky-400/15 text-sky-200 border-sky-400/35",
  heavy: "bg-amber-400/15 text-amber-200 border-amber-400/35",
};

const INITIAL_HUD: HudSnapshot = {
  mapId: "sandbox",
  sky: "day",
  cameraMode: "drive",
  turret: "plasma",
  paint: "olive",
  hull: "medium",
  team: [],
  botsEnabled: true,
  muted: false,
  hp: 160,
  maxHp: 160,
  reload: 1,
  charge: 0,
  respawnTimer: 0,
  scoreBlue: 0,
  scoreRed: 0,
  crystals: 0,
  kills: 0,
  carryingFlag: false,
  buffs: { armor: 0, damage: 0, nitro: 0 },
  goldIncoming: false,
  speedKmh: 0,
  speedScale: 1,
  accelScale: 1,
  maxSpeedKmh: 25,
  accelSeconds: 1.2,
  aimLocked: false,
  sensitivity: 1,
  smoothing: true,
  toast: null,
};

const SKY_ICONS: Record<SkyPreset, typeof Sun> = {
  day: Sun,
  sunset: Sunset,
  night: Moon,
};

function TeamRoster({
  team,
  members,
}: {
  team: "blue" | "red";
  members: HudSnapshot["team"];
}) {
  const list = members.filter((m) => m.team === team);
  if (list.length === 0) return null;
  const accent = team === "blue" ? "text-blue-300" : "text-rose-300";
  return (
    <div className="rounded-lg border border-white/12 bg-[#0c141f]/78 px-2.5 py-2 shadow-lg backdrop-blur-md">
      <div className={`mb-1 font-display text-[10px] font-bold tracking-wider uppercase ${accent}`}>
        {team === "blue" ? "Equipe azul" : "Equipe vermelha"} · {list.length}/3
      </div>
      <div className="space-y-1">
        {list.map((m) => {
          const pct = Math.max(0, Math.min(100, (m.hp / Math.max(1, m.maxHp)) * 100));
          const hull = HULLS.find((h) => h.id === m.hull);
          return (
            <div key={m.id} className={m.alive ? "" : "opacity-45"}>
              <div className="flex items-center justify-between gap-2 text-[11px]">
                <span className="truncate font-medium text-white">
                  {m.name}
                  {m.isPlayer ? " · você" : ""}
                </span>
                <span
                  className={`shrink-0 rounded border px-1 py-px font-mono text-[9px] leading-none tabular-nums ${
                    HULL_BADGE_CLASS[m.hull]
                  }`}
                  title={`${hull?.tankName} · ${hull?.kmh} km/h`}
                >
                  {hull?.tankName}
                </span>
              </div>
              <div className="mt-0.5 h-1 overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full ${team === "blue" ? "bg-blue-400" : "bg-rose-400"}`}
                  style={{ width: `${m.alive ? pct : 0}%` }}
                />
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export default function App() {
  const mountRef = useRef<HTMLDivElement | null>(null);
  const minimapRef = useRef<HTMLCanvasElement | null>(null);
  const engineRef = useRef<TankiEngine | null>(null);
  const [hud, setHud] = useState<HudSnapshot>(INITIAL_HUD);
  const [optionsOpen, setOptionsOpen] = useState(false);
  const [speedOpen, setSpeedOpen] = useState(false);
  const [conceptsOpen, setConceptsOpen] = useState(true);
  const [conceptDecisions, setConceptDecisions] = useState<Record<string, ConceptDecision>>({});
  const [conceptNotes, setConceptNotes] = useState<Record<string, string>>({});

  const approvedConceptsCount = Object.values(conceptDecisions).filter(
    (d) => d === "approved"
  ).length;

  useEffect(() => {
    const el = mountRef.current;
    if (!el) return;
    const engine = new TankiEngine(el, (snap) => setHud(snap));
    engineRef.current = engine;
    if (minimapRef.current) {
      engine.setMinimapCanvas(minimapRef.current);
    }
    return () => {
      engine.dispose();
      engineRef.current = null;
    };
  }, []);

  useEffect(() => {
    engineRef.current?.setMinimapCanvas(minimapRef.current);
  }, []);

  const hpPct = Math.max(0, Math.min(100, (hud.hp / Math.max(1, hud.maxHp)) * 100));
  const hpColor =
    hpPct > 55 ? "bg-[#65e83a]" : hpPct > 28 ? "bg-amber-400" : "bg-rose-500";
  const reloadPct = hud.charge > 0 ? hud.charge * 100 : hud.reload * 100;
  const reloadColor =
    hud.charge > 0
      ? "bg-sky-300 shadow-[0_0_10px_#38bdf8]"
      : hud.reload >= 0.99
        ? hud.turret === "railgun"
          ? "bg-sky-400"
          : "bg-amber-300"
        : "bg-white/45";

  const toastToneClass =
    hud.toast?.tone === "gold"
      ? "border-amber-300/60 bg-amber-950/85 text-amber-200"
      : hud.toast?.tone === "blue"
        ? "border-blue-400/60 bg-blue-950/85 text-blue-100"
        : hud.toast?.tone === "red"
          ? "border-rose-400/60 bg-rose-950/85 text-rose-100"
          : hud.toast?.tone === "green"
            ? "border-lime-400/55 bg-emerald-950/85 text-lime-200"
            : "border-white/20 bg-[#0d1520]/82 text-slate-100";

  const bindTouch = (patchOn: Parameters<TankiEngine["setTouchInput"]>[0], patchOff: Parameters<TankiEngine["setTouchInput"]>[0]) => ({
    onPointerDown: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchInput(patchOn);
    },
    onPointerUp: (e: React.PointerEvent) => {
      e.preventDefault();
      engineRef.current?.setTouchInput(patchOff);
    },
    onPointerLeave: () => engineRef.current?.setTouchInput(patchOff),
    onPointerCancel: () => engineRef.current?.setTouchInput(patchOff),
  });

  return (
    <div className="relative h-screen w-screen overflow-hidden bg-[#1b2d42]">
      {/* Full-bleed live 3D Three.js viewport */}
      <div
        ref={mountRef}
        onPointerDown={() => {
          if (optionsOpen) setOptionsOpen(false);
          if (speedOpen) setSpeedOpen(false);
        }}
        className={`h-full w-full ${
          hud.aimLocked && hud.cameraMode === "drive"
            ? "cursor-none"
            : hud.cameraMode === "drive"
              ? "cursor-crosshair"
              : "cursor-grab active:cursor-grabbing"
        }`}
      />

      {/* TOP BAR (floating compact corners) */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-10 flex flex-wrap items-start justify-between gap-2 p-3 sm:p-4">
        {/* Top-left: Brand + Map selector + Sky time */}
        <div className="pointer-events-auto flex flex-wrap items-center gap-1.5">
          <div className="flex items-center gap-2 rounded-lg border border-white/15 bg-[#0c141f]/78 px-2.5 py-1.5 text-white shadow-lg backdrop-blur-md">
            <span className="flex h-5 w-5 items-center justify-center rounded bg-[#65e83a] text-[#0b1409]">
              <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                <rect x="2" y="9" width="12" height="4" rx="1.2" />
                <rect x="4" y="6" width="7" height="3" rx="0.8" />
                <rect x="10" y="6.8" width="5" height="1.5" rx="0.4" />
              </svg>
            </span>
            <span className="font-display text-xs font-bold tracking-wider uppercase sm:text-[13px]">
              Tanki 3D
            </span>
          </div>

          <div
            role="group"
            aria-label="Selecionar mapa"
            className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0c141f]/78 p-1 shadow-lg backdrop-blur-md"
          >
            {MAP_META.map((m) => {
              const active = hud.mapId === m.id;
              return (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => engineRef.current?.setMap(m.id)}
                  className={`font-display rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase transition-colors sm:text-xs ${
                    active
                      ? "bg-[#65e83a] text-[#0a1408] shadow-sm"
                      : "text-slate-200 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  {m.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="Iluminação do céu"
            className="hidden items-center gap-0.5 rounded-lg border border-white/15 bg-[#0c141f]/78 p-1 shadow-lg backdrop-blur-md sm:flex"
          >
            {SKY_META.map((s) => {
              const Icon = SKY_ICONS[s.id];
              const active = hud.sky === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  title={s.label}
                  aria-label={s.label}
                  onClick={() => engineRef.current?.setSky(s.id)}
                  className={`rounded-md p-1.5 transition-colors ${
                    active
                      ? "bg-white/20 text-amber-200"
                      : "text-slate-300 hover:bg-white/10 hover:text-white"
                  }`}
                >
                  <Icon className="h-3.5 w-3.5" strokeWidth={2} />
                </button>
              );
            })}
          </div>
        </div>

        {/* Top-center: Compact CTF scoreboard & crystals (desktop) */}
        <div className="pointer-events-none hidden items-center gap-3 rounded-lg border border-white/15 bg-[#0c141f]/74 px-3.5 py-1.5 text-white shadow-lg backdrop-blur-md lg:flex">
          <div className="flex items-center gap-2 font-display text-sm font-bold tabular-nums">
            <span className="inline-flex items-center gap-1 text-blue-400">
              <Flag className="h-3.5 w-3.5 fill-blue-500/40" />
              {hud.scoreBlue}
            </span>
            <span className="text-white/30">:</span>
            <span className="inline-flex items-center gap-1 text-rose-400">
              {hud.scoreRed}
              <Flag className="h-3.5 w-3.5 fill-rose-500/40" />
            </span>
          </div>
          <span className="h-3.5 w-px bg-white/15" />
          <div className="flex items-center gap-2.5 text-xs font-semibold tabular-nums">
            <span className="inline-flex items-center gap-1 text-sky-300" title="Cristais">
              <Gem className="h-3.5 w-3.5" />
              {hud.crystals}
            </span>
            <span className="inline-flex items-center gap-1 text-slate-200" title="Abates">
              <Crosshair className="h-3.5 w-3.5 text-amber-300" />
              {hud.kills}
            </span>
          </div>
        </div>

        {/* Top-right: Drive / Explore toggle + Options + Audio */}
        <div className="pointer-events-auto relative flex items-center gap-1.5">
          <div
            role="group"
            aria-label="Modo de câmera"
            className="flex items-center gap-0.5 rounded-lg border border-white/15 bg-[#0c141f]/78 p-1 shadow-lg backdrop-blur-md"
          >
            <button
              type="button"
              title="Dirigir tanque (V)"
              onClick={() => engineRef.current?.setCameraMode("drive")}
              className={`font-display inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase transition-colors sm:text-xs ${
                hud.cameraMode === "drive"
                  ? "bg-white text-[#0b131e] shadow-sm"
                  : "text-slate-200 hover:bg-white/10"
              }`}
            >
              <Gamepad2 className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Dirigir</span>
            </button>
            <button
              type="button"
              title="Explorar mapa em câmera livre (V)"
              onClick={() => engineRef.current?.setCameraMode("explore")}
              className={`font-display inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-[11px] font-semibold tracking-wide uppercase transition-colors sm:text-xs ${
                hud.cameraMode === "explore"
                  ? "bg-white text-[#0b131e] shadow-sm"
                  : "text-slate-200 hover:bg-white/10"
              }`}
            >
              <Compass className="h-3.5 w-3.5" />
              <span className="hidden sm:inline">Explorar</span>
            </button>
          </div>

          <button
            type="button"
            title="Ver conceitos de novos tanques para aprovação"
            aria-label="Conceitos de tanques"
            onClick={() => {
              setOptionsOpen(false);
              setSpeedOpen(false);
              setConceptsOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/40 bg-[#0c141f]/82 px-2.5 py-2 text-[12px] font-semibold text-amber-200 shadow-lg backdrop-blur-md transition-colors hover:border-amber-300/70 hover:bg-[#142030]"
          >
            <Images className="h-4 w-4" strokeWidth={2} />
            <span className="font-display hidden tracking-wide uppercase md:inline">Conceitos</span>
            {approvedConceptsCount > 0 && (
              <span className="font-mono rounded bg-[#65e83a] px-1.5 py-0.5 text-[10px] leading-none font-bold text-[#081206] tabular-nums">
                {approvedConceptsCount}
              </span>
            )}
          </button>

          <button
            type="button"
            title="Travar mira: torre e câmera juntas (T)"
            aria-label="Mira travada"
            aria-pressed={hud.aimLocked}
            disabled={hud.cameraMode !== "drive"}
            onClick={() => engineRef.current?.toggleAimLock()}
            className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-2 text-[12px] font-semibold shadow-lg backdrop-blur-md transition-colors disabled:cursor-not-allowed disabled:opacity-45 ${
              hud.aimLocked
                ? "border-[#65e83a]/70 bg-[#65e83a]/20 text-[#bff59a]"
                : "border-white/15 bg-[#0c141f]/78 text-slate-200 hover:bg-[#132030] hover:text-white"
            }`}
          >
            <Crosshair className="h-4 w-4" strokeWidth={2} />
            <span className="font-display hidden tracking-wide uppercase sm:inline">Mira</span>
          </button>

          <button
            type="button"
            title="Velocidade do tanque"
            aria-label="Velocidade do tanque"
            aria-pressed={speedOpen}
            onClick={() => {
              setOptionsOpen(false);
              setSpeedOpen((v) => !v);
            }}
            className={`rounded-lg border p-2 shadow-lg backdrop-blur-md transition-colors ${
              speedOpen
                ? "border-[#65e83a]/70 bg-[#0c141f]/92 text-[#65e83a]"
                : "border-white/15 bg-[#0c141f]/78 text-slate-200 hover:bg-[#132030] hover:text-white"
            }`}
          >
            <Gauge className="h-4 w-4" />
          </button>

          <button
            type="button"
            title="Opções do mapa e tanque"
            aria-label="Opções"
            onClick={() => {
              setSpeedOpen(false);
              setOptionsOpen((v) => !v);
            }}
            className={`rounded-lg border p-2 shadow-lg backdrop-blur-md transition-colors ${
              optionsOpen
                ? "border-[#65e83a]/60 bg-[#0c141f]/92 text-[#65e83a]"
                : "border-white/15 bg-[#0c141f]/78 text-slate-200 hover:bg-[#132030] hover:text-white"
            }`}
          >
            <SlidersHorizontal className="h-4 w-4" />
          </button>

          <button
            type="button"
            title={hud.muted ? "Ativar som (M)" : "Silenciar som (M)"}
            aria-label="Som"
            onClick={() => engineRef.current?.toggleMute()}
            className="rounded-lg border border-white/15 bg-[#0c141f]/78 p-2 text-slate-200 shadow-lg backdrop-blur-md transition-colors hover:bg-[#132030] hover:text-white"
          >
            {hud.muted ? <VolumeX className="h-4 w-4 text-rose-300" /> : <Volume2 className="h-4 w-4" />}
          </button>

          {/* Speed panel popover */}
          {speedOpen && (
            <div className="absolute top-12 right-0 z-30">
              <SpeedPanel
                speedScale={hud.speedScale}
                accelScale={hud.accelScale}
                maxSpeedKmh={hud.maxSpeedKmh}
                accelSeconds={hud.accelSeconds}
                currentSpeedKmh={hud.speedKmh}
                onSpeedScale={(v) => engineRef.current?.setPlayerSpeedScale(v)}
                onAccelScale={(v) => engineRef.current?.setPlayerAccelScale(v)}
              />
            </div>
          )}

          {/* Compact Options Popover */}
          {optionsOpen && (
            <div className="absolute top-12 right-0 w-60 space-y-3.5 rounded-xl border border-white/15 bg-[#0c141f]/92 p-3.5 text-white shadow-2xl backdrop-blur-xl">
              {/* Mobile sky selector */}
              <div className="space-y-1.5 sm:hidden">
                <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Horário do céu
                </div>
                <div className="grid grid-cols-3 gap-1">
                  {SKY_META.map((s) => {
                    const Icon = SKY_ICONS[s.id];
                    const active = hud.sky === s.id;
                    return (
                      <button
                        key={s.id}
                        type="button"
                        onClick={() => engineRef.current?.setSky(s.id)}
                        className={`flex items-center justify-center gap-1 rounded-md py-1.5 text-[11px] font-medium ${
                          active ? "bg-white/20 text-amber-200" : "bg-white/5 text-slate-300"
                        }`}
                      >
                        <Icon className="h-3 w-3" />
                        {s.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Tank paint */}
              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Pintura do tanque
                </div>
                <div className="flex items-center gap-2">
                  {PAINTS.map((p) => {
                    const active = hud.paint === p.id;
                    return (
                      <button
                        key={p.id}
                        type="button"
                        title={p.label}
                        aria-label={`Pintura ${p.label}`}
                        onClick={() => engineRef.current?.setPaint(p.id)}
                        className={`h-7 w-7 rounded-md border-2 transition-transform ${
                          active ? "scale-110 border-[#65e83a]" : "border-white/20 hover:scale-105"
                        }`}
                        style={{ backgroundColor: p.swatch }}
                      />
                    );
                  })}
                </div>
              </div>

              <div className="space-y-1.5">
                <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  Modelo de tanque
                </div>
                <div className="space-y-1">
                  {HULLS.map((h) => {
                    const active = hud.hull === h.id;
                    const turretMeta = TURRETS.find((t) => t.id === h.defaultTurret);
                    return (
                      <button
                        key={h.id}
                        type="button"
                        title={`${h.blurb} · torre ${turretMeta?.label}`}
                        onClick={() => engineRef.current?.setPlayerHull(h.id)}
                        className={`flex w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left transition-colors ${
                          active ? "bg-[#65e83a] text-[#0a1408]" : "bg-white/5 text-slate-200 hover:bg-white/10"
                        }`}
                      >
                        <span>
                          <span className="block text-[11.5px] leading-tight font-semibold">
                            {h.tankName}
                          </span>
                          <span
                            className={`block text-[10px] leading-tight ${
                              active ? "text-[#0a1408]/70" : "text-slate-400"
                            }`}
                          >
                            {h.label} · {turretMeta?.label}
                          </span>
                        </span>
                        <span
                          className={`font-mono shrink-0 text-[10px] tabular-nums ${
                            active ? "text-[#0a1408]/70" : "text-slate-400"
                          }`}
                        >
                          {h.kmh} km/h
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              {/* Mouse & aim */}
              <div className="space-y-2 border-t border-white/10 pt-3">
                <div className="flex items-center justify-between text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
                  <span>Sensibilidade do mouse</span>
                  <span className="font-mono text-[11px] text-slate-200 tabular-nums">
                    {hud.sensitivity.toFixed(2)}x
                  </span>
                </div>
                <input
                  type="range"
                  min={0.35}
                  max={2.6}
                  step={0.05}
                  value={hud.sensitivity}
                  onChange={(e) => engineRef.current?.setSensitivity(Number(e.target.value))}
                  className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#65e83a]"
                />
                <label className="flex cursor-pointer items-center justify-between gap-2 text-[12px] text-slate-200">
                  <span className="inline-flex items-center gap-2">
                    <MousePointer2 className="h-3.5 w-3.5 text-slate-300" />
                    Suavizar mira
                  </span>
                  <input
                    type="checkbox"
                    checked={hud.smoothing}
                    onChange={(e) => engineRef.current?.setSmoothing(e.target.checked)}
                    className="h-4 w-4 rounded border-white/20 accent-[#65e83a]"
                  />
                </label>
                <p className="text-[10.5px] leading-snug text-slate-400">
                  Aperte{" "}
                  <span className="font-semibold text-slate-200">T</span> para travar o mouse e
                  girar torre + câmera juntas.{" "}
                  <span className="font-semibold text-slate-200">ESC</span> solta.
                </p>
              </div>

              {/* Bots toggle */}
              <button
                type="button"
                onClick={() => engineRef.current?.setBotsEnabled(!hud.botsEnabled)}
                className="flex w-full items-center justify-between rounded-lg border border-white/10 bg-white/5 px-3 py-2 text-xs font-medium text-slate-100 transition-colors hover:bg-white/10"
              >
                <span className="inline-flex items-center gap-2">
                  <Bot className="h-3.5 w-3.5 text-rose-400" />
                  Bots na arena
                </span>
                <span
                  className={`font-display rounded px-1.5 py-0.5 text-[10px] font-bold uppercase ${
                    hud.botsEnabled ? "bg-[#65e83a]/20 text-[#65e83a]" : "bg-white/10 text-slate-400"
                  }`}
                >
                  {hud.botsEnabled ? "On" : "Off"}
                </span>
              </button>

              {/* Trigger Gold Box drop */}
              <button
                type="button"
                disabled={hud.goldIncoming}
                onClick={() => {
                  engineRef.current?.triggerGoldBoxDrop();
                  setOptionsOpen(false);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-amber-400/40 bg-amber-500/20 px-3 py-2 text-xs font-semibold text-amber-200 transition-colors hover:bg-amber-500/30 disabled:opacity-45"
              >
                <Sparkles className="h-3.5 w-3.5" />
                {hud.goldIncoming ? "Caixa Dourada descendo..." : "Soltar Caixa Dourada"}
              </button>

              {/* Reset tank */}
              <button
                type="button"
                onClick={() => {
                  engineRef.current?.resetPlayer();
                  setOptionsOpen(false);
                }}
                className="flex w-full items-center justify-center gap-1.5 rounded-lg border border-white/10 bg-white/5 px-3 py-1.5 text-xs font-medium text-slate-200 transition-colors hover:bg-white/10"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Voltar à base azul
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Center crosshair when mouse is locked */}
      {hud.aimLocked && hud.cameraMode === "drive" && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2">
          <div className="relative h-7 w-7">
            <span className="absolute top-1/2 left-1/2 h-[2px] w-7 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#bff59a] shadow-[0_0_6px_rgba(101,232,58,0.9)]" />
            <span className="absolute top-1/2 left-1/2 h-7 w-[2px] -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#bff59a] shadow-[0_0_6px_rgba(101,232,58,0.9)]" />
            <span className="absolute top-1/2 left-1/2 h-1.5 w-1.5 -translate-x-1/2 -translate-y-1/2 rounded-full bg-[#0c141f] ring-1 ring-[#bff59a]" />
          </div>
        </div>
      )}

      <div className="pointer-events-none absolute top-20 left-3 z-10 hidden w-44 space-y-1.5 lg:block">
        <TeamRoster team="blue" members={hud.team} />
        <TeamRoster team="red" members={hud.team} />
      </div>

      {/* Transient Event Toast (top-center below scoreboard) */}
      {hud.toast && (
        <div
          key={hud.toast.id}
          className={`animate-hud-toast font-display pointer-events-none absolute top-16 left-1/2 z-20 -translate-x-1/2 rounded-lg border px-4 py-1.5 text-xs font-bold tracking-wider whitespace-nowrap uppercase shadow-xl backdrop-blur-md sm:text-sm ${toastToneClass}`}
        >
          {hud.toast.text}
        </div>
      )}

      {/* Respawn badge */}
      {hud.respawnTimer > 0 && hud.cameraMode === "drive" && (
        <div className="pointer-events-none absolute top-1/2 left-1/2 z-20 -translate-x-1/2 -translate-y-1/2 rounded-xl border border-rose-400/40 bg-[#0c141f]/82 px-5 py-3 text-center text-white backdrop-blur-md">
          <div className="font-display text-xs tracking-widest text-rose-300 uppercase">
            Reaparecendo em
          </div>
          <div className="font-display text-3xl font-bold tabular-nums">{hud.respawnTimer}s</div>
        </div>
      )}

      {/* BOTTOM-LEFT: Live Radar Minimap */}
      <div className="pointer-events-none absolute bottom-3 left-3 z-10 hidden overflow-hidden rounded-xl border border-white/20 bg-[#0c141f]/80 shadow-xl backdrop-blur-md sm:block sm:bottom-4 sm:left-4">
        <canvas ref={minimapRef} className="h-[148px] w-[148px]" />
        <span className="font-display absolute top-1 left-2 text-[9px] font-bold tracking-widest text-white/55">
          N
        </span>
        <span className="font-display absolute right-2 bottom-1 text-[9px] font-semibold tracking-wider text-white/60 uppercase">
          {MAP_META.find((m) => m.id === hud.mapId)?.label}
        </span>
      </div>

      {/* BOTTOM-CENTER: Compact Tank Status & Turret Dock (Drive mode) */}
      {hud.cameraMode === "drive" && (
        <div className="pointer-events-none absolute bottom-3 left-1/2 z-10 flex -translate-x-1/2 flex-col items-center gap-1.5 sm:bottom-4">
          {/* Active buffs & carrying flag pills */}
          {(hud.carryingFlag || hud.buffs.armor > 0 || hud.buffs.damage > 0 || hud.buffs.nitro > 0) && (
            <div className="flex flex-wrap items-center justify-center gap-1.5">
              {hud.carryingFlag && (
                <span className="font-display inline-flex items-center gap-1 rounded-md border border-rose-400/70 bg-rose-600/85 px-2.5 py-0.5 text-[10.5px] font-bold tracking-wide text-white uppercase shadow">
                  <Flag className="h-3 w-3 fill-white" />
                  Bandeira
                </span>
              )}
              {hud.buffs.armor > 0 && (
                <span className="font-display inline-flex items-center gap-1 rounded-md border border-sky-400/60 bg-sky-950/85 px-2 py-0.5 text-[11px] font-bold text-sky-200 tabular-nums">
                  <Shield className="h-3 w-3 text-sky-400" />
                  {hud.buffs.armor}s
                </span>
              )}
              {hud.buffs.damage > 0 && (
                <span className="font-display inline-flex items-center gap-1 rounded-md border border-rose-400/60 bg-rose-950/85 px-2 py-0.5 text-[11px] font-bold text-rose-200 tabular-nums">
                  <Swords className="h-3 w-3 text-rose-400" />
                  {hud.buffs.damage}s
                </span>
              )}
              {hud.buffs.nitro > 0 && (
                <span className="font-display inline-flex items-center gap-1 rounded-md border border-amber-400/60 bg-amber-950/85 px-2 py-0.5 text-[11px] font-bold text-amber-200 tabular-nums">
                  <Zap className="h-3 w-3 text-amber-400" />
                  {hud.buffs.nitro}s
                </span>
              )}
            </div>
          )}

          {/* Main dock strip */}
          <div className="pointer-events-auto flex items-center gap-2.5 rounded-xl border border-white/15 bg-[#0c141f]/82 px-2.5 py-2 text-white shadow-xl backdrop-blur-md sm:gap-3.5 sm:px-3.5">
            {/* Turret selector (5 torres) */}
            <div className="flex items-center gap-0.5 rounded-lg bg-black/30 p-0.5">
              {TURRETS.map((t) => {
                const active = hud.turret === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    title={`${t.label} — ${t.blurb} (tecla ${t.key})`}
                    onClick={() => engineRef.current?.setTurret(t.id)}
                    className={`font-display rounded-md px-1.5 py-1 text-[11px] font-bold tracking-wide uppercase transition-colors sm:px-2 ${
                      active ? TURRET_ACTIVE_CLASS[t.id] : "text-slate-300 hover:bg-white/10"
                    }`}
                  >
                    <span className="mr-1 opacity-65">{t.key}</span>
                    <span className="hidden sm:inline">{t.label}</span>
                    <span className="sm:hidden">{t.label.slice(0, 3)}</span>
                  </button>
                );
              })}
            </div>

            {/* HP & Reload bars */}
            <div className="w-32 space-y-1 sm:w-44">
              <div className="flex items-center justify-between text-[10px] font-semibold text-slate-300">
                <span className="font-display tracking-wider uppercase">Blindagem</span>
                <span className="font-display tabular-nums text-white">
                  {hud.hp}/{hud.maxHp}
                </span>
              </div>
              <div className="h-2 w-full overflow-hidden rounded-full bg-white/12">
                <div
                  className={`h-full rounded-full transition-[width] duration-100 ${hpColor}`}
                  style={{ width: `${hpPct}%` }}
                />
              </div>
              <div className="h-1 w-full overflow-hidden rounded-full bg-white/10">
                <div
                  className={`h-full rounded-full transition-[width] duration-75 ${reloadColor}`}
                  style={{ width: `${reloadPct}%` }}
                />
              </div>
            </div>

            {/* Speedometer */}
            <div className="hidden w-12 text-right sm:block">
              <div className="font-display text-base leading-none font-bold tabular-nums text-white">
                {hud.speedKmh}
              </div>
              <div className="text-[9px] font-medium tracking-wider text-slate-400 uppercase">
                km/h
              </div>
            </div>
          </div>
        </div>
      )}

      {/* BOTTOM-RIGHT: Subtle keycap hints (desktop) */}
      <div className="pointer-events-none absolute right-4 bottom-4 z-10 hidden items-center gap-2.5 rounded-lg border border-white/12 bg-[#0c141f]/70 px-3 py-1.5 text-[11px] text-slate-300 backdrop-blur-md xl:flex">
        {hud.cameraMode === "drive" ? (
          <>
            <span><kbd className="font-display font-bold text-white">WASD</kbd> Mover</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">Mouse / QE</kbd> Torre</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">1–5</kbd> Torres</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">Espaço / Clique</kbd> Atirar</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">T</kbd> Mira travada</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">Arrastar</kbd> Câmera</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">V</kbd> Livre</span>
          </>
        ) : (
          <>
            <span><kbd className="font-display font-bold text-white">Arrastar</kbd> Orbitar</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">Dir.</kbd> Mover</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">Scroll</kbd> Zoom</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">WASD</kbd> Navegar</span>
            <span className="text-white/25">·</span>
            <span><kbd className="font-display font-bold text-white">V</kbd> Tanque</span>
          </>
        )}
      </div>

      {/* MOBILE TOUCH CONTROLS (only on narrow screens in Drive mode) */}
      {hud.cameraMode === "drive" && (
        <>
          <div className="absolute bottom-20 left-3 z-10 grid grid-cols-3 gap-1 sm:hidden">
            <span />
            <button
              type="button"
              aria-label="Frente"
              {...bindTouch({ throttle: 1 }, { throttle: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#0c141f]/75 text-white active:bg-[#65e83a] active:text-black"
            >
              <ChevronUp className="h-5 w-5" />
            </button>
            <span />
            <button
              type="button"
              aria-label="Esquerda"
              {...bindTouch({ steer: -1 }, { steer: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#0c141f]/75 text-white active:bg-[#65e83a] active:text-black"
            >
              <ChevronLeft className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Ré"
              {...bindTouch({ throttle: -1 }, { throttle: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#0c141f]/75 text-white active:bg-[#65e83a] active:text-black"
            >
              <ChevronDown className="h-5 w-5" />
            </button>
            <button
              type="button"
              aria-label="Direita"
              {...bindTouch({ steer: 1 }, { steer: 0 })}
              className="flex h-11 w-11 items-center justify-center rounded-lg border border-white/20 bg-[#0c141f]/75 text-white active:bg-[#65e83a] active:text-black"
            >
              <ChevronRight className="h-5 w-5" />
            </button>
          </div>

          <button
            type="button"
            aria-label="Atirar"
            onPointerDown={(e) => {
              e.preventDefault();
              engineRef.current?.triggerFire();
            }}
            className="font-display absolute right-4 bottom-24 z-10 flex h-16 w-16 items-center justify-center rounded-full border-2 border-amber-300/70 bg-amber-500/80 text-xs font-bold tracking-wide text-[#1a1000] uppercase shadow-xl active:scale-95 sm:hidden"
          >
            Fogo
          </button>
        </>
      )}

      {/* Concept approval gallery overlay (preview only — 3D tank models unchanged) */}
      {conceptsOpen && (
        <TankConceptGallery
          decisions={conceptDecisions}
          notes={conceptNotes}
          onDecide={(id, decision) =>
            setConceptDecisions((prev) => {
              if (prev[id] === decision) {
                const next = { ...prev };
                delete next[id];
                return next;
              }
              return { ...prev, [id]: decision };
            })
          }
          onChangeNote={(id, note) =>
            setConceptNotes((prev) => ({ ...prev, [id]: note }))
          }
          onClearAll={() => {
            setConceptDecisions({});
            setConceptNotes({});
          }}
          onClose={() => setConceptsOpen(false)}
        />
      )}
    </div>
  );
}
