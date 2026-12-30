// Chamada aos participantes com fetch puro (sem SDK): API compatível com OpenAI (OpenAI, OpenRouter,
// Maritaca, Groq, vLLM, Gemini via endpoint compatível) e a API da Anthropic. Sem ferramentas e sem
// busca na web: o modelo responde só com o que sabe (ou com o contexto que o próprio sistema monta).

import { z } from "zod";

import type { Participante } from "./esquemas";

export interface Chamada {
  texto: string;
  tokensEntrada: number;
  tokensSaida: number;
  idProvedor?: string;
  modeloServido?: string;
  fingerprint?: string;
  provedorServido?: string;
  /** Por que o modelo parou: "stop"/"end_turn" = terminou; "length"/"max_tokens" = cortado pelo limite de tokens. */
  finalizacao?: string;
}

const RespostaOpenAI = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  system_fingerprint: z.string().nullable().optional(),
  /** OpenRouter: qual provedor serviu a chamada. */
  provider: z.string().optional(),
  choices: z
    .array(z.object({ message: z.object({ content: z.string().nullable() }), finish_reason: z.string().nullable().optional() }))
    .min(1),
  usage: z.object({ prompt_tokens: z.number(), completion_tokens: z.number() }).partial().optional(),
});

const RespostaAnthropic = z.object({
  id: z.string().optional(),
  model: z.string().optional(),
  content: z.array(z.object({ type: z.string(), text: z.string().optional() })),
  stop_reason: z.string().nullable().optional(),
  usage: z.object({ input_tokens: z.number(), output_tokens: z.number() }).partial().optional(),
});

export class ErroTransitorio extends Error {}

async function post(url: string, headers: Record<string, string>, corpo: unknown, timeoutMs: number): Promise<unknown> {
  let res: Response;
  try {
    res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json", ...headers },
      body: JSON.stringify(corpo),
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch (e) {
    throw new ErroTransitorio(`rede/timeout: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (res.status === 408 || res.status === 409 || res.status === 429 || res.status >= 500) {
    throw new ErroTransitorio(`HTTP ${res.status}`);
  }
  if (!res.ok) throw new Error(`HTTP ${res.status}: ${(await res.text()).slice(0, 300)}`);
  return res.json();
}

function chave(p: Participante): string {
  const k = process.env[p.chaveEnv];
  if (!k) throw new Error(`Defina ${p.chaveEnv} no ambiente para o participante ${p.id}`);
  return k;
}

export async function chamar(p: Participante, sistema: string, usuario: string, timeoutMs: number): Promise<Chamada> {
  if (p.tipo === "anthropic") {
    const json = RespostaAnthropic.parse(
      await post(
        `${p.baseUrl.replace(/\/$/, "")}/messages`,
        { "x-api-key": chave(p), "anthropic-version": "2023-06-01" },
        { model: p.modelo, max_tokens: p.maxTokens, system: sistema, messages: [{ role: "user", content: usuario }], ...p.params },
        timeoutMs,
      ),
    );
    return {
      texto: json.content.map((c) => (c.type === "text" ? (c.text ?? "") : "")).join(""),
      tokensEntrada: json.usage?.input_tokens ?? 0,
      tokensSaida: json.usage?.output_tokens ?? 0,
      idProvedor: json.id,
      modeloServido: json.model,
      finalizacao: json.stop_reason ?? undefined,
    };
  }
  const json = RespostaOpenAI.parse(
    await post(
      `${p.baseUrl.replace(/\/$/, "")}/chat/completions`,
      { authorization: `Bearer ${chave(p)}` },
      {
        model: p.modelo,
        [p.campoMaxTokens]: p.maxTokens,
        messages: [
          { role: "system", content: sistema },
          { role: "user", content: usuario },
        ],
        ...p.params,
      },
      timeoutMs,
    ),
  );
  return {
    texto: json.choices[0]?.message.content ?? "",
    tokensEntrada: json.usage?.prompt_tokens ?? 0,
    tokensSaida: json.usage?.completion_tokens ?? 0,
    idProvedor: json.id,
    modeloServido: json.model,
    fingerprint: json.system_fingerprint ?? undefined,
    provedorServido: json.provider,
    finalizacao: json.choices[0]?.finish_reason ?? undefined,
  };
}

/**
 * Tenta de novo só em erro transitório (429/5xx/timeout), com espera exponencial. Cada falha vai para `falhas`
 * (gravadas no JSONL), para que o número de chamadas no painel do provedor possa ser conferido.
 */
export async function comRetentativa<T>(
  fn: () => Promise<T>,
  tentativas = 5,
  baseMs = 2000,
  falhas?: Array<{ erro: string; em: string }>,
): Promise<T> {
  for (let i = 0; ; i++) {
    try {
      return await fn();
    } catch (e) {
      if (!(e instanceof ErroTransitorio) || i >= tentativas - 1) throw e;
      falhas?.push({ erro: e.message.slice(0, 200), em: new Date().toISOString() });
      await new Promise((r) => setTimeout(r, baseMs * 2 ** i));
    }
  }
}

export function custoUsd(p: Participante, tokensEntrada: number, tokensSaida: number): number | null {
  if (!p.precoUsdPorMilhao) return null;
  return (tokensEntrada * p.precoUsdPorMilhao.entrada + tokensSaida * p.precoUsdPorMilhao.saida) / 1_000_000;
}
