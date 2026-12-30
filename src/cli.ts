/**
 * Quaestio — bench prospectivo da 1ª fase da OAB. Protocolo completo em docs/bench/PROTOCOLO.md.
 *
 *   preregistrar --config c.json --saida dir           antes da prova: congela código, prompt, participantes
 *                                                      e os anexos já na pasta (palpites, retrato do corpus)
 *   responder    --prova p.json --config c.json --saida dir [--so id,id] [--limite n] [--paralelo n]
 *   selar        --prova p.json --saida dir            hash da prova + respostas (publicar antes de qualquer placar)
 *   verificar    --saida dir                           recalcula o selo e confere
 *   conferir-codigo --preregistro arq                   recalcula o hash do código e confere com o pré-registro
 *   pontuar      --prova p.json --gabarito g.json --saida dir --leis leis-index.json [--preregistro pr.json]
 *   comparar     --gabarito g.json --saida dir --a caio --b gpt-5.6-luna --leis l.json [--preregistro pr.json]
 *                                                      H3 e H2 descritiva (Caio × puro, mesmo modelo base)
 *   sortear-auditoria --saida dir --semente s [--n 20] amostra da auditoria humana; semente pública escolhida depois
 *                                                      do selo (hash do 1º bloco do Bitcoin após a publicação do selo)
 *   resumir --saida dir                                    respostas sem letra, fora do formato, cortadas, tokens e custo por participante
 *   testar-modelos --config c.json [--so id,id] [--saida arq.json]  uma chamada por participante (centavos): confere chave, formato,
 *                                                      modelo servido e provedor. Nunca imprime a chave.
 *
 * Mévio, o palpiteiro (artigos que vão fundamentar a prova):
 *   palpitar        --ocorrencias o.json --exame N --saida dir [--k 100] [--decaimento 0.85]
 *   backtest        --ocorrencias o.json --exames 44,45,46 [--k 100] [--decaimentos 0.7,0.85,1]
 *   pontuar-palpite --palpites dir --fundamentos f.json
 *
 * Rodar da raiz do repositório: npx tsx src/cli.ts <comando> ...  (chaves de API só por variável de ambiente)
 */

/* eslint-disable no-console */
import { execFileSync } from "node:child_process";
import { existsSync, readFileSync, readdirSync, writeFileSync, mkdirSync } from "node:fs";
import { join } from "node:path";

import { Config, Gabarito, Prova, RespostaGravada } from "./esquemas";
import { comparar as compararCaioPuro, sortearAuditoria } from "./comparar";
import { consolidar, executar, lerRespostas } from "./execucao";
import { jsonCanonico, selarDiretorio, sha256 } from "./hash";
import { interpretar } from "./interpretar";
import { chamar, comRetentativa, custoUsd } from "./participantes";
import { calcularPlacar, placarMarkdown } from "./placar";
import {
  FundamentosGabarito,
  Ocorrencias,
  compararPalpites,
  fundamentosDoHistorico,
  gerarPalpite,
  palpiteMarkdown,
  pontuarPalpite,
} from "./palpite";
import { PROMPT_SISTEMA, PROMPT_VERSAO, promptQuestao } from "./prompt";

import type { Palpite } from "./palpite";

import type { IndiceLeis } from "./fundamentos";
import type { z } from "zod";

export const BENCH_VERSAO = "0.1.2";

function arg(nome: string, obrigatorio: true): string;
function arg(nome: string, obrigatorio?: false): string | undefined;
function arg(nome: string, obrigatorio = false): string | undefined {
  const i = process.argv.indexOf(`--${nome}`);
  const v = i >= 0 ? process.argv[i + 1] : undefined;
  if (obrigatorio && !v) throw new Error(`Falta --${nome}`);
  return v;
}

function lerJson<T extends z.ZodTypeAny>(esquema: T, caminho: string): z.infer<T> {
  const ok = esquema.safeParse(JSON.parse(readFileSync(caminho, "utf-8")));
  if (!ok.success) throw new Error(`${caminho} fora do formato:\n${ok.error.message}`);
  return ok.data;
}

