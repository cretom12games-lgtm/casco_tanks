import { useEffect, useMemo, useState } from "react";
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Copy,
  Maximize2,
  RotateCcw,
  Shield,
  Swords,
  X,
  Gauge,
} from "lucide-react";
import {
  TANK_CONCEPTS,
  formatApprovalSummary,
  type ConceptDecision,
  type TankConcept,
} from "@/data/tankConcepts";
import type { HullId } from "@/game/types";

interface TankConceptGalleryProps {
  decisions: Record<string, ConceptDecision>;
  notes: Record<string, string>;
  onDecide: (id: string, decision: ConceptDecision) => void;
  onChangeNote: (id: string, note: string) => void;
  onClearAll: () => void;
  onClose: () => void;
}

type FilterId = "all" | HullId;

const FILTERS: Array<{ id: FilterId; label: string; sub?: string }> = [
  { id: "all", label: "Todos" },
  { id: "light", label: "Leve", sub: "35 km/h" },
  { id: "medium", label: "Mediana", sub: "25 km/h" },
  { id: "heavy", label: "Pesada", sub: "15 km/h" },
];

const CLASS_BADGE: Record<HullId, string> = {
  light: "border-emerald-400/40 bg-emerald-950/80 text-emerald-200",
  medium: "border-sky-400/40 bg-sky-950/80 text-sky-200",
  heavy: "border-amber-400/40 bg-amber-950/80 text-amber-200",
};

