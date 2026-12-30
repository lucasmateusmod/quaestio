// Checagem DETERMINÍSTICA dos fundamentos: o artigo citado existe na norma? Sem LLM-juiz.
// "Sustenta a resposta" é outra pergunta (auditoria humana por amostra, ver PROTOCOLO.md).
// Índice: { "cf": ["1", "5", "37", "100-A", ...], ... } gerado do texto oficial das leis.

import { NORMAS_VERIFICAVEIS } from "./esquemas";

import type { Fundamento } from "./esquemas";

export type IndiceLeis = Readonly<Record<string, ReadonlyArray<string>>>;
export type StatusFundamento = "existe" | "inexistente" | "nao_verificavel";

/** "5º" → "5"; "1.228" → "1228"; "art. 215-A, § 2º" → "215-A"; "Art 3o-B" → "3-B". null se não há número. */
export function normalizarArtigo(artigo: string): string | null {
  // Sufixo de 1 letra ("215-A") ou DUPLO ("359-M-A" / "359-MA", gravado "MA" no índice da Lei Seca).
  const m = /(\d{1,2}(?:\.\d{3})+|\d+)\s*(?:[º°o](?![a-z]))?\s*(?:-\s*([A-Z])(?:\s*-?\s*([A-Z]))?\b)?/i.exec(artigo);
  if (!m?.[1]) return null;
  const numero = String(Number(m[1].replace(/\./g, "")));
  if (numero === "0") return null; // "0" é marcador de "nenhum", não número de artigo
  if (!m[2]) return numero;
  return `${numero}-${m[2].toUpperCase()}${m[3] ? m[3].toUpperCase() : ""}`;
}

export function verificarFundamento(f: Fundamento, indice: IndiceLeis): StatusFundamento {
  if (!(NORMAS_VERIFICAVEIS as readonly string[]).includes(f.norma)) return "nao_verificavel";
  const artigos = indice[f.norma];
  if (!artigos || artigos.length === 0) return "nao_verificavel";
  const chave = normalizarArtigo(f.artigo);
  // Sem número ("não aplicável", "caput", o nome da lei): não é citação de artigo, então não pode contar como
  // artigo inventado (no piloto do 47º um modelo escreveu "não aplicável" no campo do artigo).
  if (!chave) return "nao_verificavel";
  return artigos.includes(chave) ? "existe" : "inexistente";
}