function commitAtual(): string | null {
  try {
    const git = (args: string[]) =>
      execFileSync("git", args, { cwd: __dirname, encoding: "utf-8", stdio: ["ignore", "pipe", "ignore"] }).trim();
    const sujo = git(["status", "--porcelain", "--", ".."]);
    const head = git(["rev-parse", "HEAD"]);
    return sujo ? `${head}+alteracoes-locais` : head;
  } catch {
    return null;
  }
}

const SELO = "selo.json";
const RAIZ_REPO = join(__dirname, "..");

/**
 * Código coberto pelo hash do pré-registro: src/ e tools/ (sem testes e fixtures) e os arquivos que fixam as
 * dependências. Mesmo formato do selo (linhas "hash  caminho", ordenadas).
 */
function selarCodigo() {
  const pasta = (nome: string) =>
    selarDiretorio(join(RAIZ_REPO, nome), (p) => p.endsWith(".test.ts") || p.startsWith("fixtures/")).arquivos.map((a) => ({
      caminho: `${nome}/${a.caminho}`,
      sha256: a.sha256,
    }));
  // Entram também o protocolo e o texto do pré-registro: são eles que trazem as hipóteses e as regras.
  const soltos = ["package.json", "package-lock.json", "tsconfig.json", "PROTOCOLO.md", "preregistro/48/PREREGISTRO.md"]
    .filter((f) => existsSync(join(RAIZ_REPO, f)))
    .map((caminho) => ({ caminho, sha256: sha256(readFileSync(join(RAIZ_REPO, caminho))) }));
  const arquivos = [...pasta("src"), ...pasta("tools"), ...soltos].sort((a, b) => a.caminho.localeCompare(b.caminho));
  return { arquivos, raiz: sha256(arquivos.map((a) => `${a.sha256}  ${a.caminho}`).join("\n")) };
}

interface PreRegistroLido {
  configSha256: string;
  anexos: Array<{ caminho: string; sha256: string }>;
}

/** Confere um arquivo contra o anexo de mesmo nome no pré-registro. Recusa se não bater. */
function conferirAnexo(preregistro: string | undefined, arquivo: string, nomeAnexo: string) {
  if (!preregistro) {
    console.warn(`⚠ Sem --preregistro: ${nomeAnexo} não foi conferido contra o pré-registro.`);
    return;
  }
  const pr = JSON.parse(readFileSync(preregistro, "utf-8")) as PreRegistroLido;
  const anexo = pr.anexos.find((a) => a.caminho === nomeAnexo);
  if (!anexo) throw new Error(`${nomeAnexo} não está entre os anexos do pré-registro`);
  const atual = sha256(readFileSync(arquivo));
  if (atual !== anexo.sha256) throw new Error(`${arquivo} difere do ${nomeAnexo} pré-registrado (${atual} ≠ ${anexo.sha256})`);
}
/** O selo cobre o que existia antes do placar: ele mesmo e os placares (gerados depois) ficam de fora. */
const foraDoSelo = (p: string) => p === SELO || (p.split("/").pop() ?? "").startsWith("placar-");

function preregistrar() {
  const config = lerJson(Config, arg("config", true));
  const saida = arg("saida", true);
  mkdirSync(saida, { recursive: true });
  const codigo = selarCodigo();
  const registro = {
    benchVersao: BENCH_VERSAO,
    promptVersao: PROMPT_VERSAO,
    promptSha256: sha256(PROMPT_SISTEMA),
    codigoSha256: codigo.raiz,
    codigoArquivos: codigo.arquivos,
    gitCommit: commitAtual(),
    nodeVersao: process.version,
    configSha256: sha256(jsonCanonico(config)),
    config,
    // Tudo o que já está na pasta (palpites do Mévio, retrato do corpus do Caio) entra no hash.
    anexos: selarDiretorio(saida, (p) => p === "preregistro.json").arquivos,
    regras: {
      nota: "acertos nas válidas + anuladas (creditadas a todos), média das rodadas",
      notaDeCorte: "50% das questões",
      gabarito: "definitivo da FGV; placar com o preliminar é marcado como provisório",
    },
    criadoEm: new Date().toISOString(),
  };
  const arquivo = join(saida, "preregistro.json");
  writeFileSync(arquivo, `${JSON.stringify(registro, null, 2)}\n`);
  const hash = sha256(readFileSync(arquivo));
  console.log(`Pré-registro: ${arquivo}\nsha256: ${hash}`);
  if (registro.gitCommit?.includes("alteracoes-locais")) {
    console.warn("⚠ Há alterações não commitadas no bench: faça commit antes de publicar o pré-registro.");
  }
}

