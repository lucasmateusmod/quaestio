/**
 * Caderno da 1ª fase da OAB (FGV) em texto → questões com enunciado e alternativas A–D limpas.
 *
 * Entrada: a saída de `pdftotext -layout -enc UTF-8 caderno.pdf -` (páginas separadas por \f). O modo
 * `-layout` preserva a posição física: as duas colunas da página ficam lado a lado na mesma linha e são
 * separadas aqui pela calha (coluna de espaços comum a todas as linhas da página). O modo padrão do
 * pdftotext (sem -layout) NÃO serve: ele agrupa os números de questão do topo das colunas ("5", "7")
 * antes dos enunciados (a questão 7 sai colada na 5) e tira o hífen de fim de linha ("tornandose",
 * "implementála"). Nesse caso a extração falha com erro em vez de sair errada.
 *
 * Limpeza: tira o cabeçalho ("47º EXAME DE ORDEM UNIFICADO") e o rodapé ("Tipo Branca – Página 3"),
 * pula páginas sem o cabeçalho corrido (capa interna em branco, questionário de percepção), junta as
 * linhas de um parágrafo com espaço, mantém a quebra de parágrafo como "\n", junta palavra partida
 * no hífen de fim de linha ("tornando-" + "se" → "tornando-se"; hífen suave U+00AD some) e colapsa o
 * espaçamento de justificação.
 *
 * Sem dependência do app: só Node. Uso típico em tools/montar-exame.ts.
 */

export const LETRAS_ALTERNATIVA = ["A", "B", "C", "D"] as const;
export type LetraAlternativa = (typeof LETRAS_ALTERNATIVA)[number];

export interface QuestaoExtraida {
  numero: number;
  enunciado: string;
  alternativas: Record<LetraAlternativa, string>;
}

export interface TipoCaderno {
  numero: number;
  /** Cor impressa na capa ("BRANCA"), quando houver. */
  cor: string | null;
}

export interface ResultadoCaderno {
  exame: number | null;
  tipo: TipoCaderno | null;
  questoes: QuestaoExtraida[];
  /** Coisas que não impedem a extração mas pedem conferência humana (calha cruzada, página pulada). */
  avisos: string[];
}

export interface OpcoesCaderno {
  /** Quantas questões o caderno tem (padrão 80). Menos ou mais que isso é erro. */
  esperadas?: number;
  /** Número da primeira questão do texto (padrão 1). Útil para trechos do caderno nos testes. */
  primeira?: number;
}

/** Linha de uma coluna, já sem a margem da coluna. */
export interface LinhaColuna {
  /** Texto sem espaços nas pontas e com espaços internos colapsados. */
  texto: string;
  /** Recuo físico em relação à margem esquerda da coluna (em caracteres do -layout). */
  recuo: number;
  /** Posição física onde a linha termina, em relação à margem da coluna. */
  fim: number;
  /** Largura útil da coluna (a linha mais longa dela, ou a mediana da prova se a coluna for curta). */
  largura: number;
  /** Página do PDF (1 = capa), para os avisos. */
  pagina?: number;
}

