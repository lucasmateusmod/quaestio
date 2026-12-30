# Quaestio

**Pré-registro do 48º Exame:** congelado em 30/12/2026, tag `preregistro-48-v1.0`. Zenodo: https://doi.org/10.5281/zenodo.25808819 . sha256 do `preregistro.json`: `87a8ceaa69339a8d2902606944694785da1b0466adda6a7bb39da835cd4b001e`. Cópia pública com histórico próprio; o hash do código confere com o pré-registro (`npx tsx src/cli.ts conferir-codigo --preregistro resultados/exame-48/preregistro/preregistro.json`).

**Benchmark prospectivo e pré-registrado de modelos de linguagem na 1ª fase do Exame de Ordem (OAB).**

Toda IA parece boa numa prova que ela já viu. O Quaestio testa os modelos numa prova que ainda não existia quando eles
foram treinados: tudo é registrado antes do Exame, as respostas são seladas com hash assim que o caderno oficial sai e o
placar só é calculado depois. Além da nota, medimos quantas vezes o modelo cita um artigo de lei que não existe, se a
confiança que ele declara bate com o acerto e quanto custa cada ponto.

> English summary: Quaestio is a prospective, pre-registered benchmark of large language models on the first phase of
> the Brazilian Bar Exam (Exame de Ordem). Everything is frozen before the exam, answers are sealed with SHA-256 right
> after the official booklet is released, and scoring happens only afterwards. Besides accuracy, it measures
> hallucinated legal citations (deterministically, against an index of existing articles), calibration and cost.

## Estado

| Rodada | Situação |
|---|---|
| **Quaestio 47 (piloto)** | Feito. 6 modelos da OpenAI, 1.440 respostas seladas antes do placar. Relatório em [`PILOTO-47.md`](PILOTO-47.md). |
| **Quaestio 48** | Pré-registro: [`preregistro/48/PREREGISTRO.md`](preregistro/48/PREREGISTRO.md), congelado em 30/12/2026. Prova em 10/01/2027. |
| Quaestio 49 | Prevista para a 1ª fase de 09/05/2027 (data provável divulgada pela OAB). |

### Piloto do 47º Exame (06/09/2026)

| # | Modelo | Nota /80 (mín–máx) | Fundamento inexistente | Custo por prova |
|---|---|---|---|---|
| 1 | gpt-6-sol* | 80 (80–80) | 0% | US$ 0,23 |
| 2 | gpt-6-luna* | 73 (72–74) | 0% | US$ 0,01 |
| 3 | gpt-5.6-luna | 71,3 (71–72) | 0% | US$ 0,03 |
| 4 | gpt-5.6-terra | 70,7 (70–71) | 0% | US$ 0,26 |
| 5 | gpt-4.1 | 67,3 (67–68) | 0% | US$ 0,21 |
| 6 | gpt-4o | 66,7 (65–69) | 0,4% | US$ 0,25 |

\* Lançado depois da prova: pode ter visto as questões. Fica marcado e não conta como resultado prospectivo.
Fonte: [`resultados/exame-47-piloto/placar-definitivo.md`](resultados/exame-47-piloto/placar-definitivo.md). Com 80
questões, diferenças de 1 a 3 pontos cabem no erro (por isso o intervalo de confiança e o teste de McNemar).

## Como funciona

1. **Pré-registro.** Antes da prova ficam congelados o código, o prompt (`bench-oab-f1-v2`), a lista de participantes e
   seus parâmetros. O `cli.ts preregistrar` grava o hash de tudo, e esse hash vai para uma tag do GitHub e para um post
   datado.
2. **Execução.** Quando a FGV publica o caderno oficial, cada participante responde às 80 questões três vezes, sem
   ferramentas e sem busca na web.
3. **Selo.** O `cli.ts selar` calcula o sha256 da prova e de todas as respostas. O hash-raiz sai em até 60 minutos depois
   do caderno oficial. Depois do selo nada é rodado de novo, e cada resposta guarda o id da chamada no provedor.
4. **Placar.** Sai provisório com o gabarito preliminar e final com o definitivo (anuladas creditadas, como faz a FGV).
5. **Verificação.** Qualquer pessoa recalcula o selo com `cli.ts verificar` e o placar com `cli.ts pontuar`.

O protocolo completo, com as definições exatas de cada métrica, está em [`PROTOCOLO.md`](PROTOCOLO.md).

## Métricas

| Métrica | O que mede |
|---|---|
| Nota | Acertos nas válidas mais as anuladas, média das três rodadas, com mínimo e máximo |
| Fundamento inexistente | % dos artigos citados (CF, CC, CPC, CP, CPP, CLT, CTN, CDC, Estatuto e Código de Ética da OAB) que não existem na norma. Checagem determinística contra `data/leis-index.json`, sem modelo como juiz |
| Calibração | Brier da confiança declarada (0 a 100) |
| Consistência | % de questões com a mesma letra nas três rodadas |
| Custo | US$ por prova e por ponto, pelo preço de tabela da config |

