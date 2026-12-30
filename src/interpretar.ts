// Texto do modelo → resposta validada. Regra pura (testável sem API).
// Ordem: JSON no formato pedido (Zod) → letra recuperada por regex (formatoValido=false) → null.

import { LETRAS, SaidaModelo } from "./esquemas";

import type { Fundamento, Letra } from "./esquemas";

export interface Interpretacao {
  letra: Letra | null;
  formatoValido: boolean;
  confianca: number | null;
  fundamentos: Fundamento[];
  justificativa: string;
}

/** Primeiro objeto JSON balanceado do texto (aceita cercas ```json e texto em volta). */
export function extrairJson(texto: string): unknown {
  const inicio = texto.indexOf("{");
  if (inicio < 0) return undefined;
  let nivel = 0;
  let emString = false;
  let escape = false;
  for (let i = inicio; i < texto.length; i++) {
    const c = texto[i];
    if (emString) {
      if (escape) escape = false;
      else if (c === "\\") escape = true;
      else if (c === '"') emString = false;
      continue;
    }
    if (c === '"') emString = true;
    else if (c === "{") nivel++;
    else if (c === "}" && --nivel === 0) {
      try {
        return JSON.parse(texto.slice(inicio, i + 1));
      } catch {
        return undefined;
      }
    }
  }
  return undefined;
}

function letraPorRegex(texto: string): Letra | null {
  const m =
    /"resposta"\s*:\s*"([ABCD])"/i.exec(texto) ??
    // Letra só em MAIÚSCULA: com flag i, o artigo "a" de "é a C" virava a resposta.
    /\b(?:[Rr]esposta|[Aa]lternativa|[Ll]etra)(?:\s+correta)?(?:\s+é)?\s*:?(?:\s+a)?(?:\s+letra)?\s*\(?([ABCD])\)?(?![\wÀ-ÿ])/.exec(texto) ??
    /^\s*\(?([ABCD])\)?\s*$/m.exec(texto);
  const l = m?.[1]?.toUpperCase();
  return l && (LETRAS as readonly string[]).includes(l) ? (l as Letra) : null;
}

export function interpretar(texto: string): Interpretacao {
  const bruto = extrairJson(texto);
  if (bruto && typeof bruto === "object" && "resposta" in bruto) {
    const r = bruto as Record<string, unknown>;
    if (typeof r.resposta === "string") r.resposta = r.resposta.trim().toUpperCase();
    if (typeof r.confianca === "string") r.confianca = Number(r.confianca);
    // Textos livres não pontuam: cortar em vez de reprovar o formato (modelos usam "descricao" para explicar,
    // e reprovar jogaria fora os fundamentos citados, que são a métrica principal).
    if (typeof r.justificativa === "string") r.justificativa = r.justificativa.slice(0, 2000);
    if (Array.isArray(r.fundamentos)) {
      r.fundamentos = r.fundamentos.map((f: unknown) =>
        f && typeof f === "object"
          ? {
              ...(f as Record<string, unknown>),
              norma: String((f as Record<string, unknown>).norma ?? "").toLowerCase(),
              artigo: String((f as Record<string, unknown>).artigo ?? "").slice(0, 40),
              ...(typeof (f as Record<string, unknown>).descricao === "string"
                ? { descricao: ((f as Record<string, unknown>).descricao as string).slice(0, 200) }
                : {}),
            }
          : f,
      );
    }
    const ok = SaidaModelo.safeParse(r);
    if (ok.success) {
      return {
        letra: ok.data.resposta,
        formatoValido: true,
        confianca: ok.data.confianca,
        fundamentos: ok.data.fundamentos,
        justificativa: ok.data.justificativa,
      };
    }
  }
  return { letra: letraPorRegex(texto), formatoValido: false, confianca: null, fundamentos: [], justificativa: "" };
}