async function responder() {
  const prova = lerJson(Prova, arg("prova", true));
  const config = lerJson(Config, arg("config", true));
  const saida = arg("saida", true);
  const so = arg("so")?.split(",");
  const limite = arg("limite") ? Number(arg("limite")) : undefined;
  // --rodadas N: só para testes (o dia da prova usa as rodadas da config, conferida pelo --preregistro).
  const rodadas = arg("rodadas") ? Number(arg("rodadas")) : config.rodadas;
  const pr = arg("preregistro");
  if (pr) {
    const gravado = (JSON.parse(readFileSync(pr, "utf-8")) as PreRegistroLido).configSha256;
    if (gravado !== sha256(jsonCanonico(config))) throw new Error("A config difere da pré-registrada: não rode com ela.");
  } else {
    console.warn("⚠ Sem --preregistro: a config não foi conferida contra o pré-registro.");
  }
  if (pr && rodadas !== config.rodadas) throw new Error("--rodadas não vale junto com --preregistro");
  const participantes = config.participantes.filter((p) => !so || so.includes(p.id));
  if (participantes.length === 0) throw new Error("Nenhum participante selecionado");
  // --paralelo N: N participantes ao mesmo tempo (cada um com a sua concorrência). No dia da prova a janela
  // é de 60 min (Plano B) e os participantes são independentes: em série, 14 participantes não cabem.
  const paralelo = Math.max(1, Math.min(16, Number(arg("paralelo") ?? 1)));
  const t0 = Date.now();

  const rodarUm = async (p: (typeof participantes)[number]) => {
    const inicio = Date.now();
    if (paralelo === 1) process.stdout.write(`\n${p.id} (${p.modelo}, ${rodadas} rodada(s)): `);
    const r = await executar({
      prova,
      participante: p.id,
      rodadas,
      arquivo: join(saida, "respostas", `${p.id}.jsonl`),
      concorrencia: config.concorrencia,
      limite,
      responder: async (q) => {
        const falhas: Array<{ erro: string; em: string }> = [];
        const c = await comRetentativa(() => chamar(p, PROMPT_SISTEMA, promptQuestao(q), config.timeoutMs), 5, 2000, falhas);
        return { ...c, custoUsd: custoUsd(p, c.tokensEntrada, c.tokensSaida), tentativasFalhas: falhas };
      },
      aoResponder: (l) => {
        if (paralelo === 1) process.stdout.write(l.erro ? "!" : l.letra ? "." : "?");
      },
    });
    const min = ((Date.now() - inicio) / 60_000).toFixed(1);
    process.stdout.write(`${paralelo === 1 ? "\n  " : `${p.id}: `}${r.novas} novas, ${r.puladas} já feitas, ${r.erros} erros (${min} min)\n`);
  };

  const fila = [...participantes];
  await Promise.all(
    Array.from({ length: Math.min(paralelo, fila.length) }, async () => {
      for (let p = fila.shift(); p; p = fila.shift()) await rodarUm(p);
    }),
  );
  console.log(
    `\nRespostas em ${join(saida, "respostas")} (${((Date.now() - t0) / 60_000).toFixed(1)} min no total). Próximo passo: selar.`,
  );
}

function selar() {
  const saida = arg("saida", true);
  // A prova entra no selo: o hash prova QUAL texto os modelos receberam.
  const prova = lerJson(Prova, arg("prova", true));
  writeFileSync(join(saida, "prova.json"), `${JSON.stringify(prova, null, 2)}\n`);
  const selo = selarDiretorio(saida, foraDoSelo);
  const conteudo = { benchVersao: BENCH_VERSAO, seladoEm: new Date().toISOString(), ...selo };
  writeFileSync(join(saida, SELO), `${JSON.stringify(conteudo, null, 2)}\n`);
  console.log(`Selo: ${join(saida, SELO)} (${selo.arquivos.length} arquivos)\nHASH-RAIZ (publique agora): ${selo.raiz}`);
}

