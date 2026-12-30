import assert from "node:assert/strict";
import { test } from "node:test";

import { comparar, fisherExato, letraDaMaioria, sortearAuditoria } from "./comparar";

import type { Gabarito, RespostaGravada } from "./esquemas";

const resp = (participante: string, rodada: number, questao: number, letra: "A" | "B" | null, artigo?: string): RespostaGravada => ({
  participante,
  rodada,
  questao,
  letra,
  formatoValido: true,
  confianca: 80,
  fundamentos: artigo ? [{ norma: "cf", artigo }] : [],
  justificativa: "",
  bruto: "",
  tokensEntrada: 0,
  tokensSaida: 0,
  custoUsd: 0,
  latenciaMs: 0,
  respondidaEm: "2027-01-10T22:00:00Z",
});

const gab: Gabarito = { exame: 99, tipo: "preliminar", caderno: "1", fonte: "https://exemplo.org", respostas: { "1": "A", "2": "A", "3": "ANULADA" } };

test("maioria estrita das rodadas", () => {
  assert.equal(letraDaMaioria(["A", "A", "B"]), "A");
  assert.equal(letraDaMaioria(["A", "B", null]), null);
  assert.equal(letraDaMaioria(["B"]), "B");
});

test("Fisher exato confere com valores conhecidos", () => {
  assert.equal(fisherExato(1, 9, 11, 3), 0.0028);
  assert.equal(fisherExato(0, 10, 0, 10), 1);
});

test("H3 pareia por questão válida, ignora anulada; H2 descritiva com 0×0", () => {
  const rs = [
    ...[1, 2, 3].flatMap((r) => [resp("caio", r, 1, "A", "5"), resp("caio", r, 2, "A", "5"), resp("caio", r, 3, "B")]),
    ...[1, 2, 3].flatMap((r) => [resp("puro", r, 1, "A", "5"), resp("puro", r, 2, r === 1 ? "A" : "B", "5"), resp("puro", r, 3, "A")]),
  ];
  const c = comparar(rs, gab, "caio", "puro", { cf: ["5"] });
  assert.equal(c.h3.primaria.questoes, 2);
  assert.deepEqual([c.h3.primaria.soA, c.h3.primaria.soB, c.h3.primaria.sentido], [1, 0, "A melhor"]);
  assert.deepEqual([c.h3.secundaria.soA, c.h3.secundaria.soB], [0, 0]);
  assert.match(c.h2.conclusao, /Descritivo: nenhum/);
});

test("H2 conta o mesmo artigo inventado uma vez por questão, mesmo repetido nas 3 rodadas", () => {
  const rs = [
    ...[1, 2, 3].flatMap((r) => [resp("caio", r, 1, "A", "5"), resp("caio", r, 2, "A", "5")]),
    ...[1, 2, 3].flatMap((r) => [resp("puro", r, 1, "A", "999"), resp("puro", r, 2, "A", "5")]),
  ];
  const c = comparar(rs, gab, "caio", "puro", { cf: ["5"] });
  assert.deepEqual(c.h2.b, { verificaveis: 2, inexistentes: 1 });
  assert.deepEqual(c.h2.a, { verificaveis: 2, inexistentes: 0 });
});

test("sorteio da auditoria é determinístico e depende da semente", () => {
  const rs = Array.from({ length: 80 }, (_, i) => resp("x", 1, i + 1, "A", "5"));
  const a = sortearAuditoria(rs, "abc", 20);
  assert.deepEqual(a, sortearAuditoria(rs, "abc", 20));
  assert.equal(a.x?.length, 20);
  assert.notDeepEqual(a, sortearAuditoria(rs, "abd", 20));
});
