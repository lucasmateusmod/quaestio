/**
 * PDFs oficiais da FGV → prova.json e gabarito-{preliminar,definitivo}.json no formato do bench.
 *
 *   npx tsx tools/montar-exame.ts --exame 47 --aplicada 2026-09-06 \
 *     --caderno caderno-tipo1.pdf --fonte-caderno <url do caderno> \
 *     [--preliminar gabarito-preliminar.pdf --fonte-preliminar <url>] \
 *     [--definitivo gabarito-definitivo.pdf --fonte-definitivo <url>] \
 *     [--saida data/exame-47] [--esperadas 80]
 *
 * PDF é convertido com `pdftotext -layout -enc UTF-8` (poppler-utils); um .txt é lido como já convertido
 * (precisa ser do modo -layout). A numeração segue o tipo impresso na capa do caderno, e o gabarito usado
 * é o desse mesmo tipo. Confere o número do exame no caderno e nos gabaritos e a data da prova nos
 * gabaritos; qualquer divergência é erro. Matéria pela posição (grade fixa, tools/grade.ts). Tudo passa
 * pelos esquemas Zod do bench antes de ser gravado.
 */

/* eslint-disable no-console */
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { Gabarito, Prova } from "../src/esquemas";
import { parsearCaderno } from "./caderno-fgv";
import { cabecalhoGabarito, diferencas, parsearGabarito } from "./gabarito-fgv";
import { materiaPelaPosicao } from "./grade";

import type { RespostaGabarito } from "./gabarito-fgv";

function arg(flag: string): string | undefined {
  const i = process.argv.indexOf(`--${flag}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

function obrigatorio(flag: string): string {
  const v = arg(flag);
  if (!v) throw new Error(`Falta --${flag}. Uso no cabeçalho de tools/montar-exame.ts`);
  return v;
}

/** Texto do PDF no modo -layout (colunas lado a lado, posições preservadas). */
export function textoLayout(caminho: string): string {
  if (!caminho.toLowerCase().endsWith(".pdf")) return readFileSync(caminho, "utf-8");
  return execFileSync("pdftotext", ["-layout", "-enc", "UTF-8", caminho, "-"], { encoding: "utf-8", maxBuffer: 64 * 1024 * 1024 });
}

function montarGabarito(
  rotulo: "preliminar" | "definitivo",
  caminho: string,
  fonte: string,
  exame: number,
  aplicadaEm: string,
  tipoCaderno: number,
  esperadas: number,
): Gabarito {
  const texto = textoLayout(caminho);
  const cab = cabecalhoGabarito(texto);
  if (cab.exame !== exame) throw new Error(`Gabarito ${rotulo}: é do exame ${cab.exame ?? "?"}, não do ${exame}`);
  if (cab.tipo !== rotulo) throw new Error(`Gabarito passado como ${rotulo}, mas o PDF diz "${cab.tipo ?? "?"}"`);
  if (cab.aplicadaEm !== aplicadaEm) throw new Error(`Gabarito ${rotulo}: prova do dia ${cab.aplicadaEm ?? "?"}, não ${aplicadaEm}`);
  const respostas = parsearGabarito(texto, esperadas).get(tipoCaderno);
  if (!respostas) throw new Error(`Gabarito ${rotulo} sem a PROVA TIPO ${tipoCaderno}`);
  return Gabarito.parse({ exame, tipo: rotulo, caderno: `Tipo ${tipoCaderno}`, fonte, respostas });
}

function gravar(caminho: string, dado: unknown): void {
  writeFileSync(caminho, `${JSON.stringify(dado, null, 2)}\n`);
  console.log(`gravado ${caminho}`);
}

function main(): void {
  const exame = Number(obrigatorio("exame"));
  const aplicadaEm = obrigatorio("aplicada");
  const esperadas = Number(arg("esperadas") ?? 80);
  const saida = arg("saida") ?? join(__dirname, `../data/exame-${exame}`);

  const caderno = parsearCaderno(textoLayout(obrigatorio("caderno")), { esperadas });
  if (caderno.exame !== exame) throw new Error(`O caderno é do exame ${caderno.exame ?? "?"}, não do ${exame}`);
  if (!caderno.tipo) throw new Error('Tipo do caderno não encontrado na capa ("TIPO 1 – BRANCA")');
  for (const a of caderno.avisos) console.warn(`aviso: ${a}`);

  const rotuloCaderno = `Tipo ${caderno.tipo.numero}`;
  const prova = Prova.parse({
    exame,
    fase: 1,
    aplicadaEm,
    caderno: rotuloCaderno,
    fonte: obrigatorio("fonte-caderno"),
    questoes: caderno.questoes.map((q) => ({
      numero: q.numero,
      materia: materiaPelaPosicao(exame, q.numero) ?? "Não classificada",
      enunciado: q.enunciado,
      alternativas: q.alternativas,
    })),
  });

  mkdirSync(saida, { recursive: true });
  gravar(join(saida, "prova.json"), prova);
  console.log(`${prova.questoes.length} questões, caderno ${rotuloCaderno}${caderno.tipo.cor ? ` (${caderno.tipo.cor})` : ""}`);

  const gabaritos: Partial<Record<"preliminar" | "definitivo", Gabarito>> = {};
  for (const rotulo of ["preliminar", "definitivo"] as const) {
    const caminho = arg(rotulo);
    if (!caminho) continue;
    const g = montarGabarito(rotulo, caminho, obrigatorio(`fonte-${rotulo}`), exame, aplicadaEm, caderno.tipo.numero, esperadas);
    gabaritos[rotulo] = g;
    gravar(join(saida, `gabarito-${rotulo}.json`), g);
    const anuladas = Object.entries(g.respostas)
      .filter(([, r]) => r === "ANULADA")
      .map(([n]) => n);
    console.log(`gabarito ${rotulo}: ${Object.keys(g.respostas).length} respostas, anuladas: ${anuladas.join(", ") || "nenhuma"}`);
  }
  if (gabaritos.preliminar && gabaritos.definitivo) {
    const mudou = diferencas(
      gabaritos.preliminar.respostas as Record<string, RespostaGabarito>,
      gabaritos.definitivo.respostas as Record<string, RespostaGabarito>,
    );
    console.log(
      `preliminar → definitivo: ${mudou.map((d) => `Q${d.questao} ${d.antes ?? "-"} → ${d.depois ?? "-"}`).join("; ") || "sem mudanças"}`,
    );
  }
}

if (require.main === module) {
  try {
    main();
  } catch (e: unknown) {
    console.error(e instanceof Error ? e.message : e);
    process.exit(1);
  }
}
