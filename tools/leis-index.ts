/**
 * Índice de artigos que EXISTEM em cada norma, a partir da Lei Seca versionada (content/leis/*.json),
 * sem banco. Mesmo formato de apps/web/evals/bench-leis-index.ts: { "cf": ["1", "5", "100-A", ...] }.
 * Uso (da raiz): npx tsx tools/leis-index.ts [--pasta content/leis] [--saida data/leis-index.json]
 */

/* eslint-disable no-console */
import { readFileSync, readdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

import { z } from "zod";

import { NORMAS_VERIFICAVEIS } from "../src/esquemas";

const Lei = z.object({
  slug: z.string(),
  artigos: z.array(z.object({ numero: z.number().int().positive(), sufixo: z.string().nullable().optional() })),
});

function arg(nome: string, padrao: string): string {
  const i = process.argv.indexOf(`--${nome}`);
  return (i >= 0 ? process.argv[i + 1] : undefined) ?? padrao;
}

const pasta = arg("pasta", "content/leis");
const saida = arg("saida", "data/leis-index.json");
const indice: Record<string, string[]> = {};
for (const arquivo of readdirSync(pasta).filter((f) => f.endsWith(".json")).sort()) {
  const lei = Lei.parse(JSON.parse(readFileSync(join(pasta, arquivo), "utf-8")));
  if (!(NORMAS_VERIFICAVEIS as readonly string[]).includes(lei.slug)) continue;
  indice[lei.slug] = [...new Set(lei.artigos.map((a) => (a.sufixo ? `${a.numero}-${a.sufixo}` : String(a.numero))))];
}
writeFileSync(saida, `${JSON.stringify(indice, null, 1)}\n`);
console.log(`${saida}: ${Object.entries(indice).map(([s, a]) => `${s}=${a.length}`).join(" ")} (fonte: ${pasta})`);
