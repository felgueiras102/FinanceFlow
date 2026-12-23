#!/usr/bin/env bash
# A demonstração pública neste computador, com o Tailscale Funnel (docs/deploy.md).
#   docker/demo.sh up          arranca tudo, ainda sem acesso pela internet
#   docker/demo.sh publish     abre o endereço à internet (fica aberto nos arranques seguintes)
#   docker/demo.sh unpublish   fecha-o; a demonstração continua a correr
#   docker/demo.sh status      mostra os containers e o que está publicado
#   docker/demo.sh down        para tudo e guarda os dados
#   docker/demo.sh email       passa a enviar emails a sério, por uma conta Gmail (email off: volta atrás)
set -euo pipefail
cd "$(dirname "$0")/.."

ENV_FILE=.env.demo.local   # o Git ignora-o

compose() {
  docker compose --env-file "$ENV_FILE" -p financeflow-demo \
    -f docker-compose.prod.yml -f docker-compose.demo.yml -f docker-compose.tailscale.yml "$@"
}
tailscale() { compose exec -T tailscale tailscale "$@"; }
# O primeiro valor de texto de um campo do "tailscale status --json" (os desta máquina vêm antes dos outros).
field() { sed -n "s/^ *\"$1\": \"\(.*\)\",*$/\1/p" <<<"$2" | head -n 1; }

create_env() {
  [ -f "$ENV_FILE" ] && return
  (
    umask 077
    cat > "$ENV_FILE" <<EOF
# Criado pelo docker/demo.sh, só para a demonstração. Os segredos são aleatórios.
# DOMAIN é preenchido depois do login no Tailscale; não há certificados do Let's Encrypt.
DOMAIN=localhost
ACME_EMAIL=nao-usado@localhost
APP_SECRET=$(openssl rand -hex 32)
POSTGRES_PASSWORD=$(openssl rand -hex 32)
MAILER_DSN=smtp://mailpit:1025
MAILER_FROM=demo@financeflow.test
MAILPIT_UI_AUTH=demo:$(openssl rand -hex 16)
EOF
  )
}

# Espera pelo login no Tailscale e guarda o endereço desta máquina no DOMAIN.
login() {
  local status url shown='' domain
  for _ in $(seq 450); do
    status=$(tailscale status --json 2>/dev/null || true)
    if [ "$(field BackendState "$status")" = Running ]; then
      domain=$(field DNSName "$status")
      [ -n "$domain" ] || { echo "O Tailscale não deu um nome a esta máquina: ativa o MagicDNS." >&2; exit 1; }
      sed -i "s/^DOMAIN=.*/DOMAIN=${domain%.}/" "$ENV_FILE"
      return
    fi
    url=$(field AuthURL "$status")
    if [ -n "$url" ] && [ "$url" != "$shown" ]; then
      echo "Abre este endereço para ligar a máquina à tua conta do Tailscale: $url"
      shown=$url
    fi
    sleep 2
  done
  echo "Sem login no Tailscale ao fim de 15 minutos. Repete o comando." >&2
  exit 1
}

set_env() { # nome, valor (sem plicas); só com comandos internos do bash recebe a palavra-passe
  local rest
  rest=$(grep -v "^$1=" "$ENV_FILE")
  printf '%s\n' "$rest" "$1='$2'" > "$ENV_FILE"
}

# Pede a conta e a palavra-passe de aplicação aqui, no terminal: não ficam no histórico nem nos processos.
email_on() {
  local address password
  read -rp 'Conta Gmail só para a demonstração: ' address
  [[ "$address" =~ ^[A-Za-z0-9.]+@gmail\.com$ ]] || { echo "Tem de ser um endereço @gmail.com." >&2; exit 1; }
  read -rsp 'Palavra-passe de aplicação (16 letras, não aparecem): ' password
  echo
  password=${password//[[:space:]]/}
  [[ "$password" =~ ^[a-z]{16}$ ]] || { echo "Não é uma palavra-passe de aplicação: são 16 letras minúsculas." >&2; exit 1; }
  set_env MAILER_DSN "smtp://${address/@/%40}:$password@smtp.gmail.com:587?require_tls=true"
  set_env MAILER_FROM "FinanceFlow <$address>"
  compose up -d
  echo "A enviar um email de teste para $address..."
  if compose exec -T api php bin/console mailer:test "$address" --from="$address" --subject='FinanceFlow: teste' </dev/null; then
    echo "Enviado. Confirma que chegou à caixa de entrada."
  else
    echo "O Gmail recusou. Confirma a conta e a palavra-passe e repete, ou volta atrás com: docker/demo.sh email off" >&2
    exit 1
  fi
}

email_off() {
  set_env MAILER_DSN smtp://mailpit:1025
  set_env MAILER_FROM demo@financeflow.test
  compose up -d
  echo "Os emails voltam a ficar só neste computador, em http://localhost:8026."
}

domain() { sed -n 's/^DOMAIN=//p' "$ENV_FILE"; }

healthy() {
  compose exec -T web wget -q -O /dev/null --header "Host: $(domain)" http://127.0.0.1/api/v1/health 2>/dev/null
}

case "${1:-}" in
  publish | unpublish | status | down | email)
    [ -f "$ENV_FILE" ] || { echo "Primeiro: docker/demo.sh up" >&2; exit 1; }
    ;;
esac

case "${1:-}" in
  up)
    create_env
    compose up -d tailscale
    login
    compose up -d --build
    for _ in $(seq 60); do
      if healthy; then
        echo "A demonstração está a correr. Para a abrir à internet: docker/demo.sh publish"
        exit 0
      fi
      sleep 2
    done
    echo "A API não respondeu. Vê os registos: docker logs financeflow-demo-api-1" >&2
    exit 1
    ;;
  publish)
    healthy || { echo "A demonstração não está a responder. Primeiro: docker/demo.sh up" >&2; exit 1; }
    # na primeira vez mostra um link para autorizar o Funnel na conta, e espera
    tailscale funnel --bg 80
    echo "Pública em https://$(domain)"
    ;;
  unpublish) tailscale funnel reset && echo "Fechada à internet." ;;
  status)
    compose ps
    tailscale funnel status
    ;;
  down) compose down ;;
  email) if [ "${2:-}" = off ]; then email_off; else email_on; fi ;;
  *) sed -n '2,9s/^# \{0,1\}//p' "$0"; exit 1 ;;
esac
