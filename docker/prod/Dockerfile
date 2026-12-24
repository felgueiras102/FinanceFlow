# Imagens de produção. O contexto é a raiz do repositório; o que lá entra está em Dockerfile.dockerignore.

FROM php:8.5-fpm AS php
COPY --from=mlocati/php-extension-installer /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions pdo_pgsql intl opcache zip
WORKDIR /var/www/html

FROM php AS vendor
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
ENV APP_ENV=prod COMPOSER_ALLOW_SUPERUSER=1
RUN apt-get update && apt-get install -y --no-install-recommends unzip && rm -rf /var/lib/apt/lists/*
COPY backend/composer.json backend/composer.lock backend/symfony.lock ./
RUN composer install --no-dev --no-scripts --no-autoloader --no-interaction --no-progress --prefer-dist
COPY backend/ ./
RUN composer dump-autoload --no-dev --classmap-authoritative

FROM php AS api
RUN mv "$PHP_INI_DIR/php.ini-production" "$PHP_INI_DIR/php.ini"
COPY backend/docker/php/uploads.ini docker/prod/php.ini /usr/local/etc/php/conf.d/
COPY docker/prod/php-fpm.conf /usr/local/etc/php-fpm.d/zz-prod.conf
COPY --from=vendor /var/www/html ./
# O código é do root: um processo comprometido não o consegue mudar. Só var/ é do www-data.
# .env.local.php substitui os ficheiros .env (que não entram na imagem): sem segredos, só o ambiente.
RUN printf "<?php\n\nreturn ['APP_ENV' => 'prod', 'APP_DEBUG' => '0', 'APP_SHARE_DIR' => 'var/share'];\n" > .env.local.php \
    && mkdir -p var/cache var/imports var/share && chown -R www-data:www-data var
USER www-data
# Valores falsos, só para compilar a cache: os verdadeiros são lidos quando o container arranca.
RUN APP_SECRET=build DATABASE_URL="postgresql://build:build@localhost/build?serverVersion=17&charset=utf8" \
    MAILER_DSN=null://null MAILER_FROM=build@localhost FRONTEND_URL=https://localhost DEFAULT_URI=https://localhost \
    TRUSTED_PROXIES=private_ranges php bin/console cache:warmup --no-debug

FROM node:26-alpine AS spa
WORKDIR /app
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci --no-audit --no-fund
COPY frontend/ ./
RUN npm run build

FROM caddy:2-alpine AS web
COPY docker/prod/Caddyfile /etc/caddy/Caddyfile
COPY docker/prod/security-headers.conf /tmp/security-headers.conf
# Uma só lista de cabeçalhos: as linhas "add_header Nome "valor" always;" passam ao formato do Caddy.
RUN sed -n 's/^add_header \([^ ]*\) \(".*"\) always;$/\1 \2/p' /tmp/security-headers.conf > /etc/caddy/security-headers.caddy \
    && test "$(wc -l < /etc/caddy/security-headers.caddy)" -eq "$(grep -c '^add_header' /tmp/security-headers.conf)" \
    && rm /tmp/security-headers.conf \
    && DOMAIN=localhost ACME_EMAIL=build@localhost caddy validate --config /etc/caddy/Caddyfile
COPY --from=spa /app/dist /srv

FROM caddy:2-alpine AS caddy-bin
# a cópia perde a permissão especial para portas abaixo de 1024, que aqui não é precisa
RUN cp /usr/bin/caddy /caddy

# A API num só container, para o Render (render.yaml). Tem de ser a última: o Render constrói sempre o
# último passo deste ficheiro. O docker-compose.prod.yml escolhe os seus pelo nome.
FROM api AS render
COPY --from=caddy-bin /caddy /usr/local/bin/caddy
ENV XDG_DATA_HOME=/tmp XDG_CONFIG_HOME=/tmp
COPY docker/prod/render/Caddyfile /etc/caddy/Caddyfile
COPY docker/prod/render/php.conf /usr/local/etc/php-fpm.d/zzz-render.conf
# --chmod: a permissão de execução não pode depender do que o Git guardou
COPY --chmod=755 docker/prod/render/start.sh /usr/local/bin/start-render
RUN PROXY_SECRET=build DOMAIN=localhost caddy validate --config /etc/caddy/Caddyfile --adapter caddyfile
# o php-fpm pede SIGQUIT para parar; aqui quem recebe o sinal é o start.sh
STOPSIGNAL SIGTERM
CMD ["start-render"]