export function TankConceptGallery({
  decisions,
  notes,
  onDecide,
  onChangeNote,
  onClearAll,
  onClose,
}: TankConceptGalleryProps) {
  const [filter, setFilter] = useState<FilterId>("all");
  const [lightboxId, setLightboxId] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  const visible = useMemo(
    () =>
      filter === "all"
        ? TANK_CONCEPTS
        : TANK_CONCEPTS.filter((c) => c.hullClass === filter),
    [filter]
  );

  const lightboxIndex = useMemo(
    () => (lightboxId ? visible.findIndex((c) => c.id === lightboxId) : -1),
    [lightboxId, visible]
  );
  const activeConcept: TankConcept | null =
    lightboxIndex >= 0 ? visible[lightboxIndex] : null;

  const approvedCount = useMemo(
    () => TANK_CONCEPTS.filter((c) => decisions[c.id] === "approved").length,
    [decisions]
  );
  const rejectedCount = useMemo(
    () => TANK_CONCEPTS.filter((c) => decisions[c.id] === "rejected").length,
    [decisions]
  );
  const hasAnyDecision = approvedCount > 0 || rejectedCount > 0;
  const hasAnyNote = useMemo(
    () => TANK_CONCEPTS.some((c) => Boolean(notes[c.id]?.trim())),
    [notes]
  );

  // Keep game keyboard controls from firing while reviewing concepts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isTyping =
        target && (target.tagName === "INPUT" || target.tagName === "TEXTAREA");

      if (e.key === "Escape") {
        e.preventDefault();
        e.stopImmediatePropagation();
        if (lightboxId) setLightboxId(null);
        else onClose();
        return;
      }

      if (isTyping) return;

      if (lightboxId && visible.length > 0) {
        if (e.key === "ArrowRight") {
          e.preventDefault();
          e.stopImmediatePropagation();
          const next = (lightboxIndex + 1 + visible.length) % visible.length;
          setLightboxId(visible[next].id);
          return;
        }
        if (e.key === "ArrowLeft") {
          e.preventDefault();
          e.stopImmediatePropagation();
          const prev = (lightboxIndex - 1 + visible.length) % visible.length;
          setLightboxId(visible[prev].id);
          return;
        }
      }

      // Block tank movement/camera shortcuts from leaking to TankiEngine
      if (
        [
          "Space",
          "KeyW",
          "KeyA",
          "KeyS",
          "KeyD",
          "KeyQ",
          "KeyE",
          "KeyZ",
          "KeyX",
          "KeyC",
          "KeyV",
          "KeyT",
          "KeyM",
          "Digit1",
          "Digit2",
          "ArrowUp",
          "ArrowDown",
          "ArrowLeft",
          "ArrowRight",
        ].includes(e.code)
      ) {
        e.stopImmediatePropagation();
      }
    };

    window.addEventListener("keydown", onKeyDown, true);
    return () => window.removeEventListener("keydown", onKeyDown, true);
  }, [lightboxId, lightboxIndex, visible, onClose]);

  const handleCopySummary = async () => {
    const text = formatApprovalSummary(decisions, notes);
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      const ta = document.createElement("textarea");
      ta.value = text;
      ta.style.position = "fixed";
      ta.style.opacity = "0";
      document.body.appendChild(ta);
      ta.select();
      document.execCommand("copy");
      document.body.removeChild(ta);
    }
    setCopied(true);
    window.setTimeout(() => setCopied(false), 2000);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Conceitos de novos modelos de tanque"
      onPointerDown={(e) => e.stopPropagation()}
      className="fixed inset-0 z-40 flex flex-col bg-[#080f18]/92 text-white backdrop-blur-md"
    >
      {/* Top sticky header */}
      <header className="shrink-0 border-b border-white/10 bg-[#0b131e]/95 px-4 py-3.5 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 space-y-0.5">
            <div className="flex flex-wrap items-center gap-2">
              <span className="flex h-6 w-6 shrink-0 items-center justify-center rounded bg-[#65e83a] text-[#091307]">
                <svg className="h-3.5 w-3.5" viewBox="0 0 16 16" fill="currentColor">
                  <rect x="2" y="9" width="12" height="4" rx="1.2" />
                  <rect x="4" y="6" width="7" height="3" rx="0.8" />
                  <rect x="10" y="6.8" width="5" height="1.5" rx="0.4" />
                </svg>
              </span>
              <h1 className="font-display text-base font-bold tracking-wider uppercase sm:text-lg">
                Garagem de Conceitos · Novos Tanques
              </h1>
              <span className="rounded border border-amber-400/35 bg-amber-500/12 px-2 py-0.5 text-[10.5px] font-semibold tracking-wide text-amber-200 uppercase">
                Aguardando aprovação
              </span>
            </div>
            <p className="text-xs text-slate-300 sm:text-[13px]">
              6 modelos no estilo Tanki 3D (2 por classe).{" "}
              <strong className="font-semibold text-[#bff59a]">Falcão, Valquíria e Bastião já estão no jogo</strong>{" "}
              — os demais aguardam aprovação. Clique em uma imagem para ampliar.
            </p>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="font-display inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-white/15 bg-white/8 px-3.5 py-2 text-xs font-semibold tracking-wide text-white uppercase transition-colors hover:bg-white/15"
          >
            Voltar ao jogo 3D
            <X className="h-4 w-4 text-slate-300" />
          </button>
        </div>
      </header>

      {/* Scrollable gallery body */}
      <div className="dark-scroll flex-1 overflow-y-auto px-4 py-5 sm:px-6 sm:py-6">
        <div className="mx-auto max-w-7xl space-y-5">
          {/* Filter + quick status row */}
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="group"
              aria-label="Filtrar por classe"
              className="flex flex-wrap items-center gap-1 rounded-lg border border-white/12 bg-[#0d1724] p-1"
            >
              {FILTERS.map((f) => {
                const active = filter === f.id;
                const count =
                  f.id === "all"
                    ? TANK_CONCEPTS.length
                    : TANK_CONCEPTS.filter((c) => c.hullClass === f.id).length;
                return (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setFilter(f.id)}
                    className={`inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-semibold transition-colors ${
                      active
                        ? "bg-[#65e83a] text-[#091307]"
                        : "text-slate-300 hover:bg-white/8 hover:text-white"
                    }`}
                  >
                    <span className="font-display tracking-wide uppercase">{f.label}</span>
                    {f.sub && (
                      <span
                        className={`hidden text-[10.5px] font-medium tabular-nums sm:inline ${
                          active ? "text-[#091307]/75" : "text-slate-400"
                        }`}
                      >
                        {f.sub}
                      </span>
                    )}
                    <span
                      className={`font-mono text-[10.5px] tabular-nums ${
                        active ? "text-[#091307]/75" : "text-slate-500"
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex items-center gap-3 text-xs text-slate-300">
              <span className="tabular-nums">
                <strong className="font-display text-[#bff59a]">{approvedCount}</strong>{" "}
                {approvedCount === 1 ? "aprovado" : "aprovados"}
              </span>
              {rejectedCount > 0 && (
                <span className="text-slate-400 tabular-nums">
                  {rejectedCount} {rejectedCount === 1 ? "descartado" : "descartados"}
                </span>
              )}
              <span className="hidden text-slate-500 md:inline">·</span>
              <span className="hidden text-[11.5px] text-slate-400 md:inline">
                Todos os modelos aceitarão as 5 pinturas do jogo
              </span>
            </div>
          </div>

          {/* 3-column concept grid */}
          <div className="grid grid-cols-1 gap-5 md:grid-cols-2 xl:grid-cols-3">
            {visible.map((concept) => {
              const decision = decisions[concept.id];
              const isApproved = decision === "approved";
              const isRejected = decision === "rejected";
              const hasNote = Boolean(notes[concept.id]?.trim());

              return (
                <article
                  key={concept.id}
                  className={`group flex flex-col overflow-hidden rounded-xl border bg-[#0d1724] shadow-xl transition-colors ${
                    isApproved
                      ? "border-[#65e83a]/70 ring-1 ring-[#65e83a]/30"
                      : concept.implemented
                        ? "border-emerald-400/40"
                        : isRejected
                          ? "border-white/8 opacity-65 hover:opacity-95"
                          : "border-white/12 hover:border-white/25"
                  }`}
                >
                  {/* Full square render */}
                  <button
                    type="button"
                    onClick={() => setLightboxId(concept.id)}
                    className="relative aspect-square w-full overflow-hidden bg-[#0a111a] text-left focus:outline-none"
                    aria-label={`Ampliar conceito ${concept.name}`}
                  >
                    <img
                      src={concept.image}
                      alt={`Conceito 3D do tanque ${concept.name} (${concept.classLabel})`}
                      className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                    />

                    {/* Subtle top-left class tag */}
                    <span
                      className={`font-display absolute top-3 left-3 rounded-md border px-2 py-0.5 text-[10.5px] font-bold tracking-wider uppercase backdrop-blur-sm ${CLASS_BADGE[concept.hullClass]}`}
                    >
                      {concept.code} · {concept.classLabel}
                    </span>

                    {/* Implemented chip */}
                    {concept.implemented && (
                      <span className="font-display absolute bottom-3 left-3 inline-flex items-center gap-1 rounded-md bg-emerald-500/90 px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[#06130a] uppercase shadow">
                        <Check className="h-3 w-3" strokeWidth={2.8} />
                        No jogo 3D
                      </span>
                    )}

                    {/* Top-right status or zoom hint */}
                    {isApproved ? (
                      <span className="font-display absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#65e83a] px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-[#081206] uppercase shadow">
                        <Check className="h-3 w-3" strokeWidth={2.8} />
                        Aprovado
                      </span>
                    ) : isRejected ? (
                      <span className="font-display absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-slate-900/85 px-2 py-0.5 text-[10.5px] font-bold tracking-wide text-slate-300 uppercase ring-1 ring-white/15">
                        <X className="h-3 w-3" strokeWidth={2.5} />
                        Descartado
                      </span>
                    ) : (
                      <span className="absolute top-3 right-3 inline-flex items-center gap-1 rounded-md bg-[#0a111a]/70 px-2 py-1 text-[10.5px] font-medium text-slate-200 opacity-0 ring-1 ring-white/15 backdrop-blur-sm transition-opacity group-hover:opacity-100">
                        <Maximize2 className="h-3 w-3" />
                        Ampliar
                      </span>
                    )}
                  </button>

                  {/* Card details */}
                  <div className="flex flex-1 flex-col justify-between gap-3.5 p-4">
                    <div className="space-y-2">
                      <div className="flex items-baseline justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span
                            className="h-2.5 w-2.5 shrink-0 rounded-full"
                            style={{ backgroundColor: concept.accentHex }}
                          />
                          <h2 className="font-display text-lg leading-none font-bold tracking-wide text-white uppercase">
                            {concept.name}
                          </h2>
                        </div>
                        <span className="text-[11px] font-medium text-slate-400">
                          {concept.role}
                        </span>
                      </div>

                      <p className="text-[12.5px] leading-relaxed text-slate-300">
                        {concept.summary}
                      </p>

                      <div className="text-[11.5px] text-slate-400">
                        <span className="text-slate-500">Torre:</span>{" "}
                        <span className="text-slate-200">{concept.suggestedTurret}</span>
                      </div>

                      {/* Exact class specs from game HULLS */}
                      <div className="grid grid-cols-3 divide-x divide-white/10 rounded-lg border border-white/10 bg-black/25 py-1.5 text-center">
                        <div className="px-2">
                          <div className="text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
                            Vel. máx
                          </div>
                          <div className="font-display text-xs font-bold text-white tabular-nums">
                            {concept.kmh} km/h
                          </div>
                        </div>
                        <div className="px-2">
                          <div className="text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
                            Blindagem
                          </div>
                          <div className="font-display text-xs font-bold text-white tabular-nums">
                            {concept.hp} HP
                          </div>
                        </div>
                        <div className="px-2">
                          <div className="text-[9.5px] font-semibold tracking-wider text-slate-400 uppercase">
                            Dano
                          </div>
                          <div className="font-display text-xs font-bold text-white tabular-nums">
                            {concept.dmgLabel}
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Approve / Reject buttons */}
                    <div className="flex items-center gap-2 pt-0.5">
                      <button
                        type="button"
                        onClick={() => onDecide(concept.id, "approved")}
                        aria-pressed={isApproved}
                        className={`font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2 text-xs font-bold tracking-wide uppercase transition-colors ${
                          isApproved
                            ? "bg-[#65e83a] text-[#081206]"
                            : "border border-white/15 bg-white/8 text-white hover:border-[#65e83a]/60 hover:bg-[#65e83a]/15 hover:text-[#bff59a]"
                        }`}
                      >
                        <Check className="h-3.5 w-3.5" strokeWidth={2.6} />
                        {isApproved ? "Aprovado" : "Aprovar"}
                      </button>

                      <button
                        type="button"
                        onClick={() => onDecide(concept.id, "rejected")}
                        aria-pressed={isRejected}
                        title={isRejected ? "Desfazer descarte" : "Descartar este modelo"}
                        className={`inline-flex items-center justify-center gap-1 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                          isRejected
                            ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                            : "border-white/12 bg-white/5 text-slate-300 hover:border-rose-400/40 hover:bg-rose-500/12 hover:text-rose-200"
                        }`}
                      >
                        <X className="h-3.5 w-3.5" strokeWidth={2.4} />
                      </button>

                      {hasNote && (
                        <button
                          type="button"
                          onClick={() => setLightboxId(concept.id)}
                          title="Ver observação salva"
                          className="rounded-lg border border-sky-400/35 bg-sky-500/12 px-2 py-2 text-[10.5px] font-semibold text-sky-200"
                        >
                          Nota
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      </div>

      {/* Bottom approval summary bar */}
      <footer className="shrink-0 border-t border-white/10 bg-[#0b131e]/95 px-4 py-3 sm:px-6">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <div className="min-w-0 text-xs text-slate-300">
            {approvedCount > 0 ? (
              <span className="truncate">
                Selecionados:{" "}
                <strong className="font-semibold text-white">
                  {TANK_CONCEPTS.filter((c) => decisions[c.id] === "approved")
                    .map((c) => `${c.code} ${c.name}`)
                    .join(", ")}
                </strong>
              </span>
            ) : (
              <span className="text-slate-400">
                Dica: você pode aprovar só o chassi, só a torre ou o conjunto — clique em qualquer imagem para deixar uma observação ou responda direto no chat.
              </span>
            )}
          </div>

          <div className="flex shrink-0 items-center gap-2">
            {(hasAnyDecision || hasAnyNote) && (
              <button
                type="button"
                onClick={onClearAll}
                className="inline-flex items-center gap-1 rounded-lg border border-white/12 bg-white/5 px-2.5 py-2 text-xs font-medium text-slate-300 transition-colors hover:bg-white/10 hover:text-white"
              >
                <RotateCcw className="h-3.5 w-3.5" />
                Limpar
              </button>
            )}
            <button
              type="button"
              disabled={!hasAnyDecision && !hasAnyNote}
              onClick={handleCopySummary}
              className="font-display inline-flex items-center gap-1.5 rounded-lg bg-[#65e83a] px-3.5 py-2 text-xs font-bold tracking-wide text-[#081206] uppercase transition-colors hover:bg-[#7af24f] disabled:cursor-not-allowed disabled:bg-white/10 disabled:text-slate-400"
            >
              {copied ? (
                <>
                  <Check className="h-3.5 w-3.5" strokeWidth={2.8} />
                  Resumo copiado
                </>
              ) : (
                <>
                  <Copy className="h-3.5 w-3.5" strokeWidth={2.2} />
                  Copiar seleção para o chat
                </>
              )}
            </button>
          </div>
        </div>
      </footer>

      {/* Full-size Lightbox Inspector */}
      {activeConcept && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Detalhes do conceito ${activeConcept.name}`}
          onClick={() => setLightboxId(null)}
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/82 p-3 backdrop-blur-sm sm:p-6"
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="dark-scroll relative grid max-h-[92vh] w-full max-w-5xl grid-cols-1 overflow-y-auto rounded-2xl border border-white/15 bg-[#0c1521] shadow-2xl lg:grid-cols-12 lg:overflow-hidden"
          >
            {/* Image pane */}
            <div className="relative flex items-center justify-center bg-[#070d14] lg:col-span-7">
              <img
                src={activeConcept.image}
                alt={`Render ampliado do tanque ${activeConcept.name}`}
                className="aspect-square max-h-[55vh] w-full object-contain lg:max-h-[92vh]"
              />

              {visible.length > 1 && (
                <>
                  <button
                    type="button"
                    aria-label="Modelo anterior"
                    onClick={() => {
                      const prev =
                        (lightboxIndex - 1 + visible.length) % visible.length;
                      setLightboxId(visible[prev].id);
                    }}
                    className="absolute top-1/2 left-3 -translate-y-1/2 rounded-full border border-white/20 bg-[#0b131e]/80 p-2 text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    <ChevronLeft className="h-5 w-5" />
                  </button>
                  <button
                    type="button"
                    aria-label="Próximo modelo"
                    onClick={() => {
                      const next = (lightboxIndex + 1) % visible.length;
                      setLightboxId(visible[next].id);
                    }}
                    className="absolute top-1/2 right-3 -translate-y-1/2 rounded-full border border-white/20 bg-[#0b131e]/80 p-2 text-white backdrop-blur-sm transition-colors hover:bg-white/20"
                  >
                    <ChevronRight className="h-5 w-5" />
                  </button>
                </>
              )}
              <span className="font-mono absolute bottom-3 left-3 rounded bg-[#0b131e]/80 px-2 py-0.5 text-[11px] text-slate-300 ring-1 ring-white/12 tabular-nums">
                {lightboxIndex + 1} / {visible.length}
              </span>
            </div>

            {/* Info pane */}
            <div className="dark-scroll flex flex-col justify-between gap-5 p-5 lg:col-span-5 lg:overflow-y-auto">
              <div className="space-y-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="space-y-1">
                    <span
                      className={`font-display inline-block rounded border px-2 py-0.5 text-[10.5px] font-bold tracking-wider uppercase ${CLASS_BADGE[activeConcept.hullClass]}`}
                    >
                      {activeConcept.code} · {activeConcept.classLabel} · {activeConcept.role}
                    </span>
                    <h2 className="font-display text-2xl font-bold tracking-wide text-white uppercase">
                      {activeConcept.name}
                    </h2>
                    <p className="text-xs text-slate-400">
                      Pintura da prévia: {activeConcept.previewPaint} (aceita todas as 5 pinturas)
                    </p>
                  </div>
                  <button
                    type="button"
                    aria-label="Fechar ampliação"
                    onClick={() => setLightboxId(null)}
                    className="rounded-lg border border-white/15 bg-white/8 p-1.5 text-slate-300 hover:bg-white/15 hover:text-white"
                  >
                    <X className="h-4 w-4" />
                  </button>
                </div>

                <p className="text-[13px] leading-relaxed text-slate-200">
                  {activeConcept.summary}
                </p>

                <div className="grid grid-cols-3 gap-2">
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase">
                      <Gauge className="h-3 w-3 text-[#65e83a]" />
                      Velocidade
                    </div>
                    <div className="font-display mt-0.5 text-sm font-bold text-white tabular-nums">
                      {activeConcept.kmh} km/h
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase">
                      <Shield className="h-3 w-3 text-sky-400" />
                      Blindagem
                    </div>
                    <div className="font-display mt-0.5 text-sm font-bold text-white tabular-nums">
                      {activeConcept.hp} HP
                    </div>
                  </div>
                  <div className="rounded-lg border border-white/10 bg-black/25 px-2.5 py-2">
                    <div className="flex items-center gap-1 text-[10px] font-semibold text-slate-400 uppercase">
                      <Swords className="h-3 w-3 text-amber-300" />
                      Dano
                    </div>
                    <div className="font-display mt-0.5 text-sm font-bold text-white tabular-nums">
                      {activeConcept.dmgLabel}
                    </div>
                  </div>
                </div>

                <div className="space-y-1.5">
                  <div className="text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase">
                    Elementos da silhueta (para modelagem 3D)
                  </div>
                  <ul className="space-y-1.5 text-[12.5px] leading-snug text-slate-200">
                    {activeConcept.highlights.map((item) => (
                      <li key={item} className="flex items-start gap-2">
                        <span
                          className="mt-1.5 h-1.5 w-1.5 shrink-0 rounded-full"
                          style={{ backgroundColor: activeConcept.accentHex }}
                        />
                        <span>{item}</span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="rounded-lg border border-white/10 bg-white/4 px-3 py-2 text-xs text-slate-300">
                  <span className="font-semibold text-white">Torre sugerida:</span>{" "}
                  {activeConcept.suggestedTurret}. Você pode aprovar apenas o chassi para usar com Smoky/Railgun ou aprovar também a nova torre.
                </div>

                <div className="space-y-1.5">
                  <label
                    htmlFor={`note-${activeConcept.id}`}
                    className="block text-[10.5px] font-semibold tracking-wider text-slate-400 uppercase"
                  >
                    Observação opcional
                  </label>
                  <input
                    id={`note-${activeConcept.id}`}
                    type="text"
                    value={notes[activeConcept.id] ?? ""}
                    onChange={(e) => onChangeNote(activeConcept.id, e.target.value)}
                    placeholder="Ex.: gostei do chassi, manter Smoky..."
                    className="w-full rounded-lg border border-white/15 bg-black/35 px-3 py-2 text-xs text-white placeholder:text-slate-500 select-text focus:border-[#65e83a]/60 focus:outline-none"
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 border-t border-white/10 pt-3">
                <button
                  type="button"
                  onClick={() => onDecide(activeConcept.id, "approved")}
                  className={`font-display inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg py-2.5 text-xs font-bold tracking-wide uppercase transition-colors ${
                    decisions[activeConcept.id] === "approved"
                      ? "bg-[#65e83a] text-[#081206]"
                      : "border border-white/15 bg-white/10 text-white hover:bg-[#65e83a]/20 hover:text-[#bff59a]"
                  }`}
                >
                  <Check className="h-4 w-4" strokeWidth={2.6} />
                  {decisions[activeConcept.id] === "approved"
                    ? "Modelo aprovado"
                    : "Aprovar modelo"}
                </button>
                <button
                  type="button"
                  onClick={() => onDecide(activeConcept.id, "rejected")}
                  className={`font-display inline-flex items-center justify-center gap-1.5 rounded-lg border px-4 py-2.5 text-xs font-bold tracking-wide uppercase transition-colors ${
                    decisions[activeConcept.id] === "rejected"
                      ? "border-rose-400/50 bg-rose-500/20 text-rose-200"
                      : "border-white/15 bg-white/5 text-slate-300 hover:bg-rose-500/15 hover:text-rose-200"
                  }`}
                >
                  <X className="h-4 w-4" strokeWidth={2.4} />
                  Descartar
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
