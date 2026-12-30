/**
 * Gabarito da 1ª fase da OAB (FGV) em texto → letra por questão, para cada tipo de caderno.
 *
 * Entrada: `pdftotext -layout -enc UTF-8 gabarito.pdf -`. O PDF traz, por tipo ("PROVA TIPO 1".."4"),
 * quatro pares de linhas: os números (1..20, 21..40...) e, embaixo, as letras. Questão anulada vem
 * como "*" (legenda "(*) Questão anulada") e sai como "ANULADA". O definitivo traz ainda a tabela de
 * correspondência entre os tipos, que é ignorada aqui.
 *
 * Sem dependência do app: só Node.
 */

export type RespostaGabarito = "A" | "B" | "C" | "D" | "ANULADA";

export interface CabecalhoGabarito {
  exame: number | null;
  tipo: "preliminar" | "definitivo" | null;
  /** Data da prova no formato AAAA-MM-DD ("PROVAS DO DIA 06/09/2026"). */
  aplicadaEm: string | null;
}

const ANULADA = /^(\*|X|ANULADA|NULA)$/i;
const LETRA_OU_ANULADA = /^([ABCD]|\*|X|ANULADA|NULA)$/i;

export function cabecalhoGabarito(texto: string): CabecalhoGabarito {
  const exame = /(\d{1,3})\s*[ºo°]?\s*EXAME\s+(?:DE\s+ORDEM\s+)?UNIFICADO/i.exec(texto);
  const tipo = /GABARITOS?\s+(PRELIMINAR|DEFINITIV)/i.exec(texto);
  const data = /PROVAS?\s+DO\s+DIA\s+(\d{2})\/(\d{2})\/(\d{4})/i.exec(texto);
  return {
    exame: exame?.[1] ? Number(exame[1]) : null,
    tipo: tipo?.[1] ? (tipo[1].toUpperCase().startsWith("PRELIMINAR") ? "preliminar" : "definitivo") : null,
    aplicadaEm: data ? `${data[3]}-${data[2]}-${data[1]}` : null,
  };
}

/**
 * Respostas de cada tipo de caderno: Map(tipo → { "1": "A", ..., "47": "ANULADA" }).
 * Lança erro se um tipo não tiver exatamente as questões 1..esperadas.
 */
export function parsearGabarito(texto: string, esperadas = 80): Map<number, Record<string, RespostaGabarito>> {
  const corpo = texto.split(/TABELA\s+DE\s+CORRESPOND/i)[0] ?? texto;
  const secoes = [...corpo.matchAll(/PROVA\s+TIPO\s+(\d)/gi)];
  if (secoes.length === 0) throw new Error('Gabarito sem seção "PROVA TIPO N"');
  const porTipo = new Map<number, Record<string, RespostaGabarito>>();

  secoes.forEach((m, i) => {
    const tipo = Number(m[1]);
    const inicio = (m.index ?? 0) + m[0].length;
    const fim = secoes[i + 1]?.index ?? corpo.length;
    const linhas = corpo
      .slice(inicio, fim)
      .split("\n")
      .map((l) => l.trim().split(/\s+/).filter(Boolean))
      .filter((t) => t.length > 0);
    const respostas: Record<string, RespostaGabarito> = {};
    for (let j = 0; j + 1 < linhas.length; j++) {
      const numeros = linhas[j]!;
      const letras = linhas[j + 1]!;
      if (!numeros.every((t) => /^\d{1,3}$/.test(t)) || !letras.every((t) => LETRA_OU_ANULADA.test(t))) continue;
      if (numeros.length !== letras.length) {
        throw new Error(`Tipo ${tipo}: ${numeros.length} números e ${letras.length} respostas na linha "${numeros.join(" ")}"`);
      }
      numeros.forEach((n, k) => {
        if (respostas[n] !== undefined) throw new Error(`Tipo ${tipo}: questão ${n} repetida no gabarito`);
        const t = letras[k]!;
        respostas[n] = ANULADA.test(t) ? "ANULADA" : (t.toUpperCase() as RespostaGabarito);
      });
      j++;
    }
    const faltam = Array.from({ length: esperadas }, (_, k) => String(k + 1)).filter((n) => respostas[n] === undefined);
    const sobram = Object.keys(respostas).filter((n) => Number(n) < 1 || Number(n) > esperadas);
    if (faltam.length > 0 || sobram.length > 0) {
      throw new Error(`Tipo ${tipo}: faltam [${faltam.join(", ")}], sobram [${sobram.join(", ")}]`);
    }
    if (porTipo.has(tipo)) throw new Error(`Tipo ${tipo} aparece duas vezes no gabarito`);
    porTipo.set(tipo, respostas);
  });
  return porTipo;
}

/** Questões cuja resposta mudou entre dois gabaritos (preliminar → definitivo). */
export function diferencas(
  antes: Record<string, RespostaGabarito>,
  depois: Record<string, RespostaGabarito>,
): Array<{ questao: number; antes: RespostaGabarito | undefined; depois: RespostaGabarito | undefined }> {
  const chaves = new Set([...Object.keys(antes), ...Object.keys(depois)]);
  return [...chaves]
    .map(Number)
    .sort((a, b) => a - b)
    .filter((q) => antes[String(q)] !== depois[String(q)])
    .map((q) => ({ questao: q, antes: antes[String(q)], depois: depois[String(q)] }));
}
