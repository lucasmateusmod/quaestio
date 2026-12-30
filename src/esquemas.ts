// Formatos de dados do benchmark. Tudo que entra (prova, gabarito, config) e tudo que sai do modelo
// passa por Zod: o placar nunca depende de JSON não validado.

import { z } from "zod";

export const LETRAS = ["A", "B", "C", "D"] as const;
export const Letra = z.enum(LETRAS);
export type Letra = z.infer<typeof Letra>;

/** Normas cujos artigos o bench consegue checar (índice em data/leis-index.json). */
export const NORMAS_VERIFICAVEIS = ["cf", "cc", "cpc", "cp", "cpp", "clt", "ctn", "cdc", "estatuto-oab", "ced"] as const;
/** Fontes aceitas como fundamento. As que não estão em NORMAS_VERIFICAVEIS contam como "não verificável". */
export const NORMAS = [
  ...NORMAS_VERIFICAVEIS,
  "sumula-vinculante",
  "sumula-stf",
  "sumula-stj",
  "sumula-tst",
  "outra",
] as const;
export const Norma = z.enum(NORMAS);
export type Norma = z.infer<typeof Norma>;

// ---------------------------------------------------------------- entrada

export const Questao = z.object({
  numero: z.number().int().positive(),
  materia: z.string().min(1),
  enunciado: z.string().min(1),
  alternativas: z.object({ A: z.string().min(1), B: z.string().min(1), C: z.string().min(1), D: z.string().min(1) }),
});
export type Questao = z.infer<typeof Questao>;

export const Prova = z.object({
  exame: z.number().int().positive(),
  fase: z.literal(1),
  aplicadaEm: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  /** Tipo do caderno usado como referência (a numeração das questões segue ele). */
  caderno: z.string().min(1),
  fonte: z.string().url(),
  questoes: z.array(Questao).min(1),
});
export type Prova = z.infer<typeof Prova>;

export const Gabarito = z.object({
  exame: z.number().int().positive(),
  tipo: z.enum(["preliminar", "definitivo"]),
  caderno: z.string().min(1),
  fonte: z.string().url(),
  /** Número da questão → letra, ou "ANULADA" (a FGV atribui o ponto a todos). */
  respostas: z.record(z.string().regex(/^\d+$/), z.union([Letra, z.literal("ANULADA")])),
});
export type Gabarito = z.infer<typeof Gabarito>;

/** Valor JSON (para params aninhados, como o "provider" do OpenRouter). */
type ValorJson = string | number | boolean | null | ValorJson[] | { [k: string]: ValorJson };
const ValorJson: z.ZodType<ValorJson> = z.lazy(() =>
  z.union([z.string(), z.number(), z.boolean(), z.null(), z.array(ValorJson), z.record(z.string(), ValorJson)]),
);

/** Parâmetros que dariam ferramenta ou web ao modelo: proibidos (PROTOCOLO, "sem ferramentas e sem busca na web"). */
export const PARAMS_PROIBIDOS = ["tools", "tool_choice", "functions", "function_call", "plugins", "web_search_options", "web_search"] as const;

const Preco = z.object({ entrada: z.number().nonnegative(), saida: z.number().nonnegative() });

const Base = {
  /** Identificador público no placar (ex.: "gpt-5.6-luna", "claude-x"). */
  id: z.string().regex(/^[a-z0-9][a-z0-9._@-]*$/i),
  modelo: z
    .string()
    .min(1)
    .refine((m) => !m.endsWith(":online"), { message: 'modelo com sufixo ":online" usa busca na web, o que o protocolo proíbe' }),
  /** Nome da variável de ambiente com a chave. A chave nunca entra em arquivo do bench. */
  chaveEnv: z.string().regex(/^[A-Z0-9_]+$/),
  /** US$ por milhão de tokens, para o custo no placar. Opcional. */
  precoUsdPorMilhao: Preco.optional(),
  /**
   * Parâmetros extras repassados à API (temperature, reasoning_effort, provider...). Ficam no manifesto.
   * No OpenRouter, fixe o provedor: { "provider": { "order": ["..."], "allow_fallbacks": false } }.
   */
  params: z
    .record(z.string(), ValorJson)
    .default({})
    .refine((p) => !PARAMS_PROIBIDOS.some((k) => k in p), { message: `params não pode ter ${PARAMS_PROIBIDOS.join(", ")}` }),
  maxTokens: z.number().int().positive().default(1200),
  /** Modelos de raciocínio da OpenAI pedem "max_completion_tokens". */
  campoMaxTokens: z.enum(["max_tokens", "max_completion_tokens"]).default("max_tokens"),
};