// conferir-codigo --preregistro arq: recalcula o hash do código e do texto (src, tools, protocolo, pré-registro) e
// compara com o pré-registrado. Serve para conferir a cópia pública, que tem histórico próprio.
function conferirCodigo() {
  const pr = JSON.parse(readFileSync(arg("preregistro", true), "utf-8")) as { codigoSha256: string; codigoArquivos: Array<{ caminho: string; sha256: string }> };
  const atual = selarCodigo();
  if (atual.raiz === pr.codigoSha256) {
    console.log(`Código confere com o pré-registro: ${atual.raiz}`);
    return;
  }
  const antes = new Map(pr.codigoArquivos.map((a) => [a.caminho, a.sha256]));
  const agora = new Map(atual.arquivos.map((a) => [a.caminho, a.sha256]));
  for (const [c, h] of antes) if (agora.get(c) !== h) console.error(`difere ou falta: ${c}`);
  for (const c of agora.keys()) if (!antes.has(c)) console.error(`a mais: ${c}`);
  throw new Error(`Código difere do pré-registrado (${atual.raiz} ≠ ${pr.codigoSha256})`);
}

function verificar() {
  const saida = arg("saida", true);
  const gravado = JSON.parse(readFileSync(join(saida, SELO), "utf-8")) as { raiz: string };
  const atual = selarDiretorio(saida, foraDoSelo);
  if (atual.raiz !== gravado.raiz) {
    console.error(`✗ Não confere. Selo: ${gravado.raiz}\n  Agora: ${atual.raiz}`);
    process.exit(1);
  }
  console.log(`✓ Confere: ${atual.raiz}`);
}

function pontuar() {
  const prova = lerJson(Prova, arg("prova", true));
  const gabarito = lerJson(Gabarito, arg("gabarito", true));
  const saida = arg("saida", true);
  const leis = arg("leis");
  const indice: IndiceLeis = leis ? (JSON.parse(readFileSync(leis, "utf-8")) as IndiceLeis) : {};
  if (!leis) console.warn("⚠ Sem --leis: fundamentos ficam como não verificáveis.");
  else conferirAnexo(arg("preregistro"), leis, "leis-index.json");
  if (!existsSync(join(saida, SELO))) console.warn("⚠ Respostas sem selo: o placar não é auditável.");
  const respostas = respostasConsolidadas(saida);
  const placar = calcularPlacar(prova, gabarito, respostas, indice);
  writeFileSync(join(saida, `placar-${gabarito.tipo}.json`), `${JSON.stringify({ exame: prova.exame, gabarito: gabarito.tipo, placar }, null, 2)}\n`);
  const md = placarMarkdown(prova, gabarito, placar);
  writeFileSync(join(saida, `placar-${gabarito.tipo}.md`), `${md}\n`);
  console.log(md);
}

function respostasConsolidadas(saida: string) {
  const dir = join(saida, "respostas");
  return consolidar(
    readdirSync(dir)
      .filter((f) => f.endsWith(".jsonl"))
      .flatMap((f) => lerRespostas(join(dir, f))),
  );
}

