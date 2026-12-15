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
- o rate limiting, previsto na issue #17, vai limitar o abuso.

Um "login CSRF" só conseguiria pôr a vítima na conta do atacante, o que não expõe dados da vítima.

O logout **não** está excluído.
