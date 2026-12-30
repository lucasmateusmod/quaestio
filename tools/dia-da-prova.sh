#!/usr/bin/env bash
# Roteiro do DIA DA PROVA do Quaestio (Plano B: caderno oficial, selo em até 60 min). Rode da raiz deste repositório.
#
#   bash tools/dia-da-prova.sh <exame> <aplicada AAAA-MM-DD> <caderno.pdf> <url do caderno> <config.json> [paralelo]
#
# Chaves só por variável de ambiente (OPENAI_API_KEY, OPENROUTER_API_KEY, MARITACA_API_KEY...). Atrás de proxy,
# exporte NODE_USE_ENV_PROXY=1. A config tem de ser a pré-registrada: o responder recusa outra.
#
# O Caio (RAG do AMICUS) roda no repositório do AMICUS, com o modelo e a busca da produção, mas com DATABASE_URL
# apontando para o banco LOCAL da cópia da base de 30/12 (nunca a produção). Antes do passo 4, gere lá o retrato da
# base e as respostas e aponte as duas pastas abaixo (o selo cobre os dois):
#   node --conditions=react-server --import tsx apps/web/evals/bench-amicus.ts --so-meta --saida <dir>
#   node --conditions=react-server --import tsx apps/web/evals/bench-amicus.ts --prova <prova.json> --saida <dir> \
#     --conferir <caio-meta.json do pré-registro>
#   export CAIO_RESPOSTAS=<dir>/respostas/caio.jsonl CAIO_META=<dir>/caio-meta.json
set -euo pipefail

EXAME="${1:?exame}"; APLICADA="${2:?data}"; CADERNO="${3:?caderno.pdf}"; URL="${4:?url}"; CONFIG="${5:?config}"
PARALELO="${6:-8}"
DADOS="data/exame-${EXAME}"
SAIDA="resultados/exame-${EXAME}"
PRE="${SAIDA}/preregistro/preregistro.json"
t0=$(date +%s)
passo() { echo; echo "== [$(( $(date +%s) - t0 ))s] $*"; }

[ -f "$PRE" ] || { echo "Falta o pré-registro em $PRE"; exit 1; }

echo "Hora em que o caderno oficial apareceu no site da FGV (guarde a captura de tela com a hora): "
read -r HORA_CADERNO
mkdir -p "$SAIDA"; echo "$HORA_CADERNO" > "$SAIDA/hora-caderno.txt"

passo "1/6 montar a prova a partir do PDF oficial"
npx tsx tools/montar-exame.ts --exame "$EXAME" --aplicada "$APLICADA" --caderno "$CADERNO" --fonte-caderno "$URL" --saida "$DADOS"

passo "2/6 CONFERÊNCIA HUMANA: abra $DADOS/prova.json e confira 10 questões ao acaso contra o PDF (Enter para seguir)"
read -r _

passo "3/6 responder (participantes em paralelo: $PARALELO; a config é conferida contra o pré-registro)"
# Repete enquanto houver erro (queda de rede ou de provedor): a retomada só refaz o que falhou. Até 5 passadas.
for tentativa in 1 2 3 4 5; do
  npx tsx src/cli.ts responder --prova "$DADOS/prova.json" --config "$CONFIG" --preregistro "$PRE" --saida "$SAIDA" --paralelo "$PARALELO" | tee "/tmp/quaestio-responder-$tentativa.log"
  if ! grep -Eq "[1-9][0-9]* erros" "/tmp/quaestio-responder-$tentativa.log"; then break; fi
  echo "Ainda há erros. Confira a internet (use a conexão reserva se preciso). Nova passada em 60 s (Ctrl+C para parar e selar assim)."
  sleep 60
done
cp "$CONFIG" "$SAIDA/config-usada.json"

passo "4/6 Caio: copiar as respostas e o retrato do corpus do dia (gerados no repositório do AMICUS)"
if [ -n "${CAIO_RESPOSTAS:-}" ] && [ -n "${CAIO_META:-}" ]; then
  cp "$CAIO_RESPOSTAS" "$SAIDA/respostas/caio.jsonl"
  cp "$CAIO_META" "$SAIDA/caio-meta-dia.json"
else
  echo "⚠ CAIO_RESPOSTAS ou CAIO_META ausente: o selo sai sem o Caio. Enter para seguir assim, Ctrl+C para parar."
  read -r _
fi

passo "5/6 selar (prova + respostas + config + retrato do dia)"
npx tsx src/cli.ts selar --prova "$DADOS/prova.json" --saida "$SAIDA"

passo "6/6 commit local. Publique o HASH-RAIZ acima no post datado e no carimbo de tempo externo (ver o pré-registro)"
git add "$DADOS" "$SAIDA"
git commit -m "Respostas seladas do ${EXAME}º Exame"
echo "Push quando decidir: git push origin HEAD"

echo; echo "Concluído em $(( ($(date +%s) - t0) / 60 )) min. Placar só depois do gabarito: cli.ts pontuar e cli.ts comparar."
