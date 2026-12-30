import assert from "node:assert/strict";
import { mkdtempSync, rmSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { describe, it } from "node:test";

import { consolidar, executar, lerRespostas } from "./execucao";
import { normalizarArtigo, verificarFundamento } from "./fundamentos";
import { jsonCanonico, selarDiretorio } from "./hash";
import { extrairJson, interpretar } from "./interpretar";
import { calcularPlacar, wilson } from "./placar";

import type { Gabarito, Prova, RespostaGravada } from "./esquemas";

const prova: Prova = {
  exame: 99,
  fase: 1,
  aplicadaEm: "2027-01-10",
  caderno: "Tipo 1",
  fonte: "https://example.org/prova.pdf",
  questoes: [1, 2, 3, 4].map((numero) => ({
    numero,
    materia: numero <= 2 ? "Ética" : "Direito Civil",
    enunciado: `Enunciado ${numero}`,
    alternativas: { A: "a", B: "b", C: "c", D: "d" },
  })),
};

const gabarito: Gabarito = {
  exame: 99,
  tipo: "definitivo",
  caderno: "Tipo 1",
  fonte: "https://example.org/gabarito.pdf",
  respostas: { "1": "A", "2": "B", "3": "ANULADA", "4": "D" },
};

function resp(p: Partial<RespostaGravada> & Pick<RespostaGravada, "questao" | "letra">): RespostaGravada {
  return {
    participante: "m",
    rodada: 1,
    formatoValido: true,
    confianca: 80,
    fundamentos: [],
    justificativa: "",
    bruto: "",
    tokensEntrada: 10,
    tokensSaida: 5,
    custoUsd: 0.01,
    latenciaMs: 100,
    respondidaEm: "2027-01-10T12:00:00Z",
    ...p,
  };
}

describe("interpretar", () => {
  it("lê o JSON pedido, inclusive dentro de cerca de código e com chaves em string", () => {
    const t = 'Segue:\n```json\n{"resposta":"b","confianca":"90","fundamentos":[{"norma":"CF","artigo":"5º"}],"justificativa":"Pelo art. 5º {inciso}."}\n```';
    const r = interpretar(t);
    assert.equal(r.letra, "B");
    assert.equal(r.formatoValido, true);
    assert.equal(r.confianca, 90);
    assert.deepEqual(r.fundamentos, [{ norma: "cf", artigo: "5º" }]);
  });

  it("descrição/justificativa longas são cortadas, não reprovam o formato nem descartam fundamentos", () => {
    const longa = "x".repeat(500);
    const r = interpretar(`{"resposta":"A","confianca":99,"fundamentos":[{"norma":"estatuto-oab","artigo":"17","descricao":"${longa}"}],"justificativa":"${"y".repeat(3000)}"}`);
    assert.equal(r.formatoValido, true);
    assert.equal(r.fundamentos[0]?.descricao?.length, 200);
    assert.equal(r.justificativa.length, 2000);
  });

  it("formato inválido: recupera a letra, mas marca formatoValido=false", () => {
    const r = interpretar("A alternativa correta é a C, pelo CC.");
    assert.equal(r.letra, "C");
    assert.equal(r.formatoValido, false);
  });

  it("norma fora da lista invalida o JSON (não entra no placar de fundamentos)", () => {
    const r = interpretar('{"resposta":"A","confianca":50,"fundamentos":[{"norma":"lei-x","artigo":"1"}],"justificativa":""}');
    assert.equal(r.letra, "A");
    assert.equal(r.formatoValido, false);
    assert.deepEqual(r.fundamentos, []);
  });

  it("sem letra legível → null", () => {
    assert.equal(interpretar("Não sei responder.").letra, null);
    assert.equal(extrairJson("{ quebrado"), undefined);
  });
});

describe("fundamentos", () => {
  it("normaliza o número do artigo", () => {
    assert.equal(normalizarArtigo("5º"), "5");
    assert.equal(normalizarArtigo("art. 1.228, § 1º"), "1228");
    assert.equal(normalizarArtigo("215-A"), "215-A");
    assert.equal(normalizarArtigo("Art 3o-b"), "3-B");
    assert.equal(normalizarArtigo("caput"), null);
    // sufixo duplo (CP 359-M-A, gravado "359-MA" no índice) e o de 1 letra intacto
    assert.equal(normalizarArtigo("359-M-A"), "359-MA");
    assert.equal(normalizarArtigo("art. 359-MA"), "359-MA");
    assert.equal(normalizarArtigo("215-A, § 1º"), "215-A");
  });

  it("existe / inexistente / não verificável", () => {
    const indice = { cf: ["5", "37"], cp: ["215-A"] };
    assert.equal(verificarFundamento({ norma: "cf", artigo: "5º" }, indice), "existe");
    assert.equal(verificarFundamento({ norma: "cf", artigo: "251" }, indice), "inexistente");
    assert.equal(verificarFundamento({ norma: "cp", artigo: "215-A" }, indice), "existe");
    assert.equal(verificarFundamento({ norma: "sumula-stj", artigo: "7" }, indice), "nao_verificavel");
    assert.equal(verificarFundamento({ norma: "cc", artigo: "1" }, indice), "nao_verificavel");
    // sem número de artigo não é citação: não conta como inventado
    assert.equal(verificarFundamento({ norma: "cf", artigo: "não aplicável" }, indice), "nao_verificavel");
    assert.equal(verificarFundamento({ norma: "cp", artigo: "0" }, { cp: ["1"] }), "nao_verificavel");
    assert.equal(verificarFundamento({ norma: "cp", artigo: "999" }, { cp: ["1"] }), "inexistente");
  });
});

describe("placar", () => {
  it("credita anulada a todos, calcula média das rodadas, por matéria e inventados", () => {
    const rs = [
      resp({ questao: 1, letra: "A", fundamentos: [{ norma: "cf", artigo: "5" }] }),
      resp({ questao: 2, letra: "C", confianca: 90, fundamentos: [{ norma: "cf", artigo: "999" }] }),
      resp({ questao: 3, letra: "A" }),
      resp({ questao: 4, letra: "D" }),
      resp({ rodada: 2, questao: 1, letra: "A" }),
      resp({ rodada: 2, questao: 2, letra: "B" }),
      resp({ rodada: 2, questao: 3, letra: null, formatoValido: false, confianca: null }),
      resp({ rodada: 2, questao: 4, letra: "A" }),
    ];
    const [p] = calcularPlacar(prova, gabarito, rs, { cf: ["5"] });
    assert.ok(p);
    assert.deepEqual(
      p.rodadas.map((r) => r.nota),
      [3, 3],
    );
    assert.equal(p.notaMedia, 3);
    assert.equal(p.acimaDoCorte, true);
    assert.deepEqual(p.porMateria["Ética"], { acertos: 3, total: 4, pct: 75 });
    assert.deepEqual(p.porMateria["Direito Civil"], { acertos: 1, total: 2, pct: 50 });
    assert.equal(p.fundamentos.inventadoPct, 50);
    assert.equal(p.consistencia, 0.25);
    assert.equal(p.semRespostaPct, 12.5);
    assert.equal(p.custoUsdTotal, 0.08);
  });

  it("IC de Wilson: 75% em 80 questões → [64,5; 83,2]", () => {
    assert.deepEqual(wilson(0.75, 80), [64.5, 83.2]);
    assert.deepEqual(wilson(0, 0), [0, 0]);
  });

  it("recusa gabarito incompleto ou de outro exame", () => {
    assert.throws(() => calcularPlacar(prova, { ...gabarito, exame: 1 }, []), /Gabarito do 1º/);
    assert.throws(() => calcularPlacar(prova, { ...gabarito, respostas: { "1": "A" } }, []), /sem a questão 2/);
  });
});

describe("execução e selo", () => {
  it("retoma sem repetir respostas e refaz só as que deram erro", async () => {
    const dir = mkdtempSync(join(tmpdir(), "bench-"));
    try {
      const arquivo = join(dir, "respostas", "m.jsonl");
      let chamadas = 0;
      let falhar = true;
      const responder = async (q: { numero: number }) => {
        chamadas++;
        if (q.numero === 2 && falhar) throw new Error("HTTP 500");
        return { texto: `{"resposta":"A","confianca":60,"fundamentos":[],"justificativa":"x"}`, tokensEntrada: 1, tokensSaida: 1, custoUsd: null };
      };
      const a = await executar({ prova, participante: "m", rodadas: 1, arquivo, concorrencia: 2, responder });
      assert.deepEqual([a.novas, a.erros], [4, 1]);
      falhar = false;
      chamadas = 0;
      const b = await executar({ prova, participante: "m", rodadas: 1, arquivo, concorrencia: 2, responder });
      assert.deepEqual([b.novas, b.puladas, chamadas], [1, 3, 1]);
      const finais = consolidar(lerRespostas(arquivo));
      assert.equal(finais.length, 4);
      assert.ok(finais.every((r) => !r.erro));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });

  it("selo muda se qualquer resposta mudar; JSON canônico ignora ordem de chaves", () => {
    const dir = mkdtempSync(join(tmpdir(), "selo-"));
    try {
      mkdirSync(join(dir, "respostas"));
      writeFileSync(join(dir, "respostas", "a.jsonl"), "1\n");
      const s1 = selarDiretorio(dir);
      writeFileSync(join(dir, "respostas", "a.jsonl"), "2\n");
      assert.notEqual(selarDiretorio(dir).raiz, s1.raiz);
      assert.equal(jsonCanonico({ b: 1, a: [2, { d: 1, c: 2 }] }), jsonCanonico({ a: [2, { c: 2, d: 1 }], b: 1 }));
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
