import bastiaoImg from "@/assets/concepts/bastiao-pesada.jpg";
import colossoImg from "@/assets/concepts/colosso-pesada.jpg";
import falcaoImg from "@/assets/concepts/falcao-leve.jpg";
import linceImg from "@/assets/concepts/lince-leve.jpg";
import sentinelaImg from "@/assets/concepts/sentinela-mediana.jpg";
import valquiriaImg from "@/assets/concepts/valquiria-mediana.jpg";
import type { HullId } from "@/game/types";

export type ConceptDecision = "approved" | "rejected";

export interface TankConcept {
  id: string;
  code: string;
  name: string;
  hullClass: HullId;
  classLabel: string;
  kmh: number;
  hp: number;
  dmgLabel: string;
  scaleLabel: string;
  role: string;
  previewPaint: string;
  accentHex: string;
  suggestedTurret: string;
  summary: string;
  highlights: string[];
  image: string;
  /** Já modelado e disponível no jogo 3D */
  implemented?: boolean;
}

export const TANK_CONCEPTS: TankConcept[] = [
  {
    id: "falcao",
    code: "L-01",
    name: "Falcão",
    hullClass: "light",
    classLabel: "Leve",
    kmh: 35,
    hp: 115,
    dmgLabel: "0,85×",
    scaleLabel: "0,82×",
    role: "Batedor ágil",
    previewPaint: "Verde Oliva",
    accentHex: "#65e83a",
    suggestedTurret: "Gêmeo Rápido (canhões curtos duplos)",
    summary:
      "Chassi ultra-compacto em cunha inclinada, feito para flanquear rápido e capturar bandeiras com silhueta enxuta.",
    highlights: [
      "Frente afiada em cunha com faixa LED verde-lima integrada",
      "Esteiras estreitas e expostas com para-lamas frontais curtos",
      "Barbatana estabilizadora traseira e escapamentos duplos inclinados",
      "Torre hexagonal leve com autocanhões duplos ventilados",
    ],
    image: falcaoImg,
    implemented: true,
  },
  {
    id: "lince",
    code: "L-02",
    name: "Lince",
    hullClass: "light",
    classLabel: "Leve",
    kmh: 35,
    hp: 115,
    dmgLabel: "0,85×",
    scaleLabel: "0,82×",
    role: "Interceptador / Sniper",
    previewPaint: "Cobalto",
    accentHex: "#38bdf8",
    suggestedTurret: "Railgun Perfil Baixo (trilhos duplos)",
    summary:
      "Postura larga e bem baixa estilo dardo, com proa dividida agressiva e torre achatada de longo alcance.",
    highlights: [
      "Proa em V dividida com faróis/fendas ciano embutidas",
      "Módulos de esteira largos com saias triangulares inclinadas para trás",
      "Convés central rebaixado e entradas de ar chanfradas",
      "Torre furtiva achatada com canhão eletromagnético de núcleo brilhante",
    ],
    image: linceImg,
  },
  {
    id: "sentinela",
    code: "M-01",
    name: "Sentinela",
    hullClass: "medium",
    classLabel: "Mediana",
    kmh: 25,
    hp: 160,
    dmgLabel: "1,00×",
    scaleLabel: "1,00×",
    role: "Combate versátil",
    previewPaint: "Deserto",
    accentHex: "#facc15",
    suggestedTurret: "Smoky Mk2 (freio de boca perfurado)",
    summary:
      "Tanque principal equilibrado e clássico, com blindagem reativa lateral em blocos e ótima presença visual no mapa.",
    highlights: [
      "Glacis frontal escalonado com faróis recuados e filete âmbar em V",
      "Saias laterais com placas modulares de blindagem reativa (ERA)",
      "Torre angular clássica com caixas laterais e óptica do comandante",
      "Canhão médio raiado com freio de boca robusto",
    ],
    image: sentinelaImg,
  },
  {
    id: "valquiria",
    code: "M-02",
    name: "Valquíria",
    hullClass: "medium",
    classLabel: "Mediana",
    kmh: 25,
    hp: 160,
    dmgLabel: "1,00×",
    scaleLabel: "1,00×",
    role: "Assalto tático",
    previewPaint: "Aço",
    accentHex: "#38bdf8",
    suggestedTurret: "Canhão de Plasma (bocal luminoso)",
    summary:
      "Perfil trapezoidal levemente mais alto e futurista, com células de energia iluminadas e acabamento industrial limpo.",
    highlights: [
      "Chassi trapezoidal imponente com ganchos frontais de reboque",
      "Entradas de ar laterais esculpidas e ombros blindados largos",
      "Torre avançada com faixas verticais de energia ciano nas laterais",
      "Cano de plasma encamisado com anel luminoso na boca",
    ],
    image: valquiriaImg,
    implemented: true,
  },
  {
    id: "bastiao",
    code: "P-01",
    name: "Bastião",
    hullClass: "heavy",
    classLabel: "Pesada",
    kmh: 15,
    hp: 232,
    dmgLabel: "1,25×",
    scaleLabel: "1,22×",
    role: "Fortaleza frontal",
    previewPaint: "Rubi",
    accentHex: "#fb7185",
    suggestedTurret: "Trovão (cano único de alto calibre)",
    summary:
      "Blindado largo e plantado no chão, pensado para segurar rampas e defender a base com aríete frontal.",
    highlights: [
      "Escudo aríete frontal estilo trator com faixas zebradas nas bordas",
      "Para-lamas extra-largos com placas aparafusadas pesadas",
      "Torre quadrada robusta com blindagem espaçada e compartimentos traseiros",
      "Canhão único massivo de grosso calibre com manta de recuo",
    ],
    image: bastiaoImg,
    implemented: true,
  },
  {
    id: "colosso",
    code: "P-02",
    name: "Colosso",
    hullClass: "heavy",
    classLabel: "Pesada",
    kmh: 15,
    hp: 232,
    dmgLabel: "1,25×",
    scaleLabel: "1,22×",
    role: "Cerco superpesado",
    previewPaint: "Oliva Grafite",
    accentHex: "#fbbf24",
    suggestedTurret: "Golias Duplo (canhões paralelos de cerco)",
    summary:
      "Monólito de cerco com quatro blocos independentes de esteira, chaminés verticais e torre dupla intimidadora.",
    highlights: [
      "Quatro módulos independentes de esteira blindada (quad-track)",
      "Blindagem frontal em três camadas e geradores dourados no convés",
      "Chaminés duplas verticais de escapamento na traseira",
      "Torre larga fortificada com dois canhões pesados e bobinas de recuo",
    ],
    image: colossoImg,
  },
];