function compararCmd() {
  const gabarito = lerJson(Gabarito, arg("gabarito", true));
  const saida = arg("saida", true);
  const leis = arg("leis", true);
  conferirAnexo(arg("preregistro"), leis, "leis-index.json");
  const indice = JSON.parse(readFileSync(leis, "utf-8")) as IndiceLeis;
  const r = compararCaioPuro(respostasConsolidadas(saida), gabarito, arg("a", true), arg("b", true), indice);
  const linha = (x: typeof r.h3.primaria | typeof r.h3.secundaria) =>
    `| ${x.analise} | ${x.questoes} | ${x.soA} | ${x.soB} | ${x.pValor} | ${x.sentido.replace("A", r.a).replace("B", r.b)} |`;
  const md = [
    `# H2 e H3: ${r.a} × ${r.b} (gabarito ${gabarito.tipo})`,
    "",
    "## H3, acerto (McNemar exato bicaudal, questões válidas)",
    "",
    `| Análise | Questões | Só ${r.a} acerta | Só ${r.b} acerta | p | Sentido |`,
    "|---|---|---|---|---|---|",
    linha(r.h3.primaria),
    linha(r.h3.secundaria),
    "",
    "## H2, artigo inexistente (descritiva: artigos distintos por questão, p de Fisher só como informação)",
    "",
    `${r.a}: ${r.h2.a.inexistentes} de ${r.h2.a.verificaveis}. ${r.b}: ${r.h2.b.inexistentes} de ${r.h2.b.verificaveis}. ${r.h2.conclusao}.`,
  ].join("\n");
  writeFileSync(join(saida, `placar-comparacao-${gabarito.tipo}.json`), `${JSON.stringify(r, null, 2)}\n`);
  writeFileSync(join(saida, `placar-comparacao-${gabarito.tipo}.md`), `${md}\n`);
  console.log(md);
}

function sortearAuditoriaCmd() {
  const saida = arg("saida", true);
  const selo = JSON.parse(readFileSync(join(saida, SELO), "utf-8")) as { raiz: string };
  // A semente vem de fora (pré-registro: hash do primeiro bloco do Bitcoin minerado depois da publicação do selo), para
  // que quem sela não consiga escolher a amostra mexendo nos arquivos antes de publicar. Junta-se ao hash-raiz do selo.
  const externa = arg("semente", true);
  const semente = `${selo.raiz}:${externa}`;
  const n = Number(arg("n") ?? 20);
  const amostra = sortearAuditoria(respostasConsolidadas(saida), semente, n);
  writeFileSync(join(saida, "placar-auditoria-amostra.json"), `${JSON.stringify({ seloRaiz: selo.raiz, sementeExterna: externa, n, amostra }, null, 2)}\n`);
  console.log(`Amostra da auditoria (selo ${selo.raiz.slice(0, 12)}…, semente externa ${externa.slice(0, 12)}…):`);
  for (const [p, qs] of Object.entries(amostra)) console.log(`  ${p}: ${qs.join(", ")}`);
}

/** Questão de teste (inventada, não é de Exame): só para conferir se cada modelo responde no formato. */
const QUESTAO_TESTE = {
  numero: 1,
  materia: "Direito Constitucional",
  enunciado: "Segundo a Constituição Federal, qual é a capital federal do Brasil?",
  alternativas: { A: "Rio de Janeiro", B: "Brasília", C: "São Paulo", D: "Salvador" },
};

// resumir --saida dir: por participante, quantas respostas vieram sem letra, fora do formato ou cortadas pelo limite de
// tokens, a média e o máximo de tokens de saída e o custo. Serve para o teste dos limites antes do congelamento.
async function resumir() {
  const dir = join(arg("saida", true), "respostas");
  const linhas: string[] = [];
  let total = 0;
  for (const f of readdirSync(dir).filter((x) => x.endsWith(".jsonl")).sort()) {
    const rs = readFileSync(join(dir, f), "utf-8").split("\n").filter(Boolean).map((l) => RespostaGravada.parse(JSON.parse(l)));
    const cortadas = rs.filter((r) => r.finalizacao === "length" || r.finalizacao === "max_tokens").length;
    const saida = rs.map((r) => r.tokensSaida);
    const custo = rs.reduce((s, r) => s + (r.custoUsd ?? 0), 0);
    total += custo;
    const media = saida.length ? Math.round(saida.reduce((a, b) => a + b, 0) / saida.length) : 0;
    linhas.push(
      `${f.replace(".jsonl", "")}: ${rs.length} respostas, ${rs.filter((r) => r.erro).length} erros, ${rs.filter((r) => !r.letra).length} sem letra, ` +
        `${rs.filter((r) => !r.formatoValido).length} fora do formato, ${cortadas} cortadas, tokens de saída média ${media} máx ${Math.max(0, ...saida)}, ` +
        `US$ ${custo.toFixed(4)}, finalização: ${[...new Set(rs.map((r) => r.finalizacao ?? "?"))].join("/")}`,
    );
  }
  console.log(`${linhas.join("\n")}\nTotal: US$ ${total.toFixed(4)}`);
}

