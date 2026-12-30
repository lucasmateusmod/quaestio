#!/usr/bin/env bash
# Reconstrói a prova do piloto do 47º a partir do PDF oficial da FGV e confere o selo.
#
# O repositório não republica o texto das questões (direitos da banca). Quem quiser conferir o selo baixa o caderno
# oficial, converte com o mesmo parser usado no piloto e verifica: o sha256 da prova reconstruída tem de ser
# 5a2fb7170367552ff7b0a1a8812d2c15c63ed189ca115389632013a9f6f2e798 e o hash-raiz do selo tem de conferir.
#
# Requisitos: Node >= 20, `npm install`, pdftotext (poppler-utils) e curl.
set -euo pipefail

RAIZ="$(cd "$(dirname "$0")/.." && pwd)"
FONTE="https://oab.fgv.br/arq/650/566837_ADVOGADO%20OAB(CNS01)%20Tipo%201.pdf"
ESPERADO="5a2fb7170367552ff7b0a1a8812d2c15c63ed189ca115389632013a9f6f2e798"
TMP="$(mktemp -d)"
trap 'rm -rf "$TMP"' EXIT

PDF="${1:-}"
if [ -z "$PDF" ]; then
  echo "Baixando o caderno Tipo 1 do 47º (FGV)..."
  curl -fsSL -o "$TMP/caderno.pdf" "$FONTE"
  PDF="$TMP/caderno.pdf"
fi

npx --prefix "$RAIZ" tsx "$RAIZ/tools/montar-exame.ts" --exame 47 --aplicada 2026-09-06 \
  --caderno "$PDF" --fonte-caderno "$FONTE" --saida "$TMP/exame-47"

OBTIDO="$(sha256sum "$TMP/exame-47/prova.json" | cut -d' ' -f1)"
if [ "$OBTIDO" != "$ESPERADO" ]; then
  echo "✗ A prova reconstruída não bate com a selada: $OBTIDO (esperado $ESPERADO)" >&2
  exit 1
fi
echo "✓ Prova reconstruída idêntica à selada ($OBTIDO)"

cp "$TMP/exame-47/prova.json" "$RAIZ/data/exame-47/prova.json"
cp "$TMP/exame-47/prova.json" "$RAIZ/resultados/exame-47-piloto/prova.json"
npx --prefix "$RAIZ" tsx "$RAIZ/src/cli.ts" verificar --saida "$RAIZ/resultados/exame-47-piloto"
