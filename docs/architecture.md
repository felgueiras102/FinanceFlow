# Arquitetura

## Proteção CSRF

A autenticação usa um cookie de sessão, que o browser envia sozinho. Por isso, os pedidos que alteram estado têm de provar que vêm da nossa app.

- Todos os `POST`, `PUT`, `PATCH` e `DELETE` em `/api/v1/*` exigem o header `X-CSRF-Token`. Sem ele, ou com um valor inválido, a resposta é `403`.
- O token obtém-se em `GET /api/v1/auth/csrf` e fica ligado à sessão.
- O login e o logout invalidam o token: depois de cada um é preciso pedir outro.
- A validação está em `App\Shared\UI\Http\ApiCsrfListener`, que corre antes da firewall para proteger também o logout.

### Exceções

`POST /api/v1/auth/login` e `POST /api/v1/auth/register` não exigem token:

- antes deles não há uma sessão autenticada que um atacante possa usar;
- o cookie `SameSite=Lax` impede o browser de o enviar em POSTs de outros sites;
- o rate limiting limita o abuso (ver abaixo).

Um "login CSRF" só conseguiria pôr a vítima na conta do atacante, o que não expõe dados da vítima.

O logout **não** está excluído.

## Rate limiting

Os limites estão em `backend/config/packages/rate_limiter.yaml`. Acima do limite, a resposta é `429` com o header `Retry-After`.

| Endpoint | Limite |
| --- | --- |
| Login | 5 tentativas por email e 50 por IP, a cada 15 minutos |
| Registo | 5 pedidos por IP e por hora |
| Recuperação de palavra-passe | 5 pedidos e 5 confirmações por IP, a cada 15 minutos |
| Reenvio da verificação de email | 3 por utilizador e por hora |

- Um login certo repõe o limite do email, mas não apaga as tentativas do IP. Assim, um atacante com conta própria não consegue repor o limite.
- O limite por email não depende do IP. Por isso, quem falhar 5 vezes com o email de outra pessoa bloqueia o login dessa pessoa até 15 minutos.
- Atrás de um proxy é preciso definir `SYMFONY_TRUSTED_PROXIES`. Sem isso, todos os utilizadores partilham o IP do proxy e o mesmo limite.
