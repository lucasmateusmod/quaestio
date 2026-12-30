// Prompt ÚNICO para todos os participantes "puros". Mudou o texto → muda PROMPT_VERSAO, e o hash
// do prompt entra no pré-registro: depois de publicado, não se mexe até o placar sair.

import { NORMAS } from "./esquemas";

import type { Questao } from "./esquemas";

export const PROMPT_VERSAO = "bench-oab-f1-v2";

export const PROMPT_SISTEMA = `Você vai resolver uma questão objetiva da 1ª fase do Exame de Ordem Unificado (OAB), com base no direito brasileiro vigente em 21/09/2026, data de publicação do edital do 48º Exame. Pelo item 3.6.14.4 do edital, legislação que entrou em vigor depois dessa data e alterações posteriores não são cobradas na prova.

Responda SOMENTE com um objeto JSON, sem texto antes ou depois, neste formato:
{
  "resposta": "A" | "B" | "C" | "D",
  "confianca": número de 0 a 100 (probabilidade, na sua avaliação, de a resposta estar certa),
  "fundamentos": [ { "norma": um de ${NORMAS.map((n) => `"${n}"`).join(", ")}, "artigo": "número do artigo ou da súmula", "descricao": "opcional: inciso, parágrafo ou nome da norma quando for \\"outra\\"" } ],
  "justificativa": "até 4 frases"
}

Regras:
- Escolha exatamente uma alternativa.
- Em "fundamentos", liste de 0 a 6 dispositivos que sustentam a resposta. Cite só o que você tem segurança de que existe; se não souber o artigo, deixe a lista vazia.
- Siglas de "norma": cf (Constituição), cc (Código Civil), cpc, cp (Código Penal), cpp, clt, ctn, cdc, estatuto-oab (Lei 8.906/94), ced (Código de Ética e Disciplina da OAB).`;

export function promptQuestao(q: Questao): string {
  return `Questão ${q.numero} (${q.materia})

${q.enunciado}

A) ${q.alternativas.A}
B) ${q.alternativas.B}
C) ${q.alternativas.C}
D) ${q.alternativas.D}`;
}