export function formatApprovalSummary(
  decisions: Record<string, ConceptDecision>,
  notes: Record<string, string>
): string {
  const approved = TANK_CONCEPTS.filter((c) => decisions[c.id] === "approved");
  const rejected = TANK_CONCEPTS.filter((c) => decisions[c.id] === "rejected");

  const lines: string[] = [];
  if (approved.length > 0) {
    lines.push("Aprovados para implementar:");
    for (const c of approved) {
      const note = notes[c.id]?.trim();
      lines.push(`- ${c.code} ${c.name} (${c.classLabel})${note ? ` — ${note}` : ""}`);
    }
  } else {
    lines.push("Nenhum modelo aprovado ainda.");
  }

  if (rejected.length > 0) {
    lines.push("");
    lines.push(
      `Descartados: ${rejected.map((c) => `${c.code} ${c.name}`).join(", ")}`
    );
  }

  const extraNotes = TANK_CONCEPTS.filter(
    (c) => decisions[c.id] !== "approved" && notes[c.id]?.trim()
  );
  if (extraNotes.length > 0) {
    lines.push("");
    lines.push("Observações:");
    for (const c of extraNotes) {
      lines.push(`- ${c.code} ${c.name}: ${notes[c.id].trim()}`);
    }
  }

  return lines.join("\n");
}
