// Hashes para o pré-registro e o selo das respostas: qualquer pessoa recalcula e confere.

import { createHash } from "node:crypto";
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join, relative, sep } from "node:path";

export const sha256 = (dado: string | Buffer): string => createHash("sha256").update(dado).digest("hex");

/** JSON com chaves ordenadas: o mesmo objeto dá sempre o mesmo hash. */
export function jsonCanonico(valor: unknown): string {
  if (Array.isArray(valor)) return `[${valor.map(jsonCanonico).join(",")}]`;
  if (valor && typeof valor === "object") {
    const obj = valor as Record<string, unknown>;
    return `{${Object.keys(obj)
      .filter((k) => obj[k] !== undefined)
      .sort()
      .map((k) => `${JSON.stringify(k)}:${jsonCanonico(obj[k])}`)
      .join(",")}}`;
  }
  return JSON.stringify(valor);
}

function listar(dir: string): string[] {
  return readdirSync(dir).flatMap((nome) => {
    const p = join(dir, nome);
    return statSync(p).isDirectory() ? listar(p) : [p];
  });
}

/**
 * Hash de cada arquivo + hash-raiz = sha256 das linhas "caminho  hash" ordenadas (mesmo formato do
 * `sha256sum`). O hash-raiz é o que se publica antes do gabarito.
 */
export function selarDiretorio(dir: string, ignorar: (caminho: string) => boolean = () => false) {
  const arquivos = listar(dir)
    .map((p) => relative(dir, p).split(sep).join("/"))
    .filter((p) => !ignorar(p))
    .sort()
    .map((caminho) => ({ caminho, sha256: sha256(readFileSync(join(dir, caminho))) }));
  const linhas = arquivos.map((a) => `${a.sha256}  ${a.caminho}`).join("\n");
  return { arquivos, raiz: sha256(linhas) };
}
