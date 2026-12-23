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

## Demonstração na cloud: Cloudflare Pages, Render, Neon e Brevo

Grátis e sem depender do teu computador. O Pages serve o site e passa os pedidos `/api` à API no Render; a base de dados está no Neon e os emails saem pelo Brevo. Tem a conta de demonstração do README, com credenciais públicas: **só para demonstração**.

1. **Neon**: cria um projeto com o PostgreSQL 17, na região de Frankfurt, e copia o endereço da ligação (`postgresql://...`).
2. **Brevo**: em *Senders*, confirma o endereço que envia os emails. Em *SMTP & API > SMTP*, cria uma chave SMTP e copia também o login. Uma chave de API não serve.
3. **Render**: *New > Blueprint* e escolhe este repositório. O `render.yaml` cria a API e pede estes valores:

| Variável | Valor |
| --- | --- |
| `DOMAIN` | O domínio do site, sem `https://`, por exemplo `financeflow.pages.dev` |
| `DATABASE_URL` | O endereço do Neon, tal como foi copiado |
| `BREVO_LOGIN` e `BREVO_KEY` | O login e a chave SMTP |
| `MAILER_FROM` | `FinanceFlow <o-endereço-confirmado-no-brevo>` |

4. **Cloudflare Pages**: cria um projeto **Pages** (não um Worker) ligado a este repositório, com *Root directory* `frontend`, *Build command* `npm run build` e *Build output directory* `dist`. Nas variáveis:
   - `API_ORIGIN`: o endereço da API no Render, sem barra no fim (`https://....onrender.com`).
   - `PROXY_SECRET`, como segredo: o valor que o Render gerou, em *Environment*.
5. Se o Pages der outro domínio, corrige o `DOMAIN` no Render.

- Sem visitas durante 15 minutos, a API adormece. O visitante seguinte espera cerca de um minuto e vê "A acordar o servidor…".
- A conta de demonstração é reposta uma vez por dia, quando a API arranca. As contas dos visitantes ficam no Neon e não são apagadas automaticamente.
- O disco do Render é temporário: um CSV carregado e ainda não confirmado perde-se se a API adormecer, e os limites de tentativas recomeçam.
- A API recusa pedidos que não venham do Pages. Se tudo der 404, o `PROXY_SECRET` é diferente nos dois lados.
- Sem domínio próprio confirmado, o Brevo troca o endereço do remetente por um dos dele. Avisa quem se regista para ver o spam.

## Demonstração no teu computador, com o Tailscale

Para portefólio: grátis, sem servidor nem domínio e sem abrir portas. O [Tailscale Funnel](https://tailscale.com/docs/features/tailscale-funnel) dá um endereço fixo com HTTPS (`https://financeflow.A-TUA-REDE.ts.net`) que qualquer pessoa abre no browser. **Só funciona com o computador ligado, sem suspender, e com o Docker a correr.**

É a mesma demonstração da secção anterior, com base de dados própria, separada da de desenvolvimento. As credenciais são públicas: só dados fictícios.

1. Cria uma conta em [tailscale.com](https://tailscale.com). O plano grátis é só para uso pessoal.
2. Arranca a demonstração. Na primeira vez, o comando mostra um link para ligares esta máquina à tua conta, e espera:

```sh
docker/demo.sh up
```

3. Abre-a à internet. Na primeira vez, pode mostrar um link para autorizares o Funnel e os certificados HTTPS:

```sh
docker/demo.sh publish
```

4. No painel do Tailscale, em *Machines*, escolhe *Disable key expiry* nesta máquina. Sem isso, o acesso expira ao fim de 180 dias.

| Comando | O que faz |
| --- | --- |
| `docker/demo.sh unpublish` | Fecha o endereço à internet; a demonstração continua a correr |
| `docker/demo.sh status` | Mostra os containers e o que está publicado |
| `docker/demo.sh email` | Passa a enviar emails a sério; `email off` volta atrás |
| `docker/demo.sh down` | Para tudo e guarda os dados. O `up` seguinte volta a **abrir** o endereço, se não fizeste `unpublish` |

- Depois de mudares o código, repete o `up`.
- O nome da máquina e o da tua rede ficam num registo público de certificados. Para usar outro nome: `TAILSCALE_NAME=outro-nome docker/demo.sh up`, antes do primeiro login.
- Por omissão, os emails da demonstração só se leem neste computador, em `http://localhost:8026`. O utilizador e a palavra-passe estão no `MAILPIT_UI_AUTH` do `.env.demo.local`, que o primeiro `up` cria com segredos aleatórios. Quem se registar não recebe nada.
- Para os visitantes receberem os emails (confirmar a conta, recuperar a palavra-passe), usa uma conta Gmail **criada só para isto**: o endereço fica à vista de quem os recebe. Nessa conta, ativa a verificação em dois passos, cria uma [palavra-passe de aplicação](https://support.google.com/mail/answer/185833) e corre `docker/demo.sh email`. O Gmail limita os envios por dia. A partir daí guardas endereços de pessoas reais neste computador: as contas dos visitantes não são apagadas automaticamente.
- Outra aplicação no mesmo computador deve ter o seu próprio container do Tailscale, com outro nome: assim cada uma fica com o seu endereço e os seus cookies.

## Notas

- Mudar o `APP_SECRET` invalida os links de email já enviados, e os browsers conhecidos deixam de o ser. Não termina as sessões.
- Mudar o `POSTGRES_PASSWORD` no ficheiro não o muda numa base de dados que já existe: é preciso um `ALTER USER`.
- O servidor precisa de sair para a internet em HTTPS para o Have I Been Pwned (ver [architecture.md](architecture.md)). Sem isso, as palavras-passe divulgadas são aceites.
- Com outro proxy ou CDN à frente do Caddy, os limites por IP passam a ver o IP desse proxy. É preciso configurar `trusted_proxies` no Caddyfile.
