/**
 * Análise de uma rodada do Quaestio (depois do placar): acerto por matéria, questões difíceis (que a maioria
 * dos modelos errou), consistência, calibração por faixa e indicadores de contaminação de um participante
 * suspeito, comparado com os participantes que não podiam conhecer a prova. Só lê arquivos; sem rede.
 *
 * Uso (da raiz):
 *   npx tsx tools/analisar.ts --prova <prova.json> --gabarito <definitivo.json> \
 *     [--preliminar <preliminar.json>] --respostas <dir> --pre-prova id1,id2 [--suspeito id] [--saida <arq.json>]
 */

/* eslint-disable no-console */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Gabarito, Prova } from "../src/esquemas";
import { consolidar, lerRespostas } from "../src/execucao";

import type { RespostaGravada } from "../src/esquemas";

function arg(nome: string): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

const r1 = (x: number) => Math.round(x * 10) / 10;
const pct = (a: number, b: number) => (b ? r1((a / b) * 100) : 0);

export interface Analise {
  porMateria: Record<string, Record<string, { acertos: number; total: number; pct: number }>>;
  dificeis: Array<{
    questao: number;
    materia: string;
    gabarito: string;
    acertosPreProva: string;
    respostas: Record<string, string>;
    trechos: Record<string, string>;
  }>;
  consistencia: Record<string, { questoesInstaveis: number[] }>;
  calibracao: Record<string, Array<{ faixa: string; n: number; confiancaMedia: number; acertoPct: number }>>;
  suspeito?: {
    id: string;
    acertoNasDificeis: string;
    acertoMedioPreProvaNasDificeis: number;
    confiancaMedia: number;
    confiancaMediaPreProva: number;
    respostasConfianca99mais: string;
    respostaNaAnulada?: Record<string, string>;
    observacoes: string[];
  };
}

/** Letra mais votada entre as rodadas (empate: a primeira em ordem alfabética, determinístico). */
function maioria(rs: RespostaGravada[]): string {
  const cont = new Map<string, number>();
  for (const r of rs) cont.set(r.letra ?? "-", (cont.get(r.letra ?? "-") ?? 0) + 1);
  return [...cont.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0] ?? "-";
}