/** Cabeçalho corrido das páginas de questões ("47o EXAME DE ORDEM UNIFICADO": o "º" sobrescrito vira "o"). */
const CABECALHO = /\d{1,3}\s*[oº°]?\s*EXAME\s+DE\s+ORDEM\s+UNIFICADO/i;
/** Rodapé com o número da página ("Tipo Branca – Página 3"). */
const RODAPE = /Tipo\s+\S+\s*[–—-]\s*P[áa]gina\s+\d+/i;
const ALTERNATIVA = /^\(([A-D])\)\s*(.*)$/;
/** Início de item enumerado: começa parágrafo novo mesmo sem pontuação antes. */
const ENUMERADOR = /^(?:(?:[IVXLC]+|\d{1,2}|[a-z])\s*[–—.)-]\s|[•▪◦·]\s?)/;
const FIM_DE_FRASE = /[.:?!…]["”’»)]*$/;
const INICIO_DE_FRASE = /^["“«(–—•A-ZÀ-ÖØ-Þ]/;
/**
 * Folga (em caracteres do -layout) do teste "a próxima palavra cabia na linha de cima". A grade de
 * caracteres do -layout aproxima a fonte proporcional, então a conta erra por alguns caracteres. Calibrada
 * contra os parágrafos marcados (tags P) do PDF do 47º: com 5, 576 de 591 parágrafos saem idênticos; o
 * resto é parágrafo que termina com a linha cheia (indetectável só pelo texto). Errar aqui só troca
 * "\n" por " " entre duas frases; nunca muda palavras.
 */
const FOLGA_PARAGRAFO = 5;

const nfc = (t: string): string => t.normalize("NFC");
const colapsar = (t: string): string => t.replace(/[\s\u00a0]+/g, " ").trim();

/** Tipo do caderno pela capa ("TIPO 1 – BRANCA"). */
export function tipoDoCaderno(texto: string): TipoCaderno | null {
  const capa = texto.split("\f", 2)[0] ?? "";
  const m = /\bTIPO\s+(\d)\s*(?:[–—-]\s*([A-ZÀ-Ý]+))?/i.exec(capa) ?? /\bTipo\s+(\d)\b/.exec(texto);
  if (!m?.[1]) return null;
  return { numero: Number(m[1]), cor: m[2] ? m[2].toUpperCase() : null };
}

/** Número do exame pelo cabeçalho ("47O EXAME DE ORDEM UNIFICADO" → 47). */
export function exameDoCaderno(texto: string): number | null {
  const m = /(\d{1,3})\s*[oº°]?\s*EXAME\s+DE\s+ORDEM\s+UNIFICADO/i.exec(texto);
  return m?.[1] ? Number(m[1]) : null;
}

const apagar = (linha: string, re: RegExp): string => linha.replace(new RegExp(re.source, "gi"), (s) => " ".repeat(s.length));

interface Calha {
  /** Coluna (índice de caractere) onde começa a coluna da direita; null = página de uma coluna. */
  inicioDireita: number | null;
  /** Linhas com texto atravessando a calha (0 quando a separação é limpa). */
  cruzam: number;
}

/**
 * Acha a calha entre as colunas: a faixa de posições em branco em TODAS as linhas cuja borda direita é
 * onde mais linhas começam (a margem da coluna da direita). Sem faixa limpa (tabela ou figura de largura
 * total), usa a posição com menos linhas cruzando e avisa.
 */
export function acharCalha(linhas: readonly string[]): Calha {
  const cheias = linhas.filter((l) => l.trim() !== "");
  const largura = Math.max(0, ...cheias.map((l) => l.length));
  if (cheias.length === 0 || largura < 20) return { inicioDireita: null, cruzam: 0 };
  const ocupada = (l: string, x: number): boolean => x < l.length && l[x] !== " ";
  const de = Math.floor(largura * 0.25);
  const ate = Math.ceil(largura * 0.75);
  /** Quantas linhas têm texto começando exatamente em x (margem de uma coluna). */
  const comecamEm = (x: number): number => cheias.filter((l) => ocupada(l, x) && !ocupada(l, x - 1)).length;
  /** Linhas com algum texto de x em diante. */
  const comTextoApos = (x: number): number => cheias.filter((l) => l.slice(x).trim() !== "").length;
  const temEsquerda = (x: number): boolean => cheias.some((l) => l.slice(0, x).trim() !== "");
  /**
   * x parece a margem de uma coluna da direita: muitas linhas começam exatamente nele. Em texto corrido de
   * uma coluna só, palavras começam em posições quase aleatórias e nenhuma posição junta tantas linhas.
   */
  const ehMargem = (x: number, pontos: number): boolean => pontos >= 3 && pontos >= 0.3 * comTextoApos(x);

  let melhor: { x: number; pontos: number } | null = null;
  let x = de;
  while (x <= ate) {
    if (cheias.some((l) => ocupada(l, x))) {
      x++;
      continue;
    }
    let fim = x;
    while (fim + 1 <= ate && !cheias.some((l) => ocupada(l, fim + 1))) fim++;
    const inicio = fim + 1;
    const pontos = comecamEm(inicio);
    if (fim - x + 1 >= 2 && ehMargem(inicio, pontos) && temEsquerda(x) && (!melhor || pontos > melhor.pontos)) {
      melhor = { x: inicio, pontos };
    }
    x = fim + 1;
  }
  if (melhor) return { inicioDireita: melhor.x, cruzam: 0 };

  // Sem calha limpa: página de uma coluna ou um bloco de largura total (tabela, citação longa) cruzando a
  // calha. Só separa se houver uma margem nítida; as linhas que a atravessam são contadas para aviso.
  let menos: { x: number; cruzam: number; pontos: number } | null = null;
  for (let p = de; p <= ate; p++) {
    const pontos = comecamEm(p);
    if (!ehMargem(p, pontos) || pontos < 0.5 * comTextoApos(p)) continue;
    const cruzam = cheias.filter((l) => ocupada(l, p - 1) && ocupada(l, p)).length;
    if (!menos || cruzam < menos.cruzam || (cruzam === menos.cruzam && pontos > menos.pontos)) menos = { x: p, cruzam, pontos };
  }
  return menos ? { inicioDireita: menos.x, cruzam: menos.cruzam } : { inicioDireita: null, cruzam: 0 };
}

function linhasDaColuna(brutas: readonly string[]): Array<{ texto: string; recuo: number; fim: number; larguraColuna: number }> {
  const cheias = brutas.filter((l) => l.trim() !== "");
  if (cheias.length === 0) return [];
  const margem = Math.min(...cheias.map((l) => l.length - l.trimStart().length));
  const larguraColuna = Math.max(...cheias.map((l) => l.trimEnd().length - margem));
  return brutas.map((l) => {
    const semFim = l.trimEnd();
    const recuo = semFim.trim() === "" ? 0 : semFim.length - semFim.trimStart().length - margem;
    return { texto: colapsar(semFim), recuo, fim: semFim.length - margem, larguraColuna };
  });
}

export interface PaginaEmColunas {
  pagina: number;
  colunas: Array<Array<{ texto: string; recuo: number; fim: number; larguraColuna: number }>>;
  cruzam: number;
}

/** Uma página do -layout → colunas (esquerda, depois direita), sem cabeçalho e rodapé. */
export function colunasDaPagina(pagina: string, numero = 0): PaginaEmColunas {
  const linhas = nfc(pagina)
    .replace(/\t/g, "    ")
    .split("\n")
    .map((l) => apagar(apagar(l, CABECALHO), RODAPE).replace(/\s+$/, ""));
  const calha = acharCalha(linhas);
  if (calha.inicioDireita === null) return { pagina: numero, colunas: [linhasDaColuna(linhas)], cruzam: 0 };
  const x = calha.inicioDireita;
  return {
    pagina: numero,
    colunas: [linhasDaColuna(linhas.map((l) => l.slice(0, x))), linhasDaColuna(linhas.map((l) => l.slice(x)))],
    cruzam: calha.cruzam,
  };
}

const primeiraPalavra = (t: string): string => t.split(" ", 1)[0] ?? "";

/** Separador entre duas linhas consecutivas do mesmo bloco: "" (palavra partida), "\n" (parágrafo) ou " ". */
function separador(anterior: LinhaColuna, proxima: LinhaColuna): "" | "\n" | " " {
  const a = anterior.texto;
  const p = proxima.texto;
  if (a.endsWith("\u00ad")) return "";
  if (/[A-Za-zÀ-ÖØ-öø-ÿ)]-$/.test(a) && /^-?[A-Za-zÀ-ÖØ-öø-ÿ]/.test(p)) return "";
  if (ENUMERADOR.test(p)) return "\n";
  // Linha inteira entre parênteses é referência bibliográfica de citação: "(ROUSSEAU, Jean-Jacques. ... 2011)".
  if (/^\(.*\)$/.test(a) && !ALTERNATIVA.test(a) && INICIO_DE_FRASE.test(p)) return "\n";
  if (FIM_DE_FRASE.test(a) && INICIO_DE_FRASE.test(p)) {
    // O texto da FGV é alinhado à esquerda (não justificado): o parágrafo terminou se a primeira palavra da
    // linha seguinte cabia na linha de cima.
    const cabia = anterior.fim + 1 + primeiraPalavra(p).length <= anterior.largura + FOLGA_PARAGRAFO;
    if (cabia) return "\n";
  }
  return " ";
}

/** Junta as linhas de um bloco (enunciado ou alternativa) em texto limpo. */
export function juntarLinhas(linhas: readonly LinhaColuna[]): string {
  const uteis = linhas.filter((l) => l.texto !== "");
  let saida = "";
  let anterior: LinhaColuna | null = null;
  for (const linha of uteis) {
    let texto = linha.texto;
    if (anterior) {
      const sep = separador(anterior, linha);
      if (sep === "") {
        if (saida.endsWith("\u00ad")) saida = saida.slice(0, -1);
        else if (texto.startsWith("-")) texto = texto.slice(1); // "recém-" + "-ingresso" (hífen repetido)
      }
      saida += sep + texto;
    } else {
      saida = texto;
    }
    anterior = linha;
  }
  return saida
    .split("\n")
    .map((p) => colapsar(p.replace(/\u00ad/g, "")))
    .filter(Boolean)
    .join("\n");
}

interface EmMontagem {
  numero: number;
  enunciado: LinhaColuna[];
  alternativas: Record<LetraAlternativa, LinhaColuna[]>;
  letra: LetraAlternativa | null;
}

const proximaLetra = (l: LetraAlternativa | null): LetraAlternativa | null =>
  l === null ? "A" : (LETRAS_ALTERNATIVA[LETRAS_ALTERNATIVA.indexOf(l) + 1] ?? null);

/**
 * Texto do `pdftotext -layout` → questões. Lança erro se faltar questão, se a numeração pular ou se
 * algum enunciado/alternativa ficar vazio: o caderno nunca sai pela metade.
 */
export function parsearCaderno(texto: string, opcoes: OpcoesCaderno = {}): ResultadoCaderno {
  const esperadas = opcoes.esperadas ?? 80;
  const primeira = opcoes.primeira ?? 1;
  const avisos: string[] = [];
  const paginas = nfc(texto).split("\f");
  const comCabecalho = paginas.some((p) => CABECALHO.test(p));
  if (!comCabecalho) avisos.push("nenhuma página com o cabeçalho \"EXAME DE ORDEM UNIFICADO\": usando todas");

  const emColunas: PaginaEmColunas[] = [];
  paginas.forEach((p, i) => {
    if (p.trim() === "") return;
    if (comCabecalho && !CABECALHO.test(p)) {
      avisos.push(`página ${i + 1} pulada (sem o cabeçalho corrido): "${colapsar(p).slice(0, 50)}"`);
      return;
    }
    emColunas.push(colunasDaPagina(p, i + 1));
  });

  const larguras = emColunas.flatMap((p) => p.colunas.map((c) => c[0]?.larguraColuna ?? 0)).filter((l) => l > 0);
  const mediana = [...larguras].sort((a, b) => a - b)[Math.floor(larguras.length / 2)] ?? 0;
  const fluxo: LinhaColuna[] = emColunas.flatMap((p) =>
    p.colunas.flatMap((c) =>
      c.map((l) => ({
        texto: l.texto,
        recuo: l.recuo,
        fim: l.fim,
        largura: Math.max(l.larguraColuna, Math.round(mediana * 0.9)),
        pagina: p.pagina,
      })),
    ),
  );

  const questoes: EmMontagem[] = [];
  const usadas = new Set<number>();
  let atual: EmMontagem | null = null;
  for (const linha of fluxo) {
    if (linha.texto === "") continue;
    if (atual && linha.pagina !== undefined) usadas.add(linha.pagina);
    const esperado: number = atual ? atual.numero + 1 : primeira;
    // Número de questão: linha só com o número esperado, na margem, depois da (D) da questão anterior.
    if (linha.texto === String(esperado) && linha.recuo === 0 && (atual === null || atual.letra === "D")) {
      atual = { numero: esperado, enunciado: [], alternativas: { A: [], B: [], C: [], D: [] }, letra: null };
      questoes.push(atual);
      continue;
    }
    if (!atual) continue;
    const alt = ALTERNATIVA.exec(linha.texto);
    if (alt && alt[1] === proximaLetra(atual.letra)) {
      atual.letra = alt[1] as LetraAlternativa;
      atual.alternativas[atual.letra].push({ ...linha, texto: alt[2] ?? "" });
      continue;
    }
    if (atual.letra === null) atual.enunciado.push(linha);
    else atual.alternativas[atual.letra].push(linha);
  }

  for (const p of emColunas) {
    if (p.cruzam > 0 && usadas.has(p.pagina)) avisos.push(`página ${p.pagina}: ${p.cruzam} linha(s) atravessam a calha entre colunas; conferir`);
  }

  const prontas: QuestaoExtraida[] = questoes.map((q) => ({
    numero: q.numero,
    enunciado: juntarLinhas(q.enunciado),
    alternativas: {
      A: juntarLinhas(q.alternativas.A),
      B: juntarLinhas(q.alternativas.B),
      C: juntarLinhas(q.alternativas.C),
      D: juntarLinhas(q.alternativas.D),
    },
  }));

  const problemas = validarQuestoes(prontas, esperadas, primeira);
  if (problemas.length > 0) throw new Error(`Caderno com problemas de extração:\n- ${problemas.join("\n- ")}`);
  return { exame: exameDoCaderno(texto), tipo: tipoDoCaderno(texto), questoes: prontas, avisos };
}

/** Conferência mínima: numeração contínua, quantidade certa e nada vazio. */
export function validarQuestoes(questoes: readonly QuestaoExtraida[], esperadas: number, primeira = 1): string[] {
  const problemas: string[] = [];
  if (questoes.length !== esperadas) {
    problemas.push(`${questoes.length} questões extraídas (esperado ${esperadas}); o texto veio de \`pdftotext -layout\`?`);
  }
  questoes.forEach((q, i) => {
    if (q.numero !== primeira + i) problemas.push(`posição ${i + 1}: questão ${q.numero} (esperado ${primeira + i})`);
    if (q.enunciado.trim() === "") problemas.push(`questão ${q.numero}: enunciado vazio`);
    for (const l of LETRAS_ALTERNATIVA) if (q.alternativas[l].trim() === "") problemas.push(`questão ${q.numero}: alternativa ${l} vazia`);
    const resto = [q.enunciado, ...LETRAS_ALTERNATIVA.map((l) => q.alternativas[l])].join("\n");
    if (CABECALHO.test(resto) || RODAPE.test(resto)) problemas.push(`questão ${q.numero}: sobrou cabeçalho/rodapé no texto`);
  });
  return problemas;
}
