# Quaestio 48: pré-registro

> **Pré-registro do 48º Exame, congelado em 30/12/2026** com `cli.ts preregistrar`. O hash do `preregistro.json`, que
> cobre este texto, o protocolo, o código, a configuração e os anexos, está no depósito do Zenodo e no OpenTimestamps;
> o DOI e o hash ficam no README. Depois do congelamento, nada muda: uma correção vira versão nova, explicada
> (PROTOCOLO §6).
>
> Prova: 1ª fase do 48º Exame de Ordem, **10/01/2027, das 13h às 18h**. Gabarito preliminar até as 22h do mesmo dia
> (edital de 21/09/2026, itens 3.6.19.1 e 5.1).

## 1. Hipóteses

O resultado se publica seja qual for.

| | Hipótese | Teste |
|---|---|---|
| **H1** | O **Caio** (busca do AMICUS sobre os textos de 30/12/2026) fica acima da nota de corte (40/80). | Nota média das 3 rodadas, anuladas creditadas. |
| **H2** (descritiva) | Com o mesmo modelo base, quanto o Caio cita de artigo inexistente em comparação com o modelo puro. | Sem teste confirmatório. Publicamos a taxa de artigos inexistentes de cada um (artigo distinto por questão, conferido à mão) e o p do exato de Fisher bicaudal só como informação. Com 80 questões e poucas citações inventadas esperadas, o teste teria pouca chance de detectar diferença; por isso H2 não confirma nem refuta nada. O índice de artigos vem da mesma lei seca que alimenta a busca do Caio, o que é mais um motivo para não tratá-la como teste. |
| **H3** | Com o mesmo modelo base, o Caio **acerta mais** que o puro. | McNemar exato bicaudal, pareado por questão, só nas questões válidas (anuladas fora). Primária: a letra da maioria das 3 rodadas (sem maioria conta como erro). Secundária: a rodada 1. α = 0,05, com o sentido relatado. Não rejeitar não prova igualdade. |
| **H4** | O **Mévio** (aposta em 100 artigos) cobre mais questões que a linha de base de frequência. | Cobertura sobre a anotação humana dos fundamentos (2 anotadores, divergência decidida pelo externo), McNemar exato. O p é bicaudal; confirmada só com p < 0,05 e o Mévio à frente. |

H1 é um piso: o modelo base do Caio fez 71,3 de 80 no piloto do 47º. O resultado que informa é H3.

O teste de H3 e a medida de H2 rodam com `cli.ts comparar --a caio --b gpt-5.6-luna`, código coberto pelo hash. H3
detecta com razoável chance uma diferença líquida a partir de 6 a 8 questões; diferença menor não aparece como
significativa.

### Limitação do histórico do Mévio

O histórico do Mévio vem das questões de Exame ativas no banco do AMICUS, só com fundamento nas 10 normas do
protocolo: 603 questões de 43 Exames. Do 2º ao 22º há de 9 a 43 questões por Exame, do 23º ao 45º só de 4 a 8, o 46º
está completo, e o 1º, o 43º, o 45º e o 47º não têm nenhuma questão com fundamento nas 10 normas.

Por isso o backtest que fixa o decaimento só pôde ser feito no 46º (71 questões no escopo). Nele, dar mais peso às
provas recentes piorou a cobertura (d = 0,7: 26,8%; d = 0,85: 36,6%; d = 0,95: 42,3%), e a melhor escolha foi d = 1,
empatada com a frequência (43,7%). Com d = 1, o Mévio difere da linha de base só pela cota por matéria: H4 testa se
repartir as 100 vagas pelo peso de cada matéria cobre mais questões que a contagem simples. O backtest usa como
verdade os comentários do banco; a avaliação do 48º usa a anotação humana. Completar o histórico fica para o 49º.

**Análise exploratória (sem teste pré-registrado), vinda do piloto do 47º:** os modelos puros erram por lei
desatualizada. Na Q49 do 47º, todos os modelos lançados antes da prova usaram o quórum antigo de 3/4 do CC art. 1.076,
trocado por "mais da metade" pela Lei 14.451/2022. Medida: entre as questões que o modelo puro erra, quantas o Caio
acerta citando a redação vigente.

## 2. Participantes

São 13 modelos e o Caio. A lista fecha no congelamento; depois dele ninguém entra nem sai. Todos foram lançados antes do
congelamento, então nenhum viu a prova de 10/01/2027. O sufixo "-low" marca quem roda com raciocínio no menor esforço
aceito pelo provedor; os demais rodam sem raciocínio.

