#!/bin/sh
# Mantém o ambiente local em dia depois de `git pull` ou troca de branch.
# Chamado por .githooks/post-merge e .githooks/post-checkout; ativado pelo script
# `prepare` do package.json, que roda sozinho em todo `npm install` / `npm ci`.
#
# Não toca em nenhum banco. Migration nova é só AVISADA: quem aplica é o Mario,
# com `npm run migrar:homologacao` e `npm run migrar:producao` 
#

de="$1"
para="$2"
[ -z "$de" ] || [ -z "$para" ] || [ "$de" = "$para" ] && exit 0

mudou() {
  git diff --name-only "$de" "$para" -- "$@" | grep -q .
}

if mudou package-lock.json; then
  echo ""
  echo "[gestao-contabil] Dependências mudaram. Rodando npm ci..."
  if ! npm ci --no-audit --no-fund; then
    echo "[gestao-contabil] npm ci FALHOU. Feche o servidor de desenvolvimento e rode 'npm ci' à mão."
  fi
fi

# As chaves vivem só em .env.homologacao.local e .env.producao.local.
if mudou .env.example; then
  for arquivo in .env.homologacao.local .env.producao.local; do
    [ -f "$arquivo" ] || continue
    faltando=$(grep -oE '^[A-Z0-9_]+=' .env.example | tr -d '=' | while read -r v; do
      # Só a homologação tem estas; E2E_BASE_URL é opcional.
      case "$arquivo:$v" in
        .env.producao.local:BANCO_URL_MIGRACOES|.env.producao.local:DATABASE_URL|*:E2E_BASE_URL) continue ;;
      esac
      grep -qE "^$v=" "$arquivo" || echo "  - $v"
    done)
    if [ -n "$faltando" ]; then
      echo ""
      echo "[gestao-contabil] .env.example ganhou variáveis que o seu $arquivo não tem:"
      echo "$faltando"
    fi
  done
fi

if mudou supabase/migrations database.md; then
  pendentes=$(grep -E '^### [0-9]{4}_.*\.sql' database.md | grep -v 'APLICADO' | sed 's/^### /  - /')
  echo ""
  echo "[gestao-contabil] Chegaram mudanças de banco (supabase/migrations, database.md)."
  if [ -n "$pendentes" ]; then
    echo "  Blocos PENDENTES em database.md — só o Mario aplica, com 'npm run migrar:homologacao' e depois 'npm run migrar:producao':"
    echo "$pendentes"
  fi
  echo "  Enquanto não estiverem aplicados, o código novo pode falhar contra o banco."
fi

exit 0
