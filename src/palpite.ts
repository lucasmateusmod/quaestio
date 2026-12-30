// Mévio, o palpiteiro: antes de cada Exame, aposta nos K artigos que vão fundamentar as questões.
// Regra pura (sem banco, sem rede). O histórico chega como "ocorrências": para cada questão de Exame
// passado, os artigos (das 10 normas do Vade Mecum) que a fundamentam.
//
//   Mévio:      peso de cada questão = decaimento^(distância até o Exame-alvo), com cota por matéria
//               proporcional ao peso médio da matéria na prova.
//   Frequência: a linha de base ingênua — contagem simples, sem recência nem cota.
//
// Medida depois da prova, contra a anotação humana do fundamento de cada questão:
//   cobertura = % das questões no escopo (fundamento numa das 10 normas) com ALGUM fundamento no palpite
//   precisão  = % dos K artigos apostados que fundamentaram alguma questão

import { z } from "zod";

/** Chave de artigo: "cf:5", "cp:215-A", "lei-8429:12" (mesmo formato do app: CHAVE_ARTIGO_RE de lib/lei-seca-prioridade.ts). */
export const ChaveArtigo = z.string().regex(/^[a-z][a-z0-9]*(?:-[a-z0-9]+)*:\d+(?:-[A-Z]{1,2})?$/); // sufixo duplo: "cp:359-MA" = Art. 359-M-A; slug com dígito: "lc-64:1"

export const Ocorrencia = z.object({
  exame: z.number().int().positive(),
  questao: z.number().int().positive(),
  materia: z.string().min(1),
  artigos: z.array(ChaveArtigo),
});
export type Ocorrencia = z.infer<typeof Ocorrencia>;

export const Ocorrencias = z.object({ fonte: z.string(), ocorrencias: z.array(Ocorrencia) });

/** Anotação humana do fundamento de cada questão do Exame avaliado. [] = fora do escopo. */
export const FundamentosGabarito = z.object({
  exame: z.number().int().positive(),
  metodo: z.string().min(1),
  anotadores: z.number().int().positive(),
  questoes: z.record(z.string().regex(/^\d+$/), z.array(ChaveArtigo)),
});
export type FundamentosGabarito = z.infer<typeof FundamentosGabarito>;

export type MetodoPalpite = "mevio" | "frequencia";

export interface Palpite {
  participante: string;
  metodo: MetodoPalpite;
  exameAlvo: number;
  k: number;
  parametros: { decaimento: number | null; cotaPorMateria: boolean };
  /** Exames do histórico usados (todos anteriores ao alvo). */
  historico: { exames: number[]; questoes: number };
  artigos: Array<{ chave: string; materia: string; score: number }>;
}

const r4 = (x: number) => Math.round(x * 10_000) / 10_000;
const r1 = (x: number) => Math.round(x * 10) / 10;
const porScore = (a: { chave: string; score: number }, b: { chave: string; score: number }) =>
  b.score - a.score || a.chave.localeCompare(b.chave);

/** Divide `total` vagas proporcionalmente aos pesos (maiores restos), de forma determinística. */
export function repartir(pesos: Map<string, number>, total: number): Map<string, number> {
  const soma = [...pesos.values()].reduce((s, p) => s + p, 0);
  const out = new Map<string, number>();
  if (soma <= 0) return out;
  const brutos = [...pesos.entries()].map(([m, p]) => ({ m, exato: (p / soma) * total }));
  for (const b of brutos) out.set(b.m, Math.floor(b.exato));
  let sobra = total - [...out.values()].reduce((s, n) => s + n, 0);
  for (const b of [...brutos].sort((x, y) => y.exato - Math.floor(y.exato) - (x.exato - Math.floor(x.exato)) || x.m.localeCompare(y.m))) {
    if (sobra-- <= 0) break;
    out.set(b.m, (out.get(b.m) ?? 0) + 1);
  }
  return out;
}

