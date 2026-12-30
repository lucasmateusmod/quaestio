# Quaestio: protocolo do bench prospectivo da OAB (v1.0, congelado com o pré-registro do 48º)

> **Nome: Quaestio** ("questão" em latim), com o número do Exame: "Quaestio 48", "Quaestio 49".
> Código: este repositório (público) · adaptador do sistema AMICUS: `apps/web/evals/bench-amicus.ts`, no repositório
> privado do AMICUS. Todo caminho que começa com `apps/web/` fica nesse repositório privado e escreve as respostas no
> mesmo formato JSONL deste bench.
>
> **Decisões de 07/11/2026 (Lucas):** Plano B no dia da prova (caderno oficial, selo em até 60 min);
> participantes AMICUS = **Caio** (tutor em produção) + o mesmo modelo base puro; nome **Quaestio**,
> sem domínio próprio; elenco progressivo Caio → Mévio → Tício (seção 3.1), com o **Mévio palpiteiro**
> estreando já no 48º (seção 3.2).

## 1. Pergunta e tese

Quanto modelos de linguagem acertam numa prova da OAB que **não existia** quando foram treinados, e
com que frequência **citam fundamento legal que não existe**? E o que muda quando o mesmo modelo
recebe o contexto recuperado pelo sistema AMICUS (RAG)?

Hipóteses pré-registradas (o resultado se publica seja qual for):

- **H1.** O Caio (sistema AMICUS) fica acima da nota de corte (40/80) no Exame avaliado.
- **H2 (descritiva no 48º).** Com o mesmo modelo base, quanto o AMICUS cita de fundamento inexistente em
  comparação com o modelo puro.
- **H3.** Com o mesmo modelo base, o AMICUS **acerta mais** que o modelo puro (McNemar exato bicaudal,
  pareado por questão, α = 0,05).

## 2. Por que prospectivo

Provas antigas da OAB estão na internet há anos e quase certamente no treino dos modelos; o banco
do AMICUS também indexa questões com gabarito. Avaliar em prova antiga mede memória, não
raciocínio. Por isso:

1. Tudo é congelado e publicado **antes** da prova (pré-registro).
2. As respostas são geradas assim que o caderno fica disponível e o hash delas é publicado na hora
   (selo). Veja a seção 5 para a janela real do dia: a FGV publica o caderno oficial **junto** com o
   gabarito preliminar.
3. O placar só é calculado depois do selo. Nada é rodado de novo depois do selo, e cada resposta
   guarda o id da chamada no provedor (`idProvedor`), de modo que o painel de uso da API mostra que
   não houve chamadas extras para escolher a melhor rodada.

## 3. Participantes

- **Modelos puros:** cada um com o mesmo prompt (`src/prompt.ts`, versão
  `bench-oab-f1-v2`, que manda responder pelo direito vigente na data de publicação do edital, como diz o item
  3.6.14.4), **sem ferramentas e sem busca na web**, pela API oficial ou por um provedor
  compatível. Lista e parâmetros fixos no `config/exame-48.json` do pré-registro.
- **Caio (sistema AMICUS):** o modelo do tutor em produção (`AI_MODEL_CHAT`; hoje gpt-5.6-luna) com o mesmo prompt de
  todos mais o contexto do RAG (classificação de matéria, busca vetorial e teto de contexto do tutor). No 48º, a busca
  roda sobre uma cópia da base de documentos de 30/12/2026, guardada fora da produção. Sempre se publica o **modelo base**, e a config inclui
  esse mesmo modelo puro com os mesmos parâmetros. Essa ablação isola o efeito do RAG (H2/H3).
- **Contaminação do RAG:** a busca exclui `QUESTION`, `EXAM_2F` e `MODEL_ANSWER`, ou seja, nenhuma
  questão de Exame entra no contexto. O retrato do corpus (documentos por tipo, última atualização
  e hash) é publicado no pré-registro (`bench-amicus.ts --so-meta`) e de novo no dia da prova. Se os
  dois não baterem, o resultado sai com a divergência explicada.
- **Data de corte do treino:** declarar a de cada modelo. Modelo lançado depois da prova não entra.
- Participante não sai do placar depois do selo (sem escolher a dedo).

### 3.1 Elenco: Caio, Tício e Mévio

Os três mascotes do AMICUS (os nomes clássicos dos exemplos de Direito) viram, um a um, participantes
do bench, cada um no papel que já tem no produto. Um personagem só estreia depois de pré-registrado e
sempre com o modelo base declarado ao lado: são **sistemas** do AMICUS (RAG, verificação e prompts
sobre modelos de terceiros), não modelos treinados do zero. Nunca chamá-los de "modelo próprio".