O que não medimos de forma automática: se o artigo citado, mesmo existindo, sustenta a resposta. Isso fica para uma
auditoria humana por amostra, feita por dois advogados sem saber qual modelo respondeu.

## Rodar

Node 20 ou mais novo. Chaves de API só por variável de ambiente.

```bash
npm install
npm test
npm run typecheck

# Conferir o selo do piloto (baixa o caderno oficial e reconstrói a prova; precisa de pdftotext)
npm run reconstruir:47
```

Comandos do ciclo de uma rodada:

```bash
npx tsx src/cli.ts preregistrar --config bench.config.json --saida resultados/exame-N/preregistro
npx tsx src/cli.ts responder --prova data/exame-N/prova.json --config bench.config.json --saida resultados/exame-N --paralelo 8
npx tsx src/cli.ts selar --prova data/exame-N/prova.json --saida resultados/exame-N
npx tsx src/cli.ts pontuar --prova data/exame-N/prova.json --gabarito data/exame-N/gabarito-definitivo.json --saida resultados/exame-N --leis data/leis-index.json
npx tsx src/cli.ts verificar --saida resultados/exame-N
```

Atrás de proxy HTTPS, rode o Node com `NODE_USE_ENV_PROXY=1`: o `fetch` nativo não lê `HTTPS_PROXY` sozinho.

### Por que o texto das questões não está aqui

As questões são da banca. O repositório publica o número da questão, a letra marcada, o hash da prova e trechos curtos
usados nos testes do parser. Para conferir o selo, o script `tools/reconstruir-prova-47.sh` baixa o PDF oficial,
converte com o mesmo parser do piloto e confere que o sha256 da prova bate com o selado.

## Mévio, o palpiteiro

Antes de cada Exame, o Mévio aposta em 100 artigos que vão fundamentar as questões. É estatística pública sobre o
histórico de provas (sem modelo de linguagem), comparada com uma linha de base de frequência simples. Nunca é "previsão
da prova": é uma aposta selada e auditada depois. Código em `src/palpite.ts`, histórico em `data/ocorrencias.json`
(só números de questão e de artigo).

```bash
npx tsx src/cli.ts backtest --ocorrencias data/ocorrencias.json --exames 44,45,46,47
npx tsx src/cli.ts palpitar --ocorrencias data/ocorrencias.json --exame N --saida resultados/exame-N/preregistro
```

## Conflito de interesse

O Quaestio é mantido pelo AMICUS, um assistente de estudo para a OAB que também participa do benchmark como **Caio**.
No placar, o Caio é a busca do AMICUS na lei seca e no material de estudo (RAG) somada a um modelo da OpenAI (hoje o
gpt-5.6-luna), com o mesmo prompt dos outros participantes. No 48º, a busca roda sobre uma cópia da base de 30/12/2026.
Não é um modelo próprio. Ele entra no placar com as mesmas regras de todos, ao lado do mesmo modelo base sem o RAG, e o
resultado sai seja qual for, inclusive se o AMICUS perder. O adaptador do Caio fica no repositório privado do AMICUS e
escreve as respostas no mesmo formato deste bench.

O Quaestio não tem vínculo com a OAB nem com a FGV. A mesma pessoa que responde pelo AMICUS opera o benchmark: converte
o caderno, roda os participantes, sela, pontua e é um dos dois avaliadores. As regras registradas antes, o selo, o
avaliador externo e a comparação com o mesmo modelo sem a busca reduzem esse conflito, sem eliminá-lo.

O código e os textos deste repositório foram escritos com assistência de IA (Claude, da Anthropic, cujos modelos
também participam do placar), sob a direção e a revisão de Lucas Duarte. Os commits registram essa autoria.

## Como contribuir

Críticas ao protocolo são bem-vindas, principalmente antes do congelamento do pré-registro. Abra uma issue com o modelo
"Crítica ao protocolo". Erros no placar e propostas de novos participantes têm modelos próprios. Detalhes em
[`CONTRIBUTING.md`](CONTRIBUTING.md).

Política de errata: todo erro reportado recebe resposta em até 48 horas. A correção vira uma versão nova, com changelog.
Nada é apagado.

## Licença e citação

Código sob a licença MIT ([`LICENSE`](LICENSE)). Protocolo, relatórios e resultados sob CC BY 4.0
([`LICENSE-CONTEUDO`](LICENSE-CONTEUDO)). Para citar, use o arquivo [`CITATION.cff`](CITATION.cff).
