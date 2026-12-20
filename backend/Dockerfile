FROM php:8.5-fpm
COPY --from=mlocati/php-extension-installer /usr/bin/install-php-extensions /usr/local/bin/
RUN install-php-extensions pdo_pgsql intl opcache zip
COPY --from=composer:2 /usr/bin/composer /usr/bin/composer
COPY docker/php/uploads.ini /usr/local/etc/php/conf.d/uploads.ini

# Run as the host user (uid/gid 1000) so files created through the bind mount stay editable.
RUN usermod -u 1000 www-data && groupmod -g 1000 www-data
ENV COMPOSER_HOME=/tmp/composer

WORKDIR /var/www/html
USER www-data