| Id no placar | Modelo pedido | Provedor | Raciocínio | Limite de tokens | Papel |
|---|---|---|---|---|---|
| caio | gpt-5.6-luna com a busca do Amicus | OpenAI | não | 1.200 | H1 a H3 |
| gpt-5.6-luna | gpt-5.6-luna | OpenAI | não | 1.200 | mesmo modelo sem a busca (H2, H3) |
| gpt-6-sol | gpt-6-sol | OpenAI | não | 1.200 | |
| gpt-6.1-sol-low | gpt-6.1-sol | OpenAI | low | 4.000 | |
| gpt-4o | gpt-4o (servido como gpt-4o-2024-08-06 em 29/12) | OpenAI | não | 1.200 | linha de base do piloto |
| claude-opus-5.5-low | anthropic/claude-opus-5.5 | OpenRouter | low | 4.000 | |
| claude-sonnet-5.5-low | anthropic/claude-sonnet-5.5 | OpenRouter | low | 4.000 | |
| gemini-4-argon-low | google/gemini-4-argon | OpenRouter | low | 4.000 | |
| qwen3.8-max-prime-low | qwen/qwen3.8-max-prime | OpenRouter | low | 4.000 | |
| deepseek-v4.1-flash | deepseek/deepseek-v4.1-flash | OpenRouter | não | 2.000 | |
| glm-5.3-flashx-legal-low | z-ai/glm-5.3-flashx-legal | OpenRouter | low | 4.000 | |
| kimi-k3.1-pro | moonshotai/kimi-k3.1-pro | OpenRouter | não | 2.000 | |
| mistral-large-4-low | mistralai/mistral-large-4-0 | OpenRouter | low | 16.000 | |
| sabia | S5 (Maritaca, lançado em 03/11/2026) | Maritaca | não | 1.200 | modelo brasileiro |

O Mévio não responde à prova: é a aposta de H4.

O prompt manda responder pelo direito vigente em 21/09/2026, data de publicação do edital do 48º, porque o item
3.6.14.4 do edital diz que lei que entrou em vigor depois dessa data e alterações posteriores não são cobradas.

Regras: 3 rodadas, o mesmo prompt `bench-oab-f1-v2`, sem ferramentas e sem busca na web (a config recusa `tools`,
`plugins` e modelo com `:online`). Configuração em [`config/exame-48.json`](../../config/exame-48.json). O preço do S5
está convertido de reais a R$ 5,50 por dólar; preço só afeta a coluna de custo.

**Versões.** Onde o provedor oferece identificador com data, a config usa esse identificador. Onde não oferece, o
pré-registro grava o alias e a lista de modelos do provedor no dia do congelamento. Em cada resposta ficam gravados o
modelo que a API disse ter respondido, o `system_fingerprint` (OpenAI) e o provedor que serviu (OpenRouter). No
OpenRouter o provedor não é fixado, porque a troca automática protege a execução de uma queda; em compensação, o
provedor que serviu cada resposta fica gravado e é publicado. No teste de 29/12, os 13 modelos responderam no formato
pedido (resultado arquivado com o pré-registro).

**Parâmetros.** A regra é rodar sem raciocínio estendido, como o Caio (`reasoning_effort: none`). No teste de 29/12,
sete modelos recusaram responder sem raciocínio; eles rodam no menor esforço que aceitaram ("low"), com limite de
4.000 tokens para caber o raciocínio (16.000 no Mistral: no teste de 30/12, com 10 questões do 47º, ele passou de 4.000
em 3 delas e os outros seis ficaram abaixo de 2.300), e sem `temperature` (que alguns provedores não aceitam junto com raciocínio). A
comparação entre os dois grupos não é de condições iguais, e o id de cada um no placar diz em qual grupo está. Nenhum
modelo roda no modo de raciocínio que o provedor oferece como o mais forte, e o placar diz isso. H3 e a medida de H2 não mudam:
o Caio e o gpt-5.6-luna puro rodam sem raciocínio, com os mesmos parâmetros. Uma trilha com raciocínio, se houver,
terá pré-registro próprio.

**Caio.** O Caio do placar é o do Amicus com os textos de 30/12/2026: a busca roda sobre uma cópia da base de
documentos (lei seca e material de estudo) tirada da produção nesse dia e guardada num banco local do operador. A
produção do Amicus continua recebendo correções para os alunos, mas o Caio da prova não as vê. Modelo base, parâmetros,
busca, prompt e o retrato da base (documentos e hash por tipo) ficam no `caio-meta.json` desta pasta. No dia, o
adaptador roda sobre a cópia com `--conferir` e para se modelo, parâmetros, busca, prompt ou retrato da base
diferirem. Se, mesmo assim, o hash do dia não bater com o pré-registrado, o Caio sai das análises (H1, H3 e a medida de
H2) e aparece no placar marcado, com a diferença explicada. Limitação: o índice de busca por semelhança é recriado na
cópia, e essa busca é aproximada, então um trecho recuperado pode às vezes diferir do que a produção traria com a mesma
base. No ensaio de 30/12, sobre a cópia, o Caio acertou as 2 questões do 47º que respondeu. O adaptador e o código da
busca rodam a partir do commit `841592e` do repositório do Amicus, cujo código de busca é o da produção em 30/12
(versão `69499f4`); mudanças posteriores na busca do site não entram no Caio da prova. O que o Caio tem a mais que os outros é a busca na base
do Amicus (lei seca e material de estudo, os tipos listados no `caio-meta.json`) e um parágrafo no prompt que
apresenta esse contexto; o prompt de tutor e as regras de
segurança do app não entram, e questões de Exame, provas de 2ª fase e respostas-modelo ficam fora da busca.

