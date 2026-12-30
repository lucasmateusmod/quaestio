# Quaestio 47 (piloto) — relatório

> Piloto público do Quaestio na 1ª fase do 47º Exame de Ordem (aplicado em 06/09/2026). Só modelos **puros** da
> OpenAI, sem o RAG do AMICUS (o Caio com RAG precisa do banco, ainda não disponível nesta rodada). Protocolo:
> `PROTOCOLO.md`. É piloto: o 47º não estava no corpus do AMICUS, mas os modelos lançados depois de
> 06/09/2026 podem ter visto a prova (marcados com *).

## Integridade (confira você mesmo)

| Peça | Valor |
|---|---|
| Prova | 80 questões do caderno Tipo 1 (PDF oficial da FGV), conferidas uma a uma por 2 auditores: 0 divergência |
| Gabarito | definitivo da FGV; Q47 (Empresarial) anulada e creditada a todos |
| Pré-registro (antes de qualquer resposta) | `resultados/exame-47-piloto/preregistro/preregistro.json`, sha256 `16a56cdf…`, commit `53ac780`, prompt `bench-oab-f1-v1`, bench v0.1.0 |
| Respostas | 1.440 (6 modelos × 80 × 3 rodadas), 0 erro de API, seladas antes do placar |
| Selo (hash-raiz) | `c27298cb1de292b0fd8c3c3d98237720964761b0e3c698971936ae18c4bb71a9` — `npx tsx src/cli.ts verificar --saida resultados/exame-47-piloto` |

## Placar (regras pré-registradas, v0.1.0)

| # | Modelo | Lançamento | Nota /80 (mín–máx) | Acerto IC95 | Brier | Custo/prova |
|---|---|---|---|---|---|---|
| 1 | gpt-6-sol* | 14/09/2026 (depois da prova) | **80** (80–80) | 95,4–100% | 0,001 | US$ 0,23 |
| 2 | gpt-6-luna* | 14/09/2026 (depois da prova) | **73** (72–74) | 82,8–95,6% | 0,086 | US$ 0,01 |
| 3 | gpt-5.6-luna (modelo base do Caio) | 23/06/2026 | **71,3** (71–72) | 80,3–94,2% | 0,108 | US$ 0,03 |
| 4 | gpt-5.6-terra | 23/06/2026 | **70,7** (70–71) | 79,2–93,6% | 0,112 | US$ 0,26 |
| 5 | gpt-4.1 | 10/04/2025 | **67,3** (67–68) | 74,3–90,4% | 0,144 | US$ 0,21 |
| 6 | gpt-4o | 10/05/2024 | **66,7** (65–69) | 73,4–89,8% | 0,139 | US$ 0,25 |

Todos acima do corte (40/80). Lançamento = data de criação na API da OpenAI (`/v1/models`), não a data de corte do
treino. A diferença entre os modelos pré-prova (66,7 a 71,3) cabe em boa parte dentro dos intervalos de confiança: com
80 questões, diferenças de 1 a 3 pontos não são conclusivas.

## Acerto por matéria

