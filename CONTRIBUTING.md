# Como contribuir com o Quaestio

O Quaestio só tem valor se for difícil de maquiar. Por isso a crítica é a contribuição mais útil.

## Antes do congelamento do pré-registro
- **Crítica ao protocolo:** abra uma issue com o modelo "Crítica ao protocolo". Diga qual regra, o problema e o que
  propõe. Toda crítica recebe resposta pública, e o que mudar entra no changelog com crédito a quem apontou.
- **Novo participante:** use o modelo "Propor participante". Vale para qualquer modelo acessível por API até a data do
  congelamento. A convocação é igual para todos e nenhum provedor tem tratamento especial.

## Depois do selo
- **Erro no placar:** use o modelo "Erro no placar". Mostre a questão, o arquivo e o cálculo. Resposta em até 48 horas.
- Respostas seladas não mudam. Correção de método vira versão nova do placar, com o anterior mantido.

## Código
- `npm test` e `npm run typecheck` precisam passar.
- Chaves de API nunca entram em arquivo. Use variável de ambiente.
- Não suba o texto das questões. O repositório publica número, letra, hash e trechos curtos de teste.