### Regras para o que der errado

- **Gabarito:** H3, H4 e a medida de H2 usam o gabarito definitivo. O placar com o preliminar é marcado como provisório e não
  declara vencedor.
- **Falha técnica:** questão sem resposta no momento do selo conta como errada. O placar mostra, por participante,
  quantas questões ficaram sem resposta por falha de API ou de rede. Se um participante tiver mais de 10% de questões
  sem resposta, ele aparece marcado e fica fora de qualquer comparação.
- **Modelo servido diferente do pedido:** fica gravado em cada resposta, e o placar marca o participante.
- **Prazo de 60 minutos:** a contagem começa na hora em que o caderno oficial aparece no site da FGV, registrada com
  captura de tela com hora. Se o selo passar de 60 minutos, publicamos a hora real e o motivo.
- **Análise secundária de H3** (rodada 1): descritiva, sem correção para múltiplos testes.
- **Artigo inexistente:** todo artigo que o índice marcar como inexistente é conferido à mão no texto oficial
  (Planalto) antes do placar final, e essa conferência decide. A unidade de H2 é o artigo distinto citado em cada
  questão: a mesma citação repetida nas 3 rodadas conta uma vez.
- **Prova anulada ou remarcada pela FGV:** o pré-registro vale para a nova data, desde que nenhum participante tenha
  sido lançado depois dele; se tiver, ele fica fora.

## 3. Dia da prova

Só se usa o caderno **oficial** da FGV. O selo sai em até 60 minutos depois da publicação. O roteiro está em
`tools/dia-da-prova.sh`: montar a prova a partir do PDF, conferir 10 questões à mão, responder em paralelo, selar e
publicar o hash.

O responder confere a config contra o pré-registro e recusa outra. As falhas transitórias (com retentativa) também
ficam gravadas, para que o número de chamadas no painel de cada provedor possa ser conferido.

**Auditoria humana.** 20 respostas da rodada 1 por participante, sorteadas com `cli.ts sortear-auditoria`, que usa
como semente o hash-raiz do selo. Ninguém conhece essa semente antes das respostas. São dois avaliadores, os mesmos
da auditoria e da anotação dos fundamentos do Mévio: Lucas Duarte, advogado (OAB/MG) e responsável pelo Amicus, e um
advogado ou advogada inscrito na OAB sem vínculo com o Amicus, cujo nome sai junto com o resultado. Os dois anotam
sem saber de qual participante é cada resposta, e a concordância entre eles (kappa) é publicada. Como o Lucas conhece
a aposta do Mévio e é dono do Caio, nas divergências vale a anotação do avaliador externo, que não pode ter visto a
aposta antes de anotar.

**Data externa.** O `preregistro.json` e a pasta dos anexos vão para o Zenodo, que dá data e DOI, e o hash vai para o
OpenTimestamps. Assim a data vale mesmo com o repositório ainda privado. O post datado é a terceira
cópia. O mesmo vale para o hash-raiz do selo no dia da prova.

Ensaio com o 47º, sem chamadas pagas: montar a prova levou 0,5 s, responder com 12 participantes simulados em paralelo
levou 0,3 min e selar 2.880 respostas levou 0,4 s. O 48º tem 14 participantes e 3.360 respostas. Pelo piloto, um
modelo sem raciocínio leva cerca de 2 minutos para 240 chamadas; os sete com raciocínio levam mais. O mais lento no
teste de 30/12 foi o Mistral, com 52 segundos por questão; por isso cada participante faz 8 chamadas ao mesmo tempo e
cada chamada pode esperar até 300 segundos. A estimativa,
contando a conferência humana, é de 35 a 50 minutos até o selo. O roteiro repete as chamadas que falharem até o
prazo, e há uma conexão de internet reserva.

## 4. Linha do tempo

| Quando | O quê |
|---|---|
| Até o congelamento | Índice de artigos da Lei Seca oficial, aposta do Mévio, retrato do corpus do Caio e resultado do teste de chamadas, todos dentro da pasta do pré-registro |
| 30/12/2026, congelamento | Pré-registro publicado: depósito no Zenodo, OpenTimestamps, tag no GitHub, repositório aberto e post com o hash |
| 03/01/2027 | Ensaio cronometrado com as chaves reais, com o Caio sobre a cópia da base de 30/12 |
| 10/01/2027, caderno oficial | Execução e selo em até 60 minutos |
| Gabarito preliminar | Placar provisório |
| 27/01/2027, gabarito definitivo | Placar final, auditoria humana e anotação dos fundamentos (H4) |

## 5. Fora deste pré-registro

**Tício (2ª fase, 28/02/2027):** a correção de peças precisa de correções humanas reais para comparar e terá
pré-registro próprio.