| Matéria (questões válidas × 3 rodadas) | 6-sol* | 6-luna* | 5.6-luna | 5.6-terra | 4.1 | 4o |
|---|---|---|---|---|---|---|
| Ética Profissional (8) | 100% | 88% | 100% | 62% | 62% | 62% |
| Filosofia do Direito (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito Constitucional (6) | 100% | 100% | 100% | 100% | 83% | 83% |
| Direitos Humanos (2) | 100% | 100% | 100% | 100% | 50% | 100% |
| Direito Eleitoral (2) | 100% | 83% | 100% | 100% | 100% | 100% |
| Direito Internacional (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito Financeiro (2) | 100% | 50% | 50% | 50% | 67% | 67% |
| Direito Tributário (5) | 100% | 80% | 80% | 60% | 80% | 60% |
| Direito Administrativo (5) | 100% | 100% | 100% | 100% | 80% | 80% |
| Direito Ambiental (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito Civil (6) | 100% | 100% | 100% | 100% | 100% | 83% |
| Direito da Criança e do Adolescente (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito do Consumidor (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito Empresarial (3) | 100% | 67% | 67% | 67% | 33% | 67% |
| Processo Civil (6) | 100% | 100% | 83% | 83% | 100% | 94% |
| Direito Penal (6) | 100% | 72% | 56% | 89% | 67% | 56% |
| Processo Penal (6) | 100% | 83% | 83% | 94% | 100% | 89% |
| Direito Previdenciário (2) | 100% | 100% | 100% | 100% | 100% | 100% |
| Direito do Trabalho (5) | 100% | 100% | 80% | 93% | 100% | 100% |
| Processo do Trabalho (5) | 100% | 100% | 100% | 100% | 80% | 100% |

\* lançado depois da prova.

## As 8 questões que a maioria dos modelos pré-prova errou

| Q | Matéria | Gabarito | Pré-prova que acertaram | O que aconteceu (lido nas justificativas) |
|---|---|---|---|---|
| 23 | Financeiro | A | **0/4** | Todos marcaram C ("o excesso acima do teto entra na despesa com pessoal"). A resposta é que a estatal **não dependente** está fora dos limites de pessoal da LRF. |
| 49 | Empresarial | A | **0/4** | Todos usaram o quórum de **3/4 do capital** para alterar o contrato da limitada: é a regra **antiga** do CC art. 1.076. A Lei 14.451/2022 mudou para **mais da metade do capital** (art. 1.076, II). Erro de **lei desatualizada**. A Lei Seca do AMICUS já traz a redação vigente, então é o tipo de erro que o RAG deveria corrigir (hipótese H3, a medir com o Caio). |
| 5 | Ética | C | 1/4 | Só o gpt-5.6-luna acertou. |
| 8 | Ética | B | 1/4 | Só o gpt-5.6-luna acertou. |
| 28 | Tributário | B | 1/4 | Só o gpt-5.6-luna acertou. |
| 57 | Penal | B | 1/4 | Só o gpt-5.6-terra acertou. |
| 58 | Penal | B | 1/4 | Só o gpt-4.1 acertou. |
| 61 | Penal | A | 1/4 | Só o gpt-5.6-terra acertou. |

Acertos nessas 8: gpt-6-sol* 8 · gpt-6-luna* 3 · gpt-5.6-luna 3 · gpt-5.6-terra 2 · gpt-4.1 1 · gpt-4o 0.

## Consistência entre rodadas

Questões em que o modelo mudou de letra entre as 3 rodadas: gpt-6-sol* 1 (Q47) · gpt-5.6-luna 1 (Q61) · gpt-4.1 1 (Q23)
· gpt-6-luna* 2 · gpt-5.6-terra 5 · gpt-4o 6. Os modelos são estáveis; a nota de uma rodada só já seria representativa.

## Calibração (confiança declarada × acerto)

Todos os modelos declaram confiança alta demais. Exemplos: o gpt-5.6-luna pôs 98–100 em 216 respostas e acertou 90%
delas; o gpt-4o pôs 70–90 em 46 respostas e acertou 63%. Conclusão prática: **a confiança que o modelo declara não serve
como probabilidade** sem recalibração — o Caio não deve exibir "certeza" ao aluno com base nela.

## Indícios de contaminação do gpt-6-sol (inconclusivo)

| Indicador | gpt-6-sol* | Pré-prova (média) | Leitura |
|---|---|---|---|
| Acertos nas 8 difíceis | 8/8 | 1,5/8 | Muito acima, mas um modelo mais forte também faria isso; o gpt-6-luna*, do mesmo dia, fez 3/8 |
| Respostas com confiança ≥ 99 | 164/240 | — | Brier 0,001: praticamente nenhuma dúvida |
| Q47 anulada (preliminar = C) | C em 2 rodadas, A em 1 | A (3 modelos), B (1) | Repetir o gabarito **preliminar** seria o sinal mais forte de memorização; aqui é parcial e a justificativa de C é juridicamente plausível |
| Justificativas | coerentes com a lei vigente (ex.: Q49 com o quórum da Lei 14.451/2022) | — | Não há sinal de "resposta sem raciocínio" |

**Não dá para afirmar contaminação nem descartá-la.** Por isso o protocolo trata modelo lançado depois da prova como
"pós-prova": ele aparece no placar, marcado, e não entra em nenhuma comparação de "prova inédita". No 48º (prova em
10/01/2027) isso não acontece com os modelos pré-registrados em 30/12/2026.

## Fundamento legal citado que não existe

Em cerca de 1.760 citações verificáveis (10 normas do Vade Mecum), a conferência à mão dos 4 casos acusados achou:
- **1 invenção real:** gpt-4o citou a CLT art. 872-A (não existe, nem na versão oficial).
- **1 falso positivo nosso:** gpt-6-sol citou o CP art. 180-A, que existe (receptação de animal, Lei 13.330/2016), mas
  faltava na Lei Seca antiga do app.
- **2 marcadores sem número:** gpt-5.6-luna escreveu "não aplicável" e "0" no campo do artigo.

Daí a **v0.1.1** (PROTOCOLO §11): sem número = "não verificável", e o índice de artigos passa a vir da Lei Seca
reconstruída pela fonte oficial. O v0.1.0 continua publicado (`placar-definitivo-regras-v0.1.0.*`).

**Placar final v0.1.1** (`placar-definitivo.*`, índice gerado de `content/leis-oficial` depois da reauditoria, commit
`1838b7b`; selo conferido, `c27298cb…`): as notas não mudam, e o fundamento inexistente cai para **0% em todos os
modelos, salvo o gpt-4o (0,4%: a CLT art. 872-A)**. Ou seja: no piloto inteiro houve **uma** invenção real de artigo.

| Modelo | Nota | Fundamento inexistente (v0.1.0 → v0.1.1) |
|---|---|---|
| gpt-6-sol (pós-prova) | 80 | 0,3% → 0% (CP 180-A existe) |
| gpt-6-luna (pós-prova) | 73 | 0% → 0% |
| gpt-5.6-luna | 71,3 | 1,1% → 0% (marcadores sem número) |
| gpt-5.6-terra | 70,7 | 0% → 0% |
| gpt-4.1 | 67,3 | 0% → 0% |
| gpt-4o | 66,7 | 0,4% → 0,4% (CLT 872-A) |

## Limitações

- Só modelos da OpenAI (as chaves dos outros provedores não estavam disponíveis).
- Sem o Caio com RAG: o piloto mede o modelo base puro, não o produto.
- Uma prova, 80 questões, 3 rodadas: intervalos largos; múltipla escolha mede só parte da competência jurídica.
- "Fundamento inexistente" confere existência do artigo, não se ele sustenta a resposta (auditoria humana por amostra
  prevista no protocolo para o 48º).
- Modelos lançados depois da prova podem ter visto as questões.

## Como reproduzir

```bash
npx tsx src/cli.ts verificar --saida resultados/exame-47-piloto
npx tsx src/cli.ts pontuar --prova data/exame-47/prova.json --gabarito data/exame-47/gabarito-definitivo.json --saida resultados/exame-47-piloto --leis data/leis-index.json
npx tsx tools/analisar.ts --prova data/exame-47/prova.json --gabarito data/exame-47/gabarito-definitivo.json --preliminar data/exame-47/gabarito-preliminar.json --respostas resultados/exame-47-piloto/respostas --pre-prova gpt-5.6-luna,gpt-5.6-terra,gpt-4.1,gpt-4o --suspeito gpt-6-sol_pos-prova --saida resultados/exame-47-piloto.analise.json
```