export function gerarPalpite(
  ocorrencias: Ocorrencia[],
  opts: { exameAlvo: number; k: number; metodo: MetodoPalpite; decaimento?: number; participante?: string },
): Palpite {
  const hist = ocorrencias.filter((o) => o.exame < opts.exameAlvo && o.artigos.length > 0);
  const exames = [...new Set(hist.map((o) => o.exame))].sort((a, b) => a - b);
  if (exames.length === 0) throw new Error(`Sem histórico anterior ao ${opts.exameAlvo}º Exame`);
  const mevio = opts.metodo === "mevio";
  const decaimento = mevio ? (opts.decaimento ?? 0.85) : null;

  const score = new Map<string, number>();
  const porMateria = new Map<string, Map<string, number>>();
  for (const o of hist) {
    const w = decaimento === null ? 1 : decaimento ** (opts.exameAlvo - 1 - o.exame);
    for (const chave of new Set(o.artigos)) {
      score.set(chave, (score.get(chave) ?? 0) + w);
      const m = porMateria.get(chave) ?? new Map<string, number>();
      m.set(o.materia, (m.get(o.materia) ?? 0) + w);
      porMateria.set(chave, m);
    }
  }
  const materiaDe = (chave: string) =>
    [...(porMateria.get(chave) ?? new Map<string, number>()).entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "?";
  const todos = [...score.entries()].map(([chave, s]) => ({ chave, materia: materiaDe(chave), score: r4(s) })).sort(porScore);

  let escolhidos: typeof todos;
  if (!mevio) {
    escolhidos = todos.slice(0, opts.k);
  } else {
    // Cota: peso médio da matéria na prova (questões no escopo por Exame).
    const pesoMateria = new Map<string, number>();
    for (const o of hist) pesoMateria.set(o.materia, (pesoMateria.get(o.materia) ?? 0) + 1 / exames.length);
    const cotas = repartir(pesoMateria, opts.k);
    const usados = new Set<string>();
    escolhidos = [];
    for (const [materia, cota] of [...cotas.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
      for (const a of todos.filter((t) => t.materia === materia).slice(0, cota)) {
        escolhidos.push(a);
        usados.add(a.chave);
      }
    }
    // Matéria com menos artigos que a cota: as vagas vão para os melhores do resto.
    for (const a of todos) {
      if (escolhidos.length >= opts.k) break;
      if (!usados.has(a.chave)) {
        escolhidos.push(a);
        usados.add(a.chave);
      }
    }
    escolhidos.sort(porScore);
  }

  return {
    participante: opts.participante ?? opts.metodo,
    metodo: opts.metodo,
    exameAlvo: opts.exameAlvo,
    k: opts.k,
    parametros: { decaimento, cotaPorMateria: mevio },
    historico: { exames, questoes: hist.length },
    artigos: escolhidos,
  };
}

export interface ResultadoPalpite {
  participante: string;
  questoesNoEscopo: number;
  cobertas: number;
  coberturaPct: number;
  artigosApostados: number;
  apostasCertas: number;
  precisaoPct: number;
  /** Questões cobertas, para o teste pareado. */
  questoesCobertas: number[];
}

export function pontuarPalpite(palpite: Palpite, fundamentos: Record<string, string[]>): ResultadoPalpite {
  const aposta = new Set(palpite.artigos.map((a) => a.chave));
  const noEscopo = Object.entries(fundamentos).filter(([, f]) => f.length > 0);
  const cobertas = noEscopo.filter(([, f]) => f.some((c) => aposta.has(c))).map(([q]) => Number(q));
  const cobrados = new Set(noEscopo.flatMap(([, f]) => f));
  const certas = [...aposta].filter((c) => cobrados.has(c)).length;
  return {
    participante: palpite.participante,
    questoesNoEscopo: noEscopo.length,
    cobertas: cobertas.length,
    coberturaPct: noEscopo.length ? r1((cobertas.length / noEscopo.length) * 100) : 0,
    artigosApostados: aposta.size,
    apostasCertas: certas,
    precisaoPct: aposta.size ? r1((certas / aposta.size) * 100) : 0,
    questoesCobertas: cobertas.sort((a, b) => a - b),
  };
}

/** McNemar exato (bicaudal) para dois métodos pareados por questão. b, c = discordâncias. */
export function mcnemarExato(b: number, c: number): number {
  const n = b + c;
  if (n === 0) return 1;
  let cauda = 0;
  let comb = 1; // C(n, 0)
  for (let i = 0; i <= Math.min(b, c); i++) {
    if (i > 0) comb = (comb * (n - i + 1)) / i;
    cauda += comb;
  }
  return r4(Math.min(1, 2 * cauda * 0.5 ** n));
}

export function compararPalpites(a: ResultadoPalpite, b: ResultadoPalpite) {
  const sa = new Set(a.questoesCobertas);
  const sb = new Set(b.questoesCobertas);
  const soA = [...sa].filter((q) => !sb.has(q)).length;
  const soB = [...sb].filter((q) => !sa.has(q)).length;
  return { soA, soB, pValor: mcnemarExato(soA, soB) };
}

/** Fundamentos de um Exame passado a partir das próprias ocorrências (para backtest). */
export function fundamentosDoHistorico(ocorrencias: Ocorrencia[], exame: number): Record<string, string[]> {
  return Object.fromEntries(ocorrencias.filter((o) => o.exame === exame).map((o) => [String(o.questao), [...new Set(o.artigos)]]));
}

export function palpiteMarkdown(p: Palpite): string {
  const porMateria = new Map<string, string[]>();
  for (const a of p.artigos) porMateria.set(a.materia, [...(porMateria.get(a.materia) ?? []), a.chave]);
  return [
    `# Palpite do Mévio — ${p.exameAlvo}º Exame (${p.k} artigos)`,
    "",
    `Método: ${p.metodo}${p.parametros.decaimento !== null ? `, decaimento ${p.parametros.decaimento} por Exame` : ""}${p.parametros.cotaPorMateria ? ", cota por matéria" : ""}. Histórico: ${p.historico.exames[0]}º a ${p.historico.exames.at(-1)}º Exame (${p.historico.questoes} questões).`,
    "",
    "É uma aposta de probabilidade, auditada depois da prova. Não é previsão de questão.",
    "",
    ...[...porMateria.entries()].sort((a, b) => b[1].length - a[1].length || a[0].localeCompare(b[0])).flatMap(([m, cs]) => [`## ${m} (${cs.length})`, cs.join(" · "), ""]),
  ].join("\n");
}
