// Laço de execução comum aos participantes "puros" (cli.ts) e aos sistemas com adaptador próprio
// (ex.: o AMICUS com RAG). Grava uma linha JSONL por resposta e RETOMA de onde parou: no dia da
// prova a janela até o gabarito é curta e uma queda de API não pode obrigar a recomeçar.

import { appendFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname } from "node:path";

import { RespostaGravada } from "./esquemas";
import { interpretar } from "./interpretar";

import type { Prova, Questao } from "./esquemas";

export interface RespostaBruta {
  texto: string;
  tokensEntrada: number;
  tokensSaida: number;
  custoUsd: number | null;
  idProvedor?: string;
  modeloServido?: string;
  fingerprint?: string;
  provedorServido?: string;
  finalizacao?: string;
  tentativasFalhas?: Array<{ erro: string; em: string }>;
}

export type Responder = (q: Questao, rodada: number) => Promise<RespostaBruta>;

export function lerRespostas(arquivo: string): RespostaGravada[] {
  if (!existsSync(arquivo)) return [];
  return readFileSync(arquivo, "utf-8")
    .split("\n")
    .filter((l) => l.trim())
    .map((l, i) => {
      const ok = RespostaGravada.safeParse(JSON.parse(l));
      if (!ok.success) throw new Error(`${arquivo}:${i + 1} fora do formato: ${ok.error.message}`);
      return ok.data;
    });
}

export async function executar(opts: {
  prova: Prova;
  participante: string;
  rodadas: number;
  arquivo: string;
  concorrencia: number;
  responder: Responder;
  /** Limita às N primeiras questões (ensaio). */
  limite?: number;
  aoResponder?: (r: RespostaGravada) => void;
}): Promise<{ novas: number; puladas: number; erros: number }> {
  mkdirSync(dirname(opts.arquivo), { recursive: true });
  // Erro de API não conta como feito: na retomada, tenta de novo.
  const feitas = new Set(
    lerRespostas(opts.arquivo)
      .filter((r) => !r.erro)
      .map((r) => `${r.rodada}:${r.questao}`),
  );
  const questoes = opts.prova.questoes.slice(0, opts.limite ?? opts.prova.questoes.length);
  const fila: Array<{ q: Questao; rodada: number }> = [];
  for (let rodada = 1; rodada <= opts.rodadas; rodada++) {
    for (const q of questoes) if (!feitas.has(`${rodada}:${q.numero}`)) fila.push({ q, rodada });
  }
  const puladas = questoes.length * opts.rodadas - fila.length;
  let novas = 0;
  let erros = 0;

  const trabalhador = async () => {
    for (let item = fila.shift(); item; item = fila.shift()) {
      const t0 = Date.now();
      let linha: RespostaGravada;
      try {
        const bruta = await opts.responder(item.q, item.rodada);
        const i = interpretar(bruta.texto);
        linha = {
          participante: opts.participante,
          rodada: item.rodada,
          questao: item.q.numero,
          ...i,
          bruto: bruta.texto,
          tokensEntrada: bruta.tokensEntrada,
          tokensSaida: bruta.tokensSaida,
          custoUsd: bruta.custoUsd,
          latenciaMs: Date.now() - t0,
          ...(bruta.idProvedor ? { idProvedor: bruta.idProvedor } : {}),
          ...(bruta.modeloServido ? { modeloServido: bruta.modeloServido } : {}),
          ...(bruta.fingerprint ? { fingerprint: bruta.fingerprint } : {}),
          ...(bruta.provedorServido ? { provedorServido: bruta.provedorServido } : {}),
          ...(bruta.finalizacao ? { finalizacao: bruta.finalizacao } : {}),
          ...(bruta.tentativasFalhas?.length ? { tentativasFalhas: bruta.tentativasFalhas } : {}),
          respondidaEm: new Date().toISOString(),
        };
      } catch (e) {
        erros++;
        linha = {
          participante: opts.participante,
          rodada: item.rodada,
          questao: item.q.numero,
          letra: null,
          formatoValido: false,
          confianca: null,
          fundamentos: [],
          justificativa: "",
          bruto: "",
          tokensEntrada: 0,
          tokensSaida: 0,
          custoUsd: 0,
          latenciaMs: Date.now() - t0,
          erro: (e instanceof Error ? e.message : String(e)).slice(0, 300),
          respondidaEm: new Date().toISOString(),
        };
      }
      appendFileSync(opts.arquivo, `${JSON.stringify(linha)}\n`);
      novas++;
      opts.aoResponder?.(linha);
    }
  };
  await Promise.all(Array.from({ length: opts.concorrencia }, trabalhador));
  return { novas, puladas, erros };
}

/**
 * Para o placar: a última linha de cada (rodada, questão). Uma questão que deu erro e depois foi
 * respondida na retomada vale pela resposta; se só houve erro, vale o erro (conta como errada).
 */
export function consolidar(respostas: RespostaGravada[]): RespostaGravada[] {
  const ultima = new Map<string, RespostaGravada>();
  for (const r of respostas) {
    const k = `${r.participante}|${r.rodada}|${r.questao}`;
    const atual = ultima.get(k);
    if (!atual || atual.erro || !r.erro) ultima.set(k, r);
  }
  return [...ultima.values()];
}
