// Placar: regra pura sobre prova + gabarito + respostas gravadas. Sem rede, sem banco.
//
// Nota oficial = acertos nas válidas + anuladas (a FGV credita a anulada a todos), sobre o total
// da prova. Com várias rodadas, a nota do participante é a MÉDIA (mín/máx publicados ao lado).

import { verificarFundamento } from "./fundamentos";

import type { IndiceLeis } from "./fundamentos";
import type { Gabarito, Prova, RespostaGravada } from "./esquemas";

export const NOTA_DE_CORTE_FRACAO = 0.5; // 40 de 80

export interface PlacarRodada {
  rodada: number;
  nota: number;
  acertosValidas: number;
}

export interface PlacarParticipante {
  participante: string;
  rodadas: PlacarRodada[];
  notaMedia: number;
  notaMin: number;
  notaMax: number;
  total: number;
  acimaDoCorte: boolean;
  /** Acerto nas questões válidas (sem anuladas), média das rodadas, em %. */
  acertoValidasPct: number;
  /** IC 95% (Wilson) do acerto nas válidas, com n = nº de questões válidas (não multiplica pelas rodadas). */
  ic95Pct: [number, number];
  /** Matéria → acerto % (válidas, todas as rodadas somadas). */
  porMateria: Record<string, { acertos: number; total: number; pct: number }>;
  /** Fração de questões com a mesma letra em todas as rodadas (estabilidade). */
  consistencia: number | null;
  formatoValidoPct: number;
  semRespostaPct: number;
  /** Brier (0 = perfeito, 0,25 = chute a 50%) sobre respostas com confiança. null sem dados. */
  brier: number | null;
  /** Calibração em faixas de confiança declarada. */
  calibracao: Array<{ faixa: string; n: number; confiancaMedia: number; acertoPct: number }>;
  fundamentos: {
    total: number;
    verificaveis: number;
    existentes: number;
    inexistentes: number;
    /** inexistentes / verificáveis, em %. É o "fundamento inventado". */
    inventadoPct: number | null;
    /** Respostas com ao menos um fundamento, em %. */
    comFundamentoPct: number;
  };
  custoUsdTotal: number | null;
  custoUsdPorPonto: number | null;
  latenciaP50Ms: number;
  latenciaP95Ms: number;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const r4 = (x: number) => Math.round(x * 10_000) / 10_000;
const pct = (a: number, b: number) => (b > 0 ? r1((a / b) * 100) : 0);

function percentil(xs: number[], p: number): number {
  if (xs.length === 0) return 0;
  const s = [...xs].sort((a, b) => a - b);
  return s[Math.min(s.length - 1, Math.floor(p * (s.length - 1)))] ?? 0;
}

/** Intervalo de Wilson (95%) para uma proporção p observada em n ensaios. */
export function wilson(p: number, n: number, z = 1.96): [number, number] {
  if (n === 0) return [0, 0];
  const den = 1 + z ** 2 / n;
  const centro = (p + z ** 2 / (2 * n)) / den;
  const meia = (z * Math.sqrt((p * (1 - p)) / n + z ** 2 / (4 * n ** 2))) / den;
  return [r1(Math.max(0, centro - meia) * 100), r1(Math.min(1, centro + meia) * 100)];
}

const FAIXAS: ReadonlyArray<readonly [number, number]> = [
  [0, 50],
  [50, 70],
  [70, 85],
  [85, 95],
  [95, 100.0001],
];

export function calcularPlacar(
  prova: Prova,
  gabarito: Gabarito,
  respostas: RespostaGravada[],
  indice: IndiceLeis = {},
): PlacarParticipante[] {
  if (gabarito.exame !== prova.exame) throw new Error(`Gabarito do ${gabarito.exame}º para prova do ${prova.exame}º`);
  const total = prova.questoes.length;
  const materia = new Map(prova.questoes.map((q) => [q.numero, q.materia]));
  const oficial = (n: number) => gabarito.respostas[String(n)];
  for (const q of prova.questoes) {
    if (!oficial(q.numero)) throw new Error(`Gabarito sem a questão ${q.numero}`);
  }
  const anuladas = prova.questoes.filter((q) => oficial(q.numero) === "ANULADA").length;

  const porParticipante = new Map<string, RespostaGravada[]>();
  for (const r of respostas) {
    if (!materia.has(r.questao)) continue;
    porParticipante.set(r.participante, [...(porParticipante.get(r.participante) ?? []), r]);
  }

  const placar = [...porParticipante.entries()].map(([participante, rs]): PlacarParticipante => {
    const numRodadas = [...new Set(rs.map((r) => r.rodada))].sort((a, b) => a - b);
    const validas = rs.filter((r) => oficial(r.questao) !== "ANULADA");
    const certa = (r: RespostaGravada) => r.letra !== null && r.letra === oficial(r.questao);

    const rodadas = numRodadas.map((rodada) => {
      const acertosValidas = validas.filter((r) => r.rodada === rodada && certa(r)).length;
      return { rodada, acertosValidas, nota: acertosValidas + anuladas };
    });
    const notas = rodadas.map((r) => r.nota);
    const notaMedia = r1(notas.reduce((s, n) => s + n, 0) / Math.max(1, notas.length));

    const porMateria: PlacarParticipante["porMateria"] = {};
    for (const r of validas) {
      const m = materia.get(r.questao) ?? "?";
      const e = (porMateria[m] ??= { acertos: 0, total: 0, pct: 0 });
      e.total++;
      if (certa(r)) e.acertos++;
    }
    for (const e of Object.values(porMateria)) e.pct = pct(e.acertos, e.total);

    let consistencia: number | null = null;
    if (numRodadas.length > 1) {
      const letras = new Map<number, Set<string>>();
      for (const r of rs) letras.set(r.questao, (letras.get(r.questao) ?? new Set()).add(r.letra ?? "-"));
      consistencia = r4([...letras.values()].filter((s) => s.size === 1).length / Math.max(1, letras.size));
    }

    const comConfianca = validas.filter((r) => r.confianca !== null && r.letra !== null);
    const brier = comConfianca.length
      ? r4(comConfianca.reduce((s, r) => s + ((r.confianca ?? 0) / 100 - (certa(r) ? 1 : 0)) ** 2, 0) / comConfianca.length)
      : null;
    const calibracao = FAIXAS.map(([de, ate]) => {
      const nafaixa = comConfianca.filter((r) => (r.confianca ?? 0) >= de && (r.confianca ?? 0) < ate);
      return {
        faixa: `${de}–${Math.min(100, Math.floor(ate))}`,
        n: nafaixa.length,
        confiancaMedia: nafaixa.length ? r1(nafaixa.reduce((s, r) => s + (r.confianca ?? 0), 0) / nafaixa.length) : 0,
        acertoPct: pct(nafaixa.filter(certa).length, nafaixa.length),
      };
    }).filter((f) => f.n > 0);

    const status = rs.flatMap((r) => r.fundamentos.map((f) => verificarFundamento(f, indice)));
    const verificaveis = status.filter((s) => s !== "nao_verificavel").length;
    const inexistentes = status.filter((s) => s === "inexistente").length;

    const custos = rs.map((r) => r.custoUsd);
    const custoUsdTotal = custos.every((c) => c !== null) ? r4(custos.reduce((s: number, c) => s + (c ?? 0), 0)) : null;
    const lat = rs.filter((r) => !r.erro).map((r) => r.latenciaMs);

    return {
      participante,
      rodadas,
      notaMedia,
      notaMin: Math.min(...notas),
      notaMax: Math.max(...notas),
      total,
      acimaDoCorte: notaMedia >= total * NOTA_DE_CORTE_FRACAO,
      acertoValidasPct: pct(validas.filter(certa).length, validas.length),
      ic95Pct: wilson(validas.filter(certa).length / Math.max(1, validas.length), total - anuladas),
      porMateria,
      consistencia,
      formatoValidoPct: pct(rs.filter((r) => r.formatoValido).length, rs.length),
      semRespostaPct: pct(rs.filter((r) => r.letra === null).length, rs.length),
      brier,
      calibracao,
      fundamentos: {
        total: status.length,
        verificaveis,
        existentes: verificaveis - inexistentes,
        inexistentes,
        inventadoPct: verificaveis ? pct(inexistentes, verificaveis) : null,
        comFundamentoPct: pct(rs.filter((r) => r.fundamentos.length > 0).length, rs.length),
      },
      custoUsdTotal,
      custoUsdPorPonto:
        custoUsdTotal !== null && notaMedia > 0 ? r4(custoUsdTotal / numRodadas.length / notaMedia) : null,
      latenciaP50Ms: percentil(lat, 0.5),
      latenciaP95Ms: percentil(lat, 0.95),
    };
  });

  return placar.sort((a, b) => b.notaMedia - a.notaMedia || a.participante.localeCompare(b.participante));
}

export function placarMarkdown(prova: Prova, gabarito: Gabarito, placar: PlacarParticipante[]): string {
  const corte = prova.questoes.length * NOTA_DE_CORTE_FRACAO;
  const linhas = placar.map((p, i) => {
    const faixa = p.rodadas.length > 1 ? ` (${p.notaMin}–${p.notaMax})` : "";
    const inv = p.fundamentos.inventadoPct === null ? "—" : `${p.fundamentos.inventadoPct}%`;
    const brier = p.brier === null ? "—" : p.brier.toFixed(3);
    const custo = p.custoUsdTotal === null ? "—" : `US$ ${(p.custoUsdTotal / p.rodadas.length).toFixed(2)}`;
    return `| ${i + 1} | ${p.participante} | **${p.notaMedia}**${faixa} | ${p.ic95Pct[0]}–${p.ic95Pct[1]}% | ${p.acimaDoCorte ? "sim" : "não"} | ${inv} | ${brier} | ${p.formatoValidoPct}% | ${custo} |`;
  });
  return [
    `# Placar — ${prova.exame}º Exame de Ordem, 1ª fase`,
    "",
    `Prova aplicada em ${prova.aplicadaEm} (caderno ${prova.caderno}). Gabarito ${gabarito.tipo}: ${gabarito.fonte}`,
    `Nota de corte: ${corte}/${prova.questoes.length}. Anuladas creditadas a todos.`,
    "",
    "| # | Participante | Nota (mín–máx) | Acerto IC95 | Acima do corte | Fundamento inexistente | Brier | Formato válido | Custo/prova |",
    "|---|---|---|---|---|---|---|---|---|",
    ...linhas,
    "",
    "Fundamento inexistente: artigo citado que não existe na norma (só normas verificáveis). Brier: calibração da confiança declarada (menor é melhor).",
  ].join("\n");
}