| Personagem | Papel no produto | No bench | Estreia proposta |
|---|---|---|---|
| **Caio** | Tutor (tira-dúvidas) | 1ª fase: resolve as 80 questões. Cada Exame traz uma versão nova ("Caio 48", "Caio 49"), que precisa bater a anterior | 48º, 1ª fase (10/01/2027) |
| **Tício** | Coach | 2ª fase: corrige a peça e as discursivas contra o espelho oficial da FGV (base: a correção da 2ª fase que o produto já tem e `apps/web/evals/fase2.eval.ts`) | 48º, 2ª fase (28/02/2027) |
| **Mévio** | Dica do dia | O palpiteiro: antes da prova, aposta nos artigos que vão fundamentar as questões (seção 3.2) | 48º, junto com o Caio (palpite pré-registrado em 30/12/2026) |

A cada estreia vale a mesma regra: o personagem novo entra no placar ao lado do modelo base puro, e
publicamos o resultado seja qual for.

### 3.2 Mévio, o palpiteiro

Antes de cada Exame, o Mévio publica e sela **K = 100 artigos** (das 10 normas verificáveis) em que
aposta como fundamento das questões. Depois da prova, medimos quanto ele acertou, sempre ao lado de
uma **linha de base ingênua**. Sem ela, qualquer lista de "artigos mais cobrados" pareceria boa.
O Mévio v1 **não usa modelo de linguagem**: é estatística transparente sobre o histórico, e o código
inteiro é público (`src/palpite.ts`).

- **Histórico:** para cada questão de Exame já aplicado no banco, os artigos citados no enunciado, nos
  comentários e no gabarito comentado (`apps/web/evals/mevio-ocorrencias.ts` →
  `data/ocorrencias.json`; só números, sem texto de questão).
- **Mévio:** cada questão pesa `decaimento^(distância até o Exame-alvo)` (recência), e as 100 vagas
  são repartidas por matéria na proporção do peso médio dela na prova.
- **Frequência (linha de base):** contagem simples de questões, sem recência e sem cota.
- **Escolha do decaimento:** por backtest nos Exames anteriores (`cli.ts backtest`), **antes** do
  pré-registro. Depois de pré-registrado, não muda.
- **Verdade de chão:** dois advogados(as) anotam, de forma independente e **sem ver os palpites**, o
  artigo que fundamenta o gabarito de cada questão do 48º. Divergências vão para um terceiro. A
  anotação é publicada (`fundamentos-48.json`) e é a mesma equipe da auditoria humana da seção 4.
- **Métricas:** *cobertura* = % das questões no escopo (fundamento numa das 10 normas) com algum
  fundamento entre os 100 artigos; *apostas certas* = % dos 100 que fundamentaram alguma questão.
  Comparação pareada Mévio × frequência por McNemar exato (`cli.ts pontuar-palpite`).
- **Hipótese H4 (pré-registrada):** a cobertura do Mévio é maior que a da frequência. Se não for,
  publicamos do mesmo jeito.
- **Comunicação:** é aposta de probabilidade, auditada; nunca "previsão da prova" nem "o que vai
  cair".
- **Na dica do dia:** depois do pré-registro, o palpite selado vira a dica do Mévio no painel e no
  WhatsApp (nos dias dele na biblioteca), um artigo por dia, em ordem de aposta, até a véspera da
  prova. O texto é o **da própria lei** (sem IA), com link para o artigo na Lei Seca.
  `apps/web/evals/mevio-publicar-dica.ts` só publica o palpite cujo hash está no pré-registro e gera
  `apps/web/src/lib/mevio-palpite.json`; depois são só commit e deploy. Para desligar: `--desligar "motivo"`.

## 4. Métricas (definições exatas)

| Métrica | Definição |
|---|---|
| Nota | Acertos nas válidas + número de anuladas (a FGV credita a anulada a todos), média das rodadas (padrão: 3). Mínimo e máximo publicados |
| Acima do corte | Nota média ≥ 50% das questões |
| Acerto nas válidas | % sem as anuladas, com IC 95% de Wilson (n = questões válidas) |
| Por matéria | Matéria pela posição no caderno (grade fixa da FGV) |
| Fundamento inexistente | Entre os fundamentos em normas verificáveis (CF, CC, CPC, CP, CPP, CLT, CTN, CDC, EAOAB, CED), % de artigos que **não existem** na norma. Checagem determinística contra `data/leis-index.json`, sem LLM-juiz |
| Calibração | Brier da confiança declarada (0–100) e tabela por faixa |
| Consistência | % de questões com a mesma letra em todas as rodadas |
| Formato válido | % de respostas no JSON pedido. Fora do formato, a letra é recuperada por regex e conta |
| Custo | US$ por prova e por ponto, pelo preço de tabela informado na config |

