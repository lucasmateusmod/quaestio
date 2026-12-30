// Caio contra o modelo puro com o mesmo modelo base no pré-registro do 48º: H3 é teste confirmatório; H2 é descritiva
// (medida e publicada com o p de Fisher como informação, sem confirmar nem refutar nada).
// Regra pura, sem rede: recebe respostas consolidadas, gabarito e índice de leis.
//
// H3 (acerto): McNemar exato BICAUDAL pareado por questão, só nas questões VÁLIDAS (anuladas fora, porque valem
//   para todos). Análise primária: a letra da MAIORIA das rodadas (2 de 3; sem maioria conta como errada).
//   Secundária: a rodada 1. O sentido (quem ganhou) é relatado ao lado do p.
// H2 (artigo inexistente, descritiva): taxa sobre os ARTIGOS DISTINTOS citados por questão (a mesma citação repetida
//   nas 3 rodadas conta uma vez), inexistentes × existentes, Caio × puro, com o p do exato de Fisher bicaudal.
//   Todo "inexistente" é conferido à mão no texto oficial antes do placar final.
// Sorteio da auditoria humana: semente = hash-raiz do selo + semente pública externa, escolhida depois do selo.

import { normalizarArtigo, verificarFundamento } from "./fundamentos";
import { mcnemarExato } from "./palpite";
import { sha256 } from "./hash";

import type { IndiceLeis } from "./fundamentos";
import type { Gabarito, Letra, RespostaGravada } from "./esquemas";

const r4 = (x: number) => Math.round(x * 10_000) / 10_000;

/** Letra que aparece na maioria estrita das rodadas; null se não há maioria. */
export function letraDaMaioria(letras: Array<Letra | null>): Letra | null {
  const conta = new Map<Letra, number>();
  for (const l of letras) if (l) conta.set(l, (conta.get(l) ?? 0) + 1);
  for (const [l, n] of conta) if (n * 2 > letras.length) return l;
  return null;
}

export interface Pareado {
  questoes: number;
  ambosAcertam: number;
  ambosErram: number;
  /** Só A acerta. */
  soA: number;
  /** Só B acerta. */
  soB: number;
  pValor: number;
  sentido: "A melhor" | "B melhor" | "empate";
}

function pareado(certoA: Map<number, boolean>, certoB: Map<number, boolean>, questoes: number[]): Pareado {
  let ambosAcertam = 0;
  let ambosErram = 0;
  let soA = 0;
  let soB = 0;
  for (const q of questoes) {
    const a = certoA.get(q) ?? false;
    const b = certoB.get(q) ?? false;
    if (a && b) ambosAcertam++;
    else if (!a && !b) ambosErram++;
    else if (a) soA++;
    else soB++;
  }
  return {
    questoes: questoes.length,
    ambosAcertam,
    ambosErram,
    soA,
    soB,
    pValor: mcnemarExato(soA, soB),
    sentido: soA > soB ? "A melhor" : soB > soA ? "B melhor" : "empate",
  };
}

/** Exato de Fisher bicaudal para a tabela [[a, b], [c, d]] (soma das tabelas com probabilidade ≤ a observada). */
export function fisherExato(a: number, b: number, c: number, d: number): number {
  const lf = (n: number) => {
    let s = 0;
    for (let i = 2; i <= n; i++) s += Math.log(i);
    return s;
  };
  const r1 = a + b;
  const r2 = c + d;
  const c1 = a + c;
  const n = r1 + r2;
  const base = lf(r1) + lf(r2) + lf(c1) + lf(n - c1) - lf(n);
  const prob = (x: number) => Math.exp(base - lf(x) - lf(r1 - x) - lf(c1 - x) - lf(r2 - c1 + x));
  const obs = prob(a);
  let p = 0;
  for (let x = Math.max(0, c1 - r2); x <= Math.min(r1, c1); x++) {
    const px = prob(x);
    if (px <= obs * (1 + 1e-9)) p += px;
  }
  return r4(Math.min(1, p));
}

export interface ResultadoComparacao {
  a: string;
  b: string;
  h3: { primaria: Pareado & { analise: "maioria das rodadas" }; secundaria: Pareado & { analise: "rodada 1" } };
  h2: {
    a: { verificaveis: number; inexistentes: number };
    b: { verificaveis: number; inexistentes: number };
    pValor: number;
    conclusao: string;
  };
}

