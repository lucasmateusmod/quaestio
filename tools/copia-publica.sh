#!/usr/bin/env bash
# Monta a cópia pública do Quaestio a partir da tag do pré-registro, com um commit só.
# Fica de fora o que não se republica: trechos do caderno e gabaritos da FGV usados nos testes do leitor de PDF
# (tools/fixtures) e o teste que depende deles. Nada disso entra no hash do código, então o pré-registro confere igual.
#
# Uso: tools/copia-publica.sh <tag> <pasta-destino>
# Depois: conferir a saída, criar o repositório público e dar push (só com o sim do responsável).
set -euo pipefail
TAG="${1:?tag do pré-registro}"
DEST="${2:?pasta de destino (vazia)}"
ORIGEM="$(git rev-parse --show-toplevel)"
COMMIT="$(git rev-parse "$TAG^{commit}")"

if [ -e "$DEST" ] && [ -n "$(ls -A "$DEST" 2>/dev/null)" ]; then echo "A pasta $DEST não está vazia." >&2; exit 1; fi
mkdir -p "$DEST"
git -C "$ORIGEM" archive "$TAG" | tar -x -C "$DEST"
rm -r "$DEST/tools/fixtures" "$DEST/tools/caderno-fgv.test.ts"

cd "$DEST"
if grep -rIl --exclude-dir=node_modules -E "(sk-[A-Za-z0-9_-]{20,}|sk-or-v1-[A-Za-z0-9]{20,})" . ; then
  echo "Possível chave de API nos arquivos acima. Pare e confira." >&2; exit 1
fi
npm ci --silent
PRE="$(ls resultados/exame-48/preregistro/preregistro.json)"
npx tsx src/cli.ts conferir-codigo --preregistro "$PRE"
npm test --silent

git init -q -b main
git add -A
git commit -q -m "Quaestio, pré-registro do 48º Exame (${TAG})

Cópia pública com histórico próprio. O desenvolvimento foi feito num repositório privado; o
pré-registro grava o commit privado ${COMMIT}. O hash do código e dos textos confere com o
pré-registrado (tools: npx tsx src/cli.ts conferir-codigo --preregistro ${PRE}).
Código e textos escritos com assistência de IA (Claude, da Anthropic), sob direção e revisão
do responsável."
git tag "$TAG"
echo "Cópia pública pronta em $DEST (commit $(git rev-parse --short HEAD), tag $TAG). Nada foi publicado."
