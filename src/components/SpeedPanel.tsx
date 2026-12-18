import type { ReactNode } from "react";
import { Gauge, RotateCcw, Zap } from "lucide-react";

interface SpeedPanelProps {
  speedScale: number;
  accelScale: number;
  maxSpeedKmh: number;
  accelSeconds: number;
  currentSpeedKmh: number;
  onSpeedScale: (value: number) => void;
  onAccelScale: (value: number) => void;
}

const PRESETS: Array<{ label: string; speed: number; accel: number }> = [
  { label: "Lento", speed: 0.6, accel: 0.7 },
  { label: "Normal", speed: 1, accel: 1 },
  { label: "Rápido", speed: 1.5, accel: 1.4 },
  { label: "Turbo", speed: 2.2, accel: 2 },
];

const SLIDER_MIN = 0.3;
const SLIDER_MAX = 3;
const SLIDER_STEP = 0.05;

/** Velocidade máxima de referência da carroceria mediana com multiplicador 1x (km/h). */
const BASE_MAX_KMH = 25;

export function SpeedPanel({
  speedScale,
  accelScale,
  maxSpeedKmh,
  accelSeconds,
  currentSpeedKmh,
  onSpeedScale,
  onAccelScale,
}: SpeedPanelProps) {
  const fillPct = Math.max(0, Math.min(100, (currentSpeedKmh / Math.max(1, maxSpeedKmh)) * 100));
  const isDefault = Math.abs(speedScale - 1) < 0.001 && Math.abs(accelScale - 1) < 0.001;

  const activePreset = PRESETS.find(
    (p) => Math.abs(p.speed - speedScale) < 0.001 && Math.abs(p.accel - accelScale) < 0.001
  );

  return (
    <div className="w-72 space-y-3.5 rounded-xl border border-white/15 bg-[#0c141f]/92 p-3.5 text-white shadow-2xl backdrop-blur-xl">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-2">
          <Gauge className="h-4 w-4 text-[#65e83a]" strokeWidth={2} />
          <span className="font-display text-xs font-bold tracking-wider uppercase">
            Velocidade do tanque
          </span>
        </div>
        <button
          type="button"
          onClick={() => {
            onSpeedScale(1);
            onAccelScale(1);
          }}
          disabled={isDefault}
          className="inline-flex items-center gap-1 rounded-md px-1.5 py-0.5 text-[10.5px] font-medium text-slate-300 transition-colors hover:bg-white/10 disabled:opacity-40"
        >
          <RotateCcw className="h-3 w-3" strokeWidth={2} />
          Padrão
        </button>
      </div>

      {/* Live readout */}
      <div className="space-y-1.5 rounded-lg border border-white/10 bg-black/25 p-2.5">
        <div className="flex items-end justify-between">
          <div>
            <div className="text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
              Atual
            </div>
            <div className="font-display text-xl leading-none font-bold tabular-nums">
              {currentSpeedKmh}
              <span className="ml-1 text-[10px] font-medium text-slate-400">km/h</span>
            </div>
          </div>
          <div className="text-right">
            <div className="text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
              Máxima da carroceria
            </div>
            <div className="font-display text-sm leading-none font-bold text-[#bff59a] tabular-nums">
              {maxSpeedKmh} km/h
            </div>
          </div>
        </div>
        <div className="h-1.5 w-full overflow-hidden rounded-full bg-white/10">
          <div
            className="h-full rounded-full bg-[#65e83a] transition-[width] duration-100"
            style={{ width: `${fillPct}%` }}
          />
        </div>
        <div className="flex items-center justify-between text-[10px] text-slate-400">
          <span>
            0 → máx. ≈ <span className="font-semibold text-slate-200 tabular-nums">{accelSeconds}s</span>
          </span>
          <span className="tabular-nums">Base {BASE_MAX_KMH} km/h</span>
        </div>
      </div>

      {/* Presets */}
      <div className="grid grid-cols-4 gap-1">
        {PRESETS.map((p) => {
          const active = activePreset?.label === p.label;
          return (
            <button
              key={p.label}
              type="button"
              onClick={() => {
                onSpeedScale(p.speed);
                onAccelScale(p.accel);
              }}
              className={`rounded-md py-1.5 text-[11px] font-semibold transition-colors ${
                active
                  ? "bg-[#65e83a] text-[#0a1408]"
                  : "bg-white/5 text-slate-200 hover:bg-white/10"
              }`}
            >
              {p.label}
            </button>
          );
        })}
      </div>

      {/* Sliders */}
      <SliderRow
        icon={<Gauge className="h-3.5 w-3.5 text-slate-300" />}
        label="Velocidade máxima"
        value={speedScale}
        valueLabel={`${Math.round(speedScale * 100)}% · ${Math.round(BASE_MAX_KMH * speedScale)} km/h`}
        onChange={onSpeedScale}
      />
      <SliderRow
        icon={<Zap className="h-3.5 w-3.5 text-slate-300" />}
        label="Aceleração e freio"
        value={accelScale}
        valueLabel={`${Math.round(accelScale * 100)}%`}
        onChange={onAccelScale}
      />

      <p className="text-[10.5px] leading-snug text-slate-400">
        O slider multiplica a velocidade da carroceria escolhida. A ré usa o mesmo limite da frente.
      </p>
    </div>
  );
}

function SliderRow({
  icon,
  label,
  value,
  valueLabel,
  onChange,
}: {
  icon: ReactNode;
  label: string;
  value: number;
  valueLabel: string;
  onChange: (value: number) => void;
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between text-[11.5px] font-medium text-slate-200">
        <span className="inline-flex items-center gap-1.5">
          {icon}
          {label}
        </span>
        <span className="font-mono text-[10.5px] text-slate-300 tabular-nums">{valueLabel}</span>
      </div>
      <input
        type="range"
        min={SLIDER_MIN}
        max={SLIDER_MAX}
        step={SLIDER_STEP}
        value={value}
        onChange={(e) => onChange(Number(e.target.value))}
        onPointerUp={(e) => e.currentTarget.blur()}
        className="h-1.5 w-full cursor-pointer appearance-none rounded-full bg-white/15 accent-[#65e83a]"
      />
      <div className="flex justify-between text-[9.5px] text-slate-500 tabular-nums">
        <span>{SLIDER_MIN}x</span>
        <span>1x</span>
        <span>{SLIDER_MAX}x</span>
      </div>
    </div>
  );
}