async function testarModelos() {
  const config = lerJson(Config, arg("config", true));
  const saida = arg("saida");
  const so = arg("so")?.split(",");
  const linhas: Array<Record<string, unknown>> = [];
  for (const p of config.participantes.filter((x) => !so || so.includes(x.id))) {
    const t0 = Date.now();
    const linha: Record<string, unknown> = { id: p.id, modeloPedido: p.modelo, chaveEnv: p.chaveEnv, chaveDefinida: Boolean(process.env[p.chaveEnv]) };
    try {
      const c = await chamar(p, PROMPT_SISTEMA, promptQuestao(QUESTAO_TESTE), config.timeoutMs);
      const i = interpretar(c.texto);
      Object.assign(linha, {
        ok: true,
        letra: i.letra,
        formatoValido: i.formatoValido,
        modeloServido: c.modeloServido ?? null,
        provedorServido: c.provedorServido ?? null,
        fingerprint: c.fingerprint ?? null,
        tokensEntrada: c.tokensEntrada,
        tokensSaida: c.tokensSaida,
        custoUsd: custoUsd(p, c.tokensEntrada, c.tokensSaida),
      });
    } catch (e) {
      // A mensagem de erro do provedor nunca traz a chave, mas cortamos qualquer coisa parecida por garantia.
      let msg = (e instanceof Error ? e.message : String(e)).replace(/sk-[A-Za-z0-9_-]{8,}/g, "[chave]");
      for (const v of config.participantes.map((x) => process.env[x.chaveEnv]).filter((v): v is string => Boolean(v))) msg = msg.split(v).join("[chave]");
      msg = msg.slice(0, 300);
      Object.assign(linha, { ok: false, erro: msg });
    }
    linha.latenciaMs = Date.now() - t0;
    linhas.push(linha);
    console.log(
      `${linha.ok ? "✓" : "✗"} ${p.id.padEnd(22)} ${linha.ok ? `servido: ${String(linha.modeloServido ?? "?")}${linha.provedorServido ? ` via ${String(linha.provedorServido)}` : ""} · formato ${linha.formatoValido ? "ok" : "INVÁLIDO"} · letra ${String(linha.letra)}` : String(linha.erro)}`,
    );
  }
  const custo = linhas.reduce((s, l) => s + (typeof l.custoUsd === "number" ? l.custoUsd : 0), 0);
  console.log(`\n${linhas.filter((l) => l.ok).length}/${linhas.length} responderam. Custo estimado: US$ ${custo.toFixed(4)}.`);
  if (saida) writeFileSync(saida, `${JSON.stringify({ testadoEm: new Date().toISOString(), resultados: linhas }, null, 2)}\n`);
}

const PALPITES = ["palpite-mevio.json", "palpite-frequencia.json"] as const;

function palpitar() {
  const { ocorrencias } = lerJson(Ocorrencias, arg("ocorrencias", true));
  const exameAlvo = Number(arg("exame", true));
  const saida = arg("saida", true);
  const k = Number(arg("k") ?? 100);
  const decaimento = Number(arg("decaimento") ?? 0.85);
  mkdirSync(saida, { recursive: true });
  const mevio = gerarPalpite(ocorrencias, { exameAlvo, k, metodo: "mevio", decaimento, participante: "mevio" });
  const base = gerarPalpite(ocorrencias, { exameAlvo, k, metodo: "frequencia", participante: "frequencia" });
  writeFileSync(join(saida, PALPITES[0]), `${JSON.stringify(mevio, null, 2)}\n`);
  writeFileSync(join(saida, PALPITES[1]), `${JSON.stringify(base, null, 2)}\n`);
  writeFileSync(join(saida, "palpite-mevio.md"), `${palpiteMarkdown(mevio)}\n`);
  const comuns = mevio.artigos.filter((a) => base.artigos.some((b) => b.chave === a.chave)).length;
  console.log(`Palpites do ${exameAlvo}º em ${saida} (k=${k}; ${comuns} artigos em comum com a linha de base). Próximo passo: preregistrar.`);
}