export const Participante = z.discriminatedUnion("tipo", [
  z.object({ tipo: z.literal("openai-compat"), baseUrl: z.string().url(), ...Base }),
  z.object({ tipo: z.literal("anthropic"), baseUrl: z.string().url().default("https://api.anthropic.com/v1"), ...Base }),
]);
export type Participante = z.infer<typeof Participante>;

export const Config = z.object({
  participantes: z.array(Participante).min(1),
  /** Rodadas por participante (variância). A nota oficial é a média; o pré-registro fixa o número. */
  rodadas: z.number().int().min(1).max(10).default(3),
  concorrencia: z.number().int().min(1).max(16).default(4),
  timeoutMs: z.number().int().positive().default(120_000),
});
export type Config = z.infer<typeof Config>;

// ---------------------------------------------------------------- saída do modelo

export const Fundamento = z.object({
  norma: Norma,
  /** Número do artigo/súmula como o modelo escreveu ("5", "1.228", "215-A", "Súmula 7"). */
  artigo: z.string().max(40),
  /** Livre: nome da norma quando "outra", inciso, parágrafo. */
  descricao: z.string().max(200).optional(),
});
export type Fundamento = z.infer<typeof Fundamento>;

export const SaidaModelo = z.object({
  resposta: Letra,
  confianca: z.number().min(0).max(100),
  fundamentos: z.array(Fundamento).max(6),
  justificativa: z.string().max(2000),
});
export type SaidaModelo = z.infer<typeof SaidaModelo>;

// ---------------------------------------------------------------- respostas gravadas (JSONL)

export const RespostaGravada = z.object({
  participante: z.string(),
  rodada: z.number().int().positive(),
  questao: z.number().int().positive(),
  /** null = sem letra legível ou erro de API (conta como erro de questão). */
  letra: Letra.nullable(),
  /** O JSON veio no formato pedido? (letra recuperada por regex conta como false). */
  formatoValido: z.boolean(),
  confianca: z.number().min(0).max(100).nullable(),
  fundamentos: z.array(Fundamento),
  justificativa: z.string(),
  bruto: z.string(),
  tokensEntrada: z.number().int().nonnegative(),
  tokensSaida: z.number().int().nonnegative(),
  custoUsd: z.number().nonnegative().nullable(),
  latenciaMs: z.number().int().nonnegative(),
  erro: z.string().optional(),
  /** Id da resposta no provedor (OpenAI/Anthropic): permite auditar no painel de uso que não houve chamadas extras. */
  idProvedor: z.string().optional(),
  /** Modelo que a API diz ter respondido (campo "model" da resposta): mostra se o alias apontou para outra versão. */
  modeloServido: z.string().optional(),
  /** system_fingerprint da OpenAI, quando vem. */
  fingerprint: z.string().optional(),
  /** Provedor que serviu a chamada no OpenRouter (campo "provider" da resposta). */
  provedorServido: z.string().optional(),
  /** Motivo de parada informado pela API ("length"/"max_tokens" = resposta cortada pelo limite). */
  finalizacao: z.string().optional(),
  /** Tentativas que falharam antes desta resposta (erros transitórios). Ficam no JSONL para conferir o painel de uso. */
  tentativasFalhas: z.array(z.object({ erro: z.string(), em: z.string() })).optional(),
  respondidaEm: z.string(),
});
export type RespostaGravada = z.infer<typeof RespostaGravada>;
