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

## Ledger

### Transações

- O montante é sempre positivo: a direção vem do `type`. A base de dados garante-o com um `CHECK (amount > 0)`.
- A moeda é copiada da conta.
- O `kind` da categoria tem de corresponder ao `type`. Contas e categorias arquivadas não aceitam transações novas.

### Arquivar categorias

- As categorias nunca se apagam: arquivam-se com `POST /api/v1/categories/{id}/archive`.
- Com `reassignToCategoryId`, as transações passam para a categoria destino. Mover e arquivar acontecem na mesma transação de base de dados.
- Sem destino, as transações ficam ligadas à categoria arquivada.
- O destino tem de ser do mesmo utilizador (senão, `404`). Tem também de ter o mesmo `kind`, estar ativo e ser diferente da origem (senão, `422`).
- Uma categoria com subcategorias ativas não se arquiva e responde `409`. É preciso arquivar ou mover primeiro as subcategorias.
- Uma categoria arquivada não aceita subcategorias novas (`422`).
- `GET /api/v1/categories` só devolve as ativas. Com `?includeArchived=true`, devolve todas.

## Isolamento por utilizador

Um utilizador só acede aos seus recursos. Um recurso de outro utilizador responde `404`, como se não existisse. Um `403` confirmaria que o ID é válido.

- Todas as entidades com dono implementam `App\Shared\Domain\UserOwned`. A relação com o dono chama-se sempre `user`.
- O código da API carrega estas entidades com `findOwned($id, $user)`, do trait `App\Shared\Infrastructure\Doctrine\FindsOwned`. Nunca usa `find($id)`.
- As listas e as consultas em SQL também filtram por `user_id`.
- O `OwnerVoter` (`VIEW` e `EDIT`) é uma segunda verificação. Se recusar, o controller responde também `404`. Por isso não se usa com `#[IsGranted]` nem com `denyAccessUnlessGranted()`, que respondem `403`.

### Testar o isolamento

Cada endpoint novo com `{id}` tem um teste que estende `App\Tests\Support\IsolationTestCase`:

```php
$client = static::createClient();
$alice = $this->createUser();
// criar um recurso de $alice e obter o $id
$this->assertNotVisibleToOtherUser($client, 'DELETE', "/api/v1/accounts/$id");
```

- `assertNotVisibleToOtherUser()` cria um segundo utilizador, faz o pedido como ele e exige `404`. Também falha se a rota não existir, porque um URL errado dá `404` sem provar nada.
- `requestAs()` faz um pedido como um utilizador à escolha, com o token CSRF. Serve para confirmar que o dono continua a ter acesso.
- O exemplo completo está em `backend/tests/Identity/UI/Http/UserSessionIsolationTest.php`.