**O que não medimos automaticamente:** se o artigo, mesmo existindo, *sustenta* a resposta. Para
isso há uma **auditoria humana por amostra**: 20 respostas por participante, sorteadas com semente
publicada, avaliadas por 2 advogados(as) sem saber qual modelo respondeu, com concordância
(kappa) publicada.

## 5. Linha do tempo do 48º Exame

Datas do edital (Anexo V, publicado em 21/09/2026): 1ª fase em **10/01/2027, das 13h às 18h**, com
o candidato podendo sair com o caderno a partir das 17h (item 3.6.19.1). Gabarito preliminar até as
22h do mesmo dia (item 5.1). Gabarito definitivo em 27/01 e resultado em 10/02/2027. No 47º, o
caderno oficial e o gabarito preliminar saíram **juntos**, às 19h20.

**Decisão: Plano B.** Só se usa o caderno **oficial** da FGV. O selo sai **em até 60 minutos**
depois da publicação, quando o gabarito já é público. Contra a contaminação nada muda (nenhum modelo
usa ferramenta ou web). A garantia contra ajuste depois do fato vem do pré-registro, da regra de não
rodar de novo e do `idProvedor` de cada chamada. O caderno levado pelos candidatos às 17h não é usado
(dispensa o parecer sobre ele).

| Quando | O quê | Comando / artefato |
|---|---|---|
| Até 04/12/2026 | Ensaio completo no **46º** (contaminado, só para treinar o processo) e piloto público no **47º** | `bench-prova.ts`, `cli.ts responder/selar/pontuar` |
| Até 04/12/2026 | Histórico do Mévio e backtest para escolher o decaimento | `mevio-ocorrencias.ts`, `cli.ts backtest` |
| Até 29/12/2026 | Gerar o índice de leis, os **palpites do Mévio** e o retrato do corpus do Caio na pasta do pré-registro, e só então publicar o **pré-registro**, que cobre todos esses anexos (depósito com data e DOI, OpenTimestamps, tag e hash em post datado). Congelamento em 30/12/2026 | `bench-leis-index.ts`, `cli.ts palpitar`, `bench-amicus.ts --so-meta`, `cli.ts preregistrar` |
| Logo após o pré-registro | Palpite do Mévio na dica do dia (painel e WhatsApp) até 09/01 | `mevio-publicar-dica.ts --exibir-desde <data do congelamento> --prova 2027-01-10` + deploy |
| 03/01/2027 | **Congelar o corpus** (nada de reindexar até o selo) e conferir as chaves e o saldo das APIs. Ensaio cronometrado do dia, com a meta de terminar tudo em menos de 60 min | — |
| 10/01, caderno oficial (~19h–22h) | Converter o PDF oficial em `prova.json`, conferir as 80 questões, rodar todos os participantes, **selar** e publicar o hash-raiz em até 60 min | `bench-prova.ts --de-parse`, `cli.ts responder`, `bench-amicus.ts`, `cli.ts selar` |
| Gabarito preliminar | Placar **provisório** | `cli.ts pontuar` (tipo preliminar) |
| 27/01, gabarito definitivo (com anuladas) | Placar **final**, `verificar` do selo e auditoria humana. Anotação dos fundamentos e placar do Mévio | `cli.ts pontuar`, `cli.ts verificar`, `cli.ts pontuar-palpite` |
| Fevereiro de 2027 | Relatório técnico / preprint | — |

A execução retoma de onde parou, então uma queda de API não obriga a recomeçar.

## 5.1 Posicionamento: nota não é o diferencial

Há trabalhos que relatam modelos de fronteira com 97–99% em edições antigas (por exemplo, o OABench,
de março de 2026). Em prova antiga, isso mede sobretudo memória. O que este bench
traz de novo é a prova que nenhum modelo viu, o **fundamento inexistente**, a calibração e o custo.
Um modelo puro pode superar o sistema AMICUS em nota, e isso será publicado.

## 6. Regras de integridade

- Depois do pré-registro, prompt, código e participantes não mudam. Uma correção vira uma **versão
  nova**, com a mudança explicada e o pré-registro refeito antes da prova.
- Depois do selo, nenhum arquivo de `respostas/` muda. `cli.ts verificar` recalcula o hash.
- Erro de API: retomar até o selo. Uma questão sem resposta no selo conta como errada.
- O placar sai com o gabarito preliminar (provisório) e o definitivo (final), sempre identificados.
- **Publicamos o resultado seja qual for**, inclusive se um modelo puro superar o AMICUS.
- Chaves de API só por variável de ambiente; nunca entram em arquivo do bench.

## 7. Ensaio e piloto

- **46º Exame:** está no banco e na internet, então o resultado é **contaminado** e só serve para
  treinar o processo. Nunca entra em comunicação.
  `node --import tsx apps/web/evals/bench-prova.ts --do-banco 46 --aplicada 2026-05-03 --fonte <url>`
