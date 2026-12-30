import assert from "node:assert/strict";
import { describe, it } from "node:test";

import { compararPalpites, fundamentosDoHistorico, gerarPalpite, mcnemarExato, pontuarPalpite, repartir } from "./palpite";

import type { Ocorrencia } from "./palpite";

// Civil pesa 2 questões por Exame; Penal, 1. "cc:1" era forte no passado, "cc:2" é forte no recente.
const hist: Ocorrencia[] = [
  { exame: 1, questao: 1, materia: "Civil", artigos: ["cc:1"] },
  { exame: 1, questao: 2, materia: "Civil", artigos: ["cc:1"] },
  { exame: 1, questao: 3, materia: "Penal", artigos: ["cp:121"] },
  { exame: 2, questao: 1, materia: "Civil", artigos: ["cc:1"] },
  { exame: 2, questao: 2, materia: "Civil", artigos: ["cc:3"] },
  { exame: 2, questao: 3, materia: "Penal", artigos: ["cp:155"] },
  { exame: 3, questao: 1, materia: "Civil", artigos: ["cc:2", "cc:2"] },
  { exame: 3, questao: 2, materia: "Civil", artigos: ["cc:2"] },
  { exame: 3, questao: 3, materia: "Penal", artigos: ["cp:155"] },
  { exame: 4, questao: 1, materia: "Civil", artigos: ["cc:2"] },
  { exame: 4, questao: 3, materia: "Penal", artigos: [] },
];

describe("palpite", () => {
  it("frequência pura conta questões (artigo repetido na mesma questão vale 1) e ignora o alvo e o futuro", () => {
    const p = gerarPalpite(hist, { exameAlvo: 4, k: 2, metodo: "frequencia" });
    assert.deepEqual(p.historico.exames, [1, 2, 3]);
    assert.deepEqual(
      p.artigos.map((a) => [a.chave, a.score]),
      [
        ["cc:1", 3],
        ["cc:2", 2],
      ],
    );
  });

  it("Mévio pesa recência e reparte por matéria", () => {
    const p = gerarPalpite(hist, { exameAlvo: 4, k: 3, metodo: "mevio", decaimento: 0.5 });
    // cc:2 = 2 × 0,5^0 = 2; cc:1 = 2 × 0,5^2 + 0,5 = 1; cp:155 = 1 + 0,5 = 1,5. Cota: Civil 2, Penal 1.
    assert.deepEqual(
      p.artigos.map((a) => a.chave),
      ["cc:2", "cp:155", "cc:1"],
    );
    assert.equal(p.parametros.cotaPorMateria, true);
  });

  it("repartir usa maiores restos e fecha o total", () => {
    const r = repartir(new Map([["a", 1], ["b", 1], ["c", 1]]), 10);
    assert.equal([...r.values()].reduce((s, n) => s + n, 0), 10);
    assert.deepEqual([r.get("a"), r.get("b"), r.get("c")], [4, 3, 3]);
  });

  it("pontua cobertura e precisão e compara pareado", () => {
    const fund = { "1": ["cc:2"], "2": ["cc:9"], "3": ["cp:155", "cp:157"], "4": [] };
    const m = pontuarPalpite(gerarPalpite(hist, { exameAlvo: 4, k: 3, metodo: "mevio", decaimento: 0.5 }), fund);
    assert.deepEqual([m.questoesNoEscopo, m.cobertas, m.coberturaPct, m.apostasCertas, m.precisaoPct], [3, 2, 66.7, 2, 66.7]);
    const f = pontuarPalpite(gerarPalpite(hist, { exameAlvo: 4, k: 1, metodo: "frequencia" }), fund);
    assert.equal(f.cobertas, 0);
    assert.deepEqual(compararPalpites(m, f), { soA: 2, soB: 0, pValor: 0.5 });
  });

  it("fundamentos do histórico e McNemar exato", () => {
    assert.deepEqual(fundamentosDoHistorico(hist, 3)["1"], ["cc:2"]);
    assert.equal(mcnemarExato(0, 0), 1);
    assert.equal(mcnemarExato(0, 10), 0.002);
    assert.equal(mcnemarExato(5, 5), 1);
  });

  it("sem histórico anterior → erro claro", () => {
    assert.throws(() => gerarPalpite(hist, { exameAlvo: 1, k: 3, metodo: "mevio" }), /Sem histórico/);
  });
});
