/**
 * Matéria pela posição no caderno da 1ª fase (grade fixa da FGV do 38º Exame em diante, Tipo 1).
 * Cópia de apps/web/src/lib/grade-oab.ts (GRADE_80): o bench não importa nada do app para poder ser
 * publicado sozinho. Se a grade mudar lá, mude aqui também (o teste de tools compara as duas quando o app
 * está no mesmo repositório).
 */

export const PRIMEIRO_EXAME_GRADE_FIXA = 38;

export const GRADE_80: ReadonlyArray<{ ate: number; materia: string }> = [
  { ate: 8, materia: "Ética Profissional" },
  { ate: 10, materia: "Filosofia do Direito" },
  { ate: 16, materia: "Direito Constitucional" },
  { ate: 18, materia: "Direitos Humanos" },
  { ate: 20, materia: "Direito Eleitoral" },
  { ate: 22, materia: "Direito Internacional" },
  { ate: 24, materia: "Direito Financeiro" },
  { ate: 29, materia: "Direito Tributário" },
  { ate: 34, materia: "Direito Administrativo" },
  { ate: 36, materia: "Direito Ambiental" },
  { ate: 42, materia: "Direito Civil" },
  { ate: 44, materia: "Direito da Criança e do Adolescente" },
  { ate: 46, materia: "Direito do Consumidor" },
  { ate: 50, materia: "Direito Empresarial" },
  { ate: 56, materia: "Processo Civil" },
  { ate: 62, materia: "Direito Penal" },
  { ate: 68, materia: "Processo Penal" },
  { ate: 70, materia: "Direito Previdenciário" },
  { ate: 75, materia: "Direito do Trabalho" },
  { ate: 80, materia: "Processo do Trabalho" },
];

/** Matéria da questão pela posição; null antes do 38º ou fora de 1..80. */
export function materiaPelaPosicao(exame: number, posicao: number): string | null {
  if (!Number.isInteger(exame) || exame < PRIMEIRO_EXAME_GRADE_FIXA) return null;
  if (!Number.isInteger(posicao) || posicao < 1 || posicao > 80) return null;
  return GRADE_80.find((b) => posicao <= b.ate)?.materia ?? null;
}
