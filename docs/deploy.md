# Pôr a FinanceFlow em produção

Um servidor com Docker corre tudo: a base de dados, a API, o worker e o Caddy, que serve o site e trata do HTTPS.

## Antes de começar

- Um servidor Linux com Docker e o plugin Compose.
- Um domínio com o registo DNS (A e, se houver, AAAA) a apontar para o servidor.
- As portas 80 e 443 abertas. Sem a 80, o certificado pode não ser emitido.
- Um serviço de email (SMTP). **Sem ele ninguém consegue criar conta**: só se entra depois de abrir o link enviado por email.

## Primeira vez

```sh
cp .env.prod.example .env.prod.local
chmod 600 .env.prod.local
# preenche o ficheiro; os dois segredos geram-se com: openssl rand -hex 32
docker compose --env-file .env.prod.local -f docker-compose.prod.yml up -d --build
```

Se faltar uma variável, o comando para e diz qual.

Para confirmar:

```sh
docker compose --env-file .env.prod.local -f docker-compose.prod.yml ps
curl https://O-TEU-DOMINIO/api/v1/health    # {"status":"ok"}
```

Depois cria uma conta no site e confirma que o email chega e não vai para o spam.

## Atualizar

Faz primeiro uma cópia de segurança. Depois, com o código novo na pasta, repete o `up -d --build`: o serviço `migrate` atualiza a base de dados antes de a API arrancar. Se falhar, a API e o worker não arrancam.

## Cópias de segurança

O Docker não as faz. Agenda este comando e guarda o ficheiro **fora** do servidor:

```sh
docker compose --env-file .env.prod.local -f docker-compose.prod.yml exec -T postgres pg_dump -U app -Fc financeflow > financeflow.dump
```

As contas apagadas pelos utilizadores continuam nas cópias antigas: decide durante quanto tempo as guardas.

`docker compose down -v` apaga a base de dados. Para parar tudo, usa `down` sem o `-v`.

## Demonstração pública

O `docker-compose.demo.yml` acrescenta uma conta com 12 meses de dados fictícios, reposta em cada arranque e de 24 em 24 horas, e uma caixa de email própria. **Só para uma demonstração: as credenciais dessa conta são públicas** (estão no [README](../README.md)).

1. Cria também um registo DNS para `mail.O-TEU-DOMINIO`, a apontar para o mesmo servidor.
2. No `.env.prod.local`, define `MAILER_DSN=smtp://mailpit:1025` e `MAILPIT_UI_AUTH=admin:PALAVRA-PASSE`.
3. Arranca com os dois ficheiros, e usa-os também em todos os outros comandos:

```sh
docker compose --env-file .env.prod.local -f docker-compose.prod.yml -f docker-compose.demo.yml up -d --build
```

- Nenhum email sai para a internet. Quem se registar na demonstração não recebe nada: o link de confirmação lê-se em `https://mail.O-TEU-DOMINIO`, com o `MAILPIT_UI_AUTH`.
- Quem entra pode mudar ou apagar os dados, e até a própria conta. Para a repor já: `... restart demo`.
- A reposição só toca na conta de demonstração. As contas registadas pelos visitantes ficam.

## Notas

- Mudar o `APP_SECRET` invalida os links de email já enviados, e os browsers conhecidos deixam de o ser. Não termina as sessões.
- Mudar o `POSTGRES_PASSWORD` no ficheiro não o muda numa base de dados que já existe: é preciso um `ALTER USER`.
- O servidor precisa de sair para a internet em HTTPS para o Have I Been Pwned (ver [architecture.md](architecture.md)). Sem isso, as palavras-passe divulgadas são aceites.
- Com outro proxy ou CDN à frente do Caddy, os limites por IP passam a ver o IP desse proxy. É preciso configurar `trusted_proxies` no Caddyfile.
