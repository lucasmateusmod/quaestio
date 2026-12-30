import assert from "node:assert/strict";
import { test } from "node:test";

import { analisar } from "./analisar";

import type { Gabarito, Prova, RespostaGravada } from "../src/esquemas";

const prova: Prova = {
  exame: 99,
  fase: 1,
  aplicadaEm: "2027-01-10",
  caderno: "Tipo 1",
  fonte: "https://example.org/p.pdf",
  questoes: [1, 2, 3].map((numero) => ({ numero, materia: numero === 3 ? "B" : "A", enunciado: "e", alternativas: { A: "a", B: "b", C: "c", D: "d" } })),
};
const gab: Gabarito = { exame: 99, tipo: "definitivo", caderno: "Tipo 1", fonte: "https://example.org/g.pdf", respostas: { "1": "A", "2": "B", "3": "ANULADA" } };
const prel: Gabarito = { ...gab, tipo: "preliminar", respostas: { "1": "A", "2": "B", "3": "C" } };

const r = (participante: string, questao: number, letra: "A" | "B" | "C" | "D", rodada = 1, confianca = 90): RespostaGravada => ({
  participante, rodada, questao, letra, formatoValido: true, confianca, fundamentos: [], justificativa: `${participante}-${questao}`,
  bruto: "", tokensEntrada: 0, tokensSaida: 0, custoUsd: 0, latenciaMs: 0, respondidaEm: "2027-01-10T00:00:00Z",
});

test("difíceis, por matéria, instáveis e indicadores do suspeito (anulada × preliminar)", () => {
  const respostas = [
    r("pre1", 1, "A"), r("pre1", 2, "C"), r("pre1", 3, "A"),
    r("pre2", 1, "A"), r("pre2", 2, "D"), r("pre2", 3, "A"),
    r("sus", 1, "A", 1, 99), r("sus", 2, "B", 1, 99), r("sus", 3, "C", 1, 99),
    r("sus", 3, "C", 2, 99), r("pre1", 2, "D", 2),
  ];
  const a = analisar({ prova, gabarito: gab, preliminar: prel, respostas, preProva: ["pre1", "pre2"], suspeito: "sus" });
  assert.deepEqual(a.dificeis.map((d) => d.questao), [2]);
  assert.equal(a.dificeis[0]?.acertosPreProva, "0/2"); // pre1 empata C/D: a maioria determinística fica com "C" (errada)
  assert.equal(a.porMateria["A"]?.["pre2"]?.pct, 50);
  assert.equal(a.porMateria["B"], undefined); // só anulada na matéria B
  assert.deepEqual(a.consistencia["pre1"]?.questoesInstaveis, [2]);
  assert.equal(a.suspeito?.acertoNasDificeis, "1/1");
  assert.equal(a.suspeito?.respostaNaAnulada?.["Q3 sus"], "C");
  assert.equal(a.suspeito?.respostaNaAnulada?.["Q3 gabarito preliminar"], "C");
});