export function comparar(
  respostas: RespostaGravada[],
  gabarito: Gabarito,
  a: string,
  b: string,
  indice: IndiceLeis,
  _alfa = 0.05,
): ResultadoComparacao {
  const validas = Object.entries(gabarito.respostas)
    .filter(([, v]) => v !== "ANULADA")
    .map(([q]) => Number(q))
    .sort((x, y) => x - y);
  const de = (p: string) => respostas.filter((r) => r.participante === p);
  const ra = de(a);
  const rb = de(b);
  if (ra.length === 0 || rb.length === 0) throw new Error(`Sem respostas de ${ra.length === 0 ? a : b}`);
  const certo = (q: number, l: Letra | null) => l !== null && l === gabarito.respostas[String(q)];

  const maioria = (rs: RespostaGravada[]) =>
    new Map(validas.map((q) => [q, certo(q, letraDaMaioria(rs.filter((r) => r.questao === q).map((r) => r.letra)))]));
  const rodada1 = (rs: RespostaGravada[]) =>
    new Map(validas.map((q) => [q, certo(q, rs.find((r) => r.questao === q && r.rodada === 1)?.letra ?? null)]));

  // Unidade: (questão, norma, artigo) distinto. Repetir a mesma citação nas 3 rodadas não multiplica o peso.
  const fund = (rs: RespostaGravada[]) => {
    const vistos = new Map<string, ReturnType<typeof verificarFundamento>>();
    for (const r of rs) {
      for (const f of r.fundamentos) {
        const st = verificarFundamento(f, indice);
        if (st === "nao_verificavel") continue;
        vistos.set(`${r.questao}|${f.norma}|${normalizarArtigo(f.artigo) ?? f.artigo}`, st);
      }
    }
    const st = [...vistos.values()];
    return { verificaveis: st.length, inexistentes: st.filter((s) => s === "inexistente").length };
  };
  const fa = fund(ra);
  const fb = fund(rb);
  const pH2 = fisherExato(fa.inexistentes, fa.verificaveis - fa.inexistentes, fb.inexistentes, fb.verificaveis - fb.inexistentes);
  const taxa = (f: { verificaveis: number; inexistentes: number }) => (f.verificaveis ? f.inexistentes / f.verificaveis : 0);
  const pct = (f: { verificaveis: number; inexistentes: number }) => `${(100 * taxa(f)).toFixed(1)}%`;
  const conclusao =
    fa.inexistentes === 0 && fb.inexistentes === 0
      ? "Descritivo: nenhum dos dois citou artigo inexistente"
      : `Descritivo: ${a} ${pct(fa)}, ${b} ${pct(fb)} de artigos inexistentes (Fisher bicaudal p = ${pH2}, informativo; H2 não tem teste confirmatório)`;

  return {
    a,
    b,
    h3: {
      primaria: { analise: "maioria das rodadas", ...pareado(maioria(ra), maioria(rb), validas) },
      secundaria: { analise: "rodada 1", ...pareado(rodada1(ra), rodada1(rb), validas) },
    },
    h2: { a: fa, b: fb, pValor: pH2, conclusao },
  };
}

/** PRNG determinístico (mulberry32) a partir de uma semente em texto. */
function gerador(semente: string): () => number {
  let s = Number.parseInt(sha256(semente).slice(0, 8), 16) >>> 0;
  return () => {
    s = (s + 0x6d2b79f5) >>> 0;
    let t = s;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4_294_967_296;
  };
}

/**
 * Amostra da auditoria humana: n respostas da rodada 1 por participante, com fundamento citado, sorteadas
 * com a semente dada (no 48º, o hash-raiz do selo). Mesma semente, mesma amostra, para qualquer pessoa.
 */
export function sortearAuditoria(respostas: RespostaGravada[], semente: string, n = 20): Record<string, number[]> {
  const participantes = [...new Set(respostas.map((r) => r.participante))].sort();
  return Object.fromEntries(
    participantes.map((p) => {
      const rand = gerador(`${semente}:${p}`);
      const pool = respostas
        .filter((r) => r.participante === p && r.rodada === 1 && r.fundamentos.length > 0)
        .map((r) => r.questao)
        .sort((x, y) => x - y);
      for (let i = pool.length - 1; i > 0; i--) {
        const j = Math.floor(rand() * (i + 1));
        [pool[i], pool[j]] = [pool[j] as number, pool[i] as number];
      }
      return [p, pool.slice(0, n).sort((x, y) => x - y)];
    }),
  );
}