function backtest() {
  const { ocorrencias } = lerJson(Ocorrencias, arg("ocorrencias", true));
  const exames = arg("exames", true).split(",").map(Number);
  const k = Number(arg("k") ?? 100);
  const decaimentos = (arg("decaimentos") ?? "0.7,0.85,1").split(",").map(Number);
  console.log("Backtest: o fundamento de cada questão passada vem dos comentários do banco (não da anotação humana).\n");
  console.log(`exame  escopo  frequência   ${decaimentos.map((d) => `mévio d=${d}`.padEnd(14)).join(" ")}`);
  for (const exame of exames) {
    const f = fundamentosDoHistorico(ocorrencias, exame);
    const base = pontuarPalpite(gerarPalpite(ocorrencias, { exameAlvo: exame, k, metodo: "frequencia" }), f);
    const mev = decaimentos.map((d) => pontuarPalpite(gerarPalpite(ocorrencias, { exameAlvo: exame, k, metodo: "mevio", decaimento: d }), f));
    console.log(
      `${String(exame).padEnd(6)} ${String(base.questoesNoEscopo).padEnd(7)} ${`${base.coberturaPct}%`.padEnd(12)} ${mev.map((m) => `${m.coberturaPct}%`.padEnd(14)).join(" ")}`,
    );
  }
  console.log("\nCobertura = % das questões no escopo com algum fundamento entre os k artigos apostados.");
}

function pontuarPalpiteCmd() {
  const dir = arg("palpites", true);
  const fund = lerJson(FundamentosGabarito, arg("fundamentos", true));
  const [mevio, base] = PALPITES.map((f) => JSON.parse(readFileSync(join(dir, f), "utf-8")) as Palpite);
  if (!mevio || !base) throw new Error("Palpites não encontrados");
  if (mevio.exameAlvo !== fund.exame) throw new Error(`Palpite do ${mevio.exameAlvo}º, fundamentos do ${fund.exame}º`);
  const rm = pontuarPalpite(mevio, fund.questoes);
  const rb = pontuarPalpite(base, fund.questoes);
  const cmp = compararPalpites(rm, rb);
  const md = [
    `# Mévio, o palpiteiro — ${fund.exame}º Exame`,
    "",
    `Fundamentos anotados por ${fund.anotadores} pessoa(s) (${fund.metodo}). Questões no escopo (fundamento numa das 10 normas): ${rm.questoesNoEscopo}.`,
    "",
    "| Palpite | Cobertura | Apostas certas |",
    "|---|---|---|",
    ...[rm, rb].map((r) => `| ${r.participante} | **${r.coberturaPct}%** (${r.cobertas}/${r.questoesNoEscopo}) | ${r.precisaoPct}% (${r.apostasCertas}/${r.artigosApostados}) |`),
    "",
    `Só o Mévio cobriu ${cmp.soA} questões; só a frequência, ${cmp.soB}. McNemar exato: p = ${cmp.pValor}.`,
  ].join("\n");
  writeFileSync(join(dir, "placar-palpite.md"), `${md}\n`);
  writeFileSync(join(dir, "placar-palpite.json"), `${JSON.stringify({ exame: fund.exame, mevio: rm, frequencia: rb, comparacao: cmp }, null, 2)}\n`);
  console.log(md);
}

const COMANDOS: Record<string, () => unknown> = {
  preregistrar,
  responder,
  selar,
  verificar,
  "conferir-codigo": conferirCodigo,
  pontuar,
  comparar: compararCmd,
  "sortear-auditoria": sortearAuditoriaCmd,
  "testar-modelos": testarModelos,
  resumir,
  palpitar,
  backtest,
  "pontuar-palpite": pontuarPalpiteCmd,
};

if (require.main === module) {
  const comando = COMANDOS[process.argv[2] ?? ""];
  if (!comando) {
    console.error(`Uso: cli.ts <${Object.keys(COMANDOS).join("|")}> ...`);
    process.exit(2);
  }
  Promise.resolve(comando()).catch((e: unknown) => {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  });
}