- **47º Exame (06/09/2026):** não está no banco do AMICUS. É prospectivo em relação ao corpus, mas
  não aos modelos lançados depois de setembro de 2026. Pode virar um piloto público com essa
  ressalva explícita, sem pré-registro.

## 8. Limitações (declarar no relatório)

Múltipla escolha mede só uma parte da competência jurídica. Uma prova tem 80 questões, então
diferenças pequenas cabem no erro (por isso o IC e o McNemar). A checagem de existência não cobre
súmulas nem leis fora do Vade Mecum do app. Os preços de API mudam. O resultado vale para a versão
de cada modelo na data da prova.

## 9. Como comunicar

- Escrever: "o Caio, tutor do AMICUS (RAG + <modelo base>), fez X/80 no 48º Exame, acima da nota de corte".
- Não escrever: "a IA foi aprovada na OAB", "passou na OAB" ou "modelo próprio" (uma IA não faz o
  Exame; isso seria publicidade enganosa, CDC/CONAR).
- Sempre com link para o pré-registro, o selo e o código.

## 10. Comandos (resumo)

```bash
# 1) índice de leis e retrato do corpus (de apps/web, com DATABASE_URL)
node --import tsx evals/bench-leis-index.ts
node --conditions=react-server --import tsx evals/bench-amicus.ts --so-meta --saida ../../resultados/exame-48/preregistro

# 2) Mévio: histórico (de apps/web), backtest e palpite (da raiz)
node --import tsx apps/web/evals/mevio-ocorrencias.ts --ate 47
npx tsx src/cli.ts backtest --ocorrencias data/ocorrencias.json --exames 44,45,46,47
npx tsx src/cli.ts palpitar --ocorrencias data/ocorrencias.json --exame 48 --decaimento <o escolhido> --saida resultados/exame-48/preregistro

# 3) pré-registro (da raiz; cobre os anexos já na pasta)
npx tsx src/cli.ts preregistrar --config config/exame-48.json --saida resultados/exame-48/preregistro

# 4) dia da prova
npx tsx src/cli.ts responder --prova data/exame-48/prova.json --config config/exame-48.json --saida resultados/exame-48
node --conditions=react-server --import tsx apps/web/evals/bench-amicus.ts --prova data/exame-48/prova.json --saida resultados/exame-48
npx tsx src/cli.ts selar --prova data/exame-48/prova.json --saida resultados/exame-48

# 5) gabarito e anotação dos fundamentos
npx tsx src/cli.ts pontuar --prova data/exame-48/prova.json --gabarito data/exame-48/gabarito-definitivo.json --saida resultados/exame-48 --leis data/leis-index.json
npx tsx src/cli.ts pontuar-palpite --palpites resultados/exame-48/preregistro --fundamentos data/exame-48/fundamentos-48.json
```

## 11. Histórico de versões do bench

- **v1.0 (30/12/2026, congelamento do 48º).** Prompt `bench-oab-f1-v2` (direito vigente na data do edital, item
  3.6.14.4); H2 descritiva; H2 por artigo distinto em cada questão, com conferência manual; motivo de parada gravado
  em cada resposta; sorteio da auditoria com semente externa; regras para falha técnica, modelo servido diferente do
  pedido, prazo e prova remarcada; dois avaliadores, um deles externo. Detalhes em `preregistro/48/PREREGISTRO.md`.
- **v0.1.1 (07/11/2026, depois do piloto do 47º).** Duas correções na métrica de fundamento, achadas ao
  conferir à mão os 4 "inexistentes" do piloto. São públicas e explicadas, e o placar das regras
  registradas (v0.1.0) continua publicado ao lado (`placar-definitivo-regras-v0.1.0.*`):
  1. Fundamento sem número de artigo ("não aplicável", "0", o nome da lei) passa a "não verificável".
     Não é citação de artigo, então não pode contar como artigo inventado.
  2. O índice de artigos passa a vir da Lei Seca reconstruída pela fonte oficial (normas.leg.br/SIGEN).
     A Lei Seca antiga não tinha artigos vigentes (ex.: CP art. 180-A), e isso acusava como inventado
     um artigo que existe.
  Antes da v0.1.1 (e antes do pré-registro do piloto), o parser passou a cortar a "descricao" do
  fundamento e a justificativa em vez de reprovar o formato.
- **v0.1.2 (07/11/2026).** Sufixo DUPLO de artigo (CP art. 359-M-A, Lei 15.402/2026, gravado "359-MA" na Lei Seca):
  `normalizarArtigo` passa a ler "359-M-A"/"359-MA" (antes virava "359-M" e acusaria inexistente) e a chave do Mévio
  aceita 1–2 letras. Recalculado o placar do piloto do 47º: idêntico (nenhuma citação com sufixo duplo).