export function analisar(opts: {
  prova: Prova;
  gabarito: Gabarito;
  preliminar?: Gabarito;
  respostas: RespostaGravada[];
  preProva: string[];
  suspeito?: string;
}): Analise {
  const { prova, gabarito } = opts;
  const oficial = (n: number) => gabarito.respostas[String(n)];
  const materia = new Map(prova.questoes.map((q) => [q.numero, q.materia]));
  const participantes = [...new Set(opts.respostas.map((r) => r.participante))].sort();
  const de = (p: string, q?: number) => opts.respostas.filter((r) => r.participante === p && (q === undefined || r.questao === q));
  const validas = prova.questoes.filter((q) => oficial(q.numero) !== "ANULADA").map((q) => q.numero);

  const porMateria: Analise["porMateria"] = {};
  for (const p of participantes) {
    for (const r of de(p)) {
      if (oficial(r.questao) === "ANULADA") continue;
      const m = materia.get(r.questao) ?? "?";
      const e = ((porMateria[m] ??= {})[p] ??= { acertos: 0, total: 0, pct: 0 });
      e.total++;
      if (r.letra === oficial(r.questao)) e.acertos++;
    }
  }
  for (const m of Object.values(porMateria)) for (const e of Object.values(m)) e.pct = pct(e.acertos, e.total);

  // Difícil = a maioria dos participantes pré-prova errou (pela letra da maioria das rodadas).
  const dificeis: Analise["dificeis"] = [];
  for (const q of validas) {
    const respostas: Record<string, string> = {};
    const trechos: Record<string, string> = {};
    for (const p of participantes) {
      const rs = de(p, q);
      respostas[p] = maioria(rs);
      const exemplo = rs.find((r) => r.letra === respostas[p]) ?? rs[0];
      trechos[p] = (exemplo?.justificativa ?? "").slice(0, 280);
    }
    const certosPre = opts.preProva.filter((p) => respostas[p] === oficial(q)).length;
    if (certosPre * 2 < opts.preProva.length || certosPre === 0) {
      dificeis.push({
        questao: q,
        materia: materia.get(q) ?? "?",
        gabarito: String(oficial(q)),
        acertosPreProva: `${certosPre}/${opts.preProva.length}`,
        respostas,
        trechos,
      });
    }
  }

  const consistencia: Analise["consistencia"] = {};
  for (const p of participantes) {
    const instaveis = prova.questoes
      .map((q) => q.numero)
      .filter((q) => new Set(de(p, q).map((r) => r.letra ?? "-")).size > 1);
    consistencia[p] = { questoesInstaveis: instaveis };
  }

  const FAIXAS: Array<[number, number]> = [
    [0, 70],
    [70, 90],
    [90, 98],
    [98, 100.0001],
  ];
  const calibracao: Analise["calibracao"] = {};
  for (const p of participantes) {
    const rs = de(p).filter((r) => r.confianca !== null && r.letra !== null && oficial(r.questao) !== "ANULADA");
    calibracao[p] = FAIXAS.map(([a, b]) => {
      const f = rs.filter((r) => (r.confianca ?? 0) >= a && (r.confianca ?? 0) < b);
      return {
        faixa: `${a}–${Math.min(100, Math.floor(b))}`,
        n: f.length,
        confiancaMedia: f.length ? r1(f.reduce((s, r) => s + (r.confianca ?? 0), 0) / f.length) : 0,
        acertoPct: pct(f.filter((r) => r.letra === oficial(r.questao)).length, f.length),
      };
    }).filter((f) => f.n > 0);
  }

  let suspeito: Analise["suspeito"];
  if (opts.suspeito) {
    const s = opts.suspeito;
    const conf = (ids: string[]) => {
      const rs = ids.flatMap((p) => de(p)).filter((r) => r.confianca !== null);
      return rs.length ? r1(rs.reduce((a, r) => a + (r.confianca ?? 0), 0) / rs.length) : 0;
    };
    const acertoDificeis = (p: string) => dificeis.filter((d) => d.respostas[p] === d.gabarito).length;
    const mediaPre = opts.preProva.length
      ? r1(opts.preProva.reduce((a, p) => a + acertoDificeis(p), 0) / opts.preProva.length)
      : 0;
    const altas = de(s).filter((r) => (r.confianca ?? 0) >= 99).length;
    const anuladas = prova.questoes.filter((q) => oficial(q.numero) === "ANULADA").map((q) => q.numero);
    const respostaNaAnulada: Record<string, string> = {};
    for (const q of anuladas) {
      for (const p of participantes) respostaNaAnulada[`Q${q} ${p}`] = maioria(de(p, q));
      if (opts.preliminar) respostaNaAnulada[`Q${q} gabarito preliminar`] = String(opts.preliminar.respostas[String(q)]);
    }
    suspeito = {
      id: s,
      acertoNasDificeis: `${acertoDificeis(s)}/${dificeis.length}`,
      acertoMedioPreProvaNasDificeis: mediaPre,
      confiancaMedia: conf([s]),
      confiancaMediaPreProva: conf(opts.preProva),
      respostasConfianca99mais: `${altas}/${de(s).length}`,
      respostaNaAnulada,
      observacoes: [
        "Indicadores não provam nem descartam contaminação: um modelo mais forte também acerta as difíceis.",
        "Sinal mais forte de memorização seria repetir o gabarito PRELIMINAR numa questão que mudou no definitivo.",
      ],
    };
  }

  return { porMateria, dificeis, consistencia, calibracao, suspeito };
}

if (require.main === module) {
  const prova = Prova.parse(JSON.parse(readFileSync(arg("prova") ?? "", "utf-8")));
  const gabarito = Gabarito.parse(JSON.parse(readFileSync(arg("gabarito") ?? "", "utf-8")));
  const preliminarArq = arg("preliminar");
  const preliminar = preliminarArq ? Gabarito.parse(JSON.parse(readFileSync(preliminarArq, "utf-8"))) : undefined;
  const dir = arg("respostas") ?? "";
  const respostas = consolidar(
    readdirSync(dir)
      .filter((f) => f.endsWith(".jsonl"))
      .flatMap((f) => lerRespostas(join(dir, f))),
  );
  const a = analisar({
    prova,
    gabarito,
    preliminar,
    respostas,
    preProva: (arg("pre-prova") ?? "").split(",").filter(Boolean),
    suspeito: arg("suspeito"),
  });
  const saida = arg("saida");
  if (saida) writeFileSync(saida, `${JSON.stringify(a, null, 2)}\n`);
  console.log(JSON.stringify({ dificeis: a.dificeis.length, suspeito: a.suspeito }, null, 2));
}
