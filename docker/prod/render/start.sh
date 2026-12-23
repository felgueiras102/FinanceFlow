#!/bin/bash
# Arranque da API no Render (docs/deploy.md). O disco é apagado e isto repete-se sempre que o servidor
# acorda, por isso não pode depender de nada que tenha ficado gravado fora da base de dados.
set -euo pipefail

: "${DOMAIN:?falta o domínio do site, sem https://}"
: "${PROXY_SECRET:?falta o segredo partilhado com o Cloudflare Pages}"
: "${DATABASE_URL:?falta a ligação ao Neon}"
: "${APP_SECRET:?}" "${MAILER_FROM:?}"

# O Neon mostra primeiro o endereço "-pooler", que não serve: os bloqueios das sessões precisam de uma
# ligação direta. Os parâmetros do endereço dão lugar a estes, mais exigentes: verificam o certificado.
DATABASE_URL=${DATABASE_URL%%\?*}
export DATABASE_URL="${DATABASE_URL/-pooler./.}?charset=utf8"
export PGSSLMODE=${PGSSLMODE:-verify-full} PGSSLROOTCERT=${PGSSLROOTCERT:-system}

# Porta 2525: o plano grátis do Render bloqueia a 25, a 465 e a 587.
if [ -z "${MAILER_DSN:-}" ]; then
  : "${BREVO_LOGIN:?falta o login SMTP do Brevo}" "${BREVO_KEY:?falta a chave SMTP do Brevo}"
  MAILER_DSN=$(php -r 'printf("smtp://%s:%s@smtp-relay.brevo.com:2525?require_tls=true", rawurlencode(getenv("BREVO_LOGIN")), rawurlencode(getenv("BREVO_KEY")));')
fi
export MAILER_DSN FRONTEND_URL="https://$DOMAIN" DEFAULT_URI="https://$DOMAIN"
export TRUSTED_PROXIES=REMOTE_ADDR   # só o Caddy deste container fala com o PHP

php bin/console doctrine:migrations:migrate --no-interaction --allow-no-migration
php bin/console app:demo:seed --daily

# O que o worker faz noutras instalações. Aqui corre logo ao acordar e depois de hora a hora.
jobs_loop() {
  while true; do
    php bin/console app:recurrence:run-once || true
    php bin/console app:import:expire || true
    sleep 3600
  done
}

php-fpm &
caddy run --config /etc/caddy/Caddyfile --adapter caddyfile &
trap 'kill $(jobs -p) 2>/dev/null' TERM INT
jobs_loop &
# se o PHP ou o Caddy pararem, o container para também e o Render volta a arrancá-lo
wait -n
status=$?
kill $(jobs -p) 2>/dev/null || true
exit "$status"
