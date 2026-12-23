# Arquitetura

O porquê das decisões principais está em [adr/](adr/README.md) (em inglês).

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
- o login e o registo só aceitam JSON, que um formulário de outro site não consegue enviar;
- o rate limiting limita o abuso (ver abaixo).

Um "login CSRF" só conseguiria pôr a vítima na conta do atacante, o que não expõe dados da vítima.

O logout **não** está excluído e só aceita `POST`: um `GET` responde `405` e a sessão continua.

## Registo e login

- O registo responde sempre `202` com o corpo vazio, exista ou não a conta, e não abre sessão. Só o email enviado diz o que aconteceu: um link de confirmação (conta nova, ou ainda por confirmar) ou um aviso de que já há conta. Uma conta existente nunca muda com um registo repetido, nem a palavra-passe.
- Só entra quem confirmou o email (`VerifiedEmailChecker`). A resposta do login é a mesma das credenciais erradas: se fosse outra, bastava registar um email e tentar entrar para saber se já tinha conta.
- Para receber outro link, regista-se o mesmo email outra vez. A recuperação da palavra-passe também confirma o email.
- Os emails do registo e da recuperação são enviados depois da resposta (`App\Shared\Application\AfterResponse`), para o tempo dela não revelar se a conta existe.
- As palavras-passe novas são procuradas no Have I Been Pwned (`HaveIBeenPwned`). O serviço só recebe os 5 primeiros caracteres do hash SHA-1. Se não responder em 3 segundos, a palavra-passe é aceite e fica um aviso no log.

## Apagar a conta

`DELETE /api/v1/me` pede a palavra-passe e apaga já a conta e tudo o que lhe pertence, incluindo a auditoria e os ficheiros CSV. `DeleteUser` abre a transação e dispara `UserDeleting`; cada módulo apaga os seus dados. **Um módulo novo com dados do utilizador tem de ouvir esse evento**: o `DeleteAccountTest` lê do esquema todas as tabelas com `user_id` e falha se sobrar alguma linha.

## Rate limiting

Os limites estão em `backend/config/packages/rate_limiter.yaml`. Acima do limite, a resposta é `429` com o header `Retry-After`.

| Endpoint | Limite |
| --- | --- |
| Login | A cada 15 minutos: 50 tentativas por IP, 5 por email em cada IP e 50 por email no total |
| Login num browser conhecido | 5 tentativas a cada 15 minutos, à parte dos limites por email |
| Registo | 5 pedidos por IP e por hora; 3 emails por conta e por hora (acima disso, responde igual mas não envia) |
| Apagar a conta | 5 tentativas por utilizador, a cada 15 minutos |
| Recuperação de palavra-passe | 5 pedidos e 5 confirmações por IP, a cada 15 minutos |
| Reenvio da verificação de email | 3 por utilizador e por hora |

- Um login certo repõe as tentativas desse email nesse IP, mas não apaga as do IP. Assim, um atacante com conta própria não consegue repor o limite.
- Quem falhar de propósito com o email de outra pessoa só se bloqueia a si próprio. Um ataque a partir de pelo menos 10 IPs esgota o total do email; mesmo assim, o dono entra nos browsers onde já entrou, que têm um cookie assinado (`KnownDevice`) e um contador próprio. Num browser novo, espera até 15 minutos.
- Atrás de um proxy é preciso definir `TRUSTED_PROXIES`. Sem isso, todos os utilizadores partilham o IP do proxy e o mesmo limite.

## Ledger

### Transações

- O montante é sempre positivo: a direção vem do `type`. A base de dados garante-o com um `CHECK (amount > 0)`.
- A moeda é copiada da conta.
- O `kind` da categoria tem de corresponder ao `type`. Contas e categorias arquivadas não aceitam transações novas.

### Transferências

- Uma transferência (`transfer`) tem duas pernas em `transaction`: `TRANSFER_OUT` na conta de origem e `TRANSFER_IN` na de destino, ligadas por `transfer_id`. As pernas não têm categoria.
- `POST /api/v1/transfers` grava a transferência e as duas pernas na mesma transação de base de dados: ou fica tudo, ou não fica nada.
- As contas têm de ser do utilizador (senão, `404`), diferentes, ativas e com a mesma moeda (senão, `422`).
- As pernas só nascem, mudam e se estornam através da transferência. `POST /transactions` não aceita `TRANSFER_IN`/`TRANSFER_OUT`; `PATCH` e `POST .../reversal` numa perna respondem `422`.
- `PATCH /api/v1/transfers/{id}` altera valor, data e descrição nas duas pernas, com um evento de auditoria `transfer.updated` no mesmo commit. As contas não se mudam: estorna-se e cria-se outra.
- `POST /api/v1/transfers/{id}/reversal` cria a transferência inversa (destino → origem, com a data de hoje no fuso do utilizador) e marca a original e as suas pernas como `REVERSED`. Funciona com contas arquivadas. Um segundo estorno responde `409`; o `UNIQUE (reversal_of_id)` garante-o também na base de dados.
- A base de dados garante a coerência com `CHECK`s: uma linha tem `transfer_id` se e só se for uma perna, e as pernas não têm categoria.

### Saldo das contas

`saldo = opening_balance + Σ(INCOME, TRANSFER_IN) − Σ(EXPENSE, TRANSFER_OUT)`

- É calculado em cada leitura (`App\Ledger\Infrastructure\AccountBalances`), nunca guardado. Assim não há um valor materializado para manter em sincronia em cada escrita.
- Os estornos contam: a transação original e a compensatória anulam-se. Por isso a soma não filtra por `status`.
- Uma só query agrega todas as contas do utilizador (`LEFT JOIN` + `GROUP BY`), sem N+1 na lista. Usa o índice `idx_tx_account_date (account_id, transaction_date)`.
- `GET /api/v1/accounts` e `GET /api/v1/accounts/{id}` devolvem `balance`. Sem `asOf` é o saldo de hoje, no fuso do utilizador: uma transação com data futura aparece na lista e em `transactionCount`, mas só entra no saldo no dia dela. O total do dashboard segue a mesma regra. Com `?asOf=YYYY-MM-DD` devolvem o saldo no fim desse dia (inclusivo). O filtro de data fica no `ON` do `LEFT JOIN`, para as contas sem movimentos até essa data continuarem no resultado. Antes da data de abertura o saldo é zero: a conta ainda não existia.

### Arquivar contas e categorias

- As categorias nunca se apagam: arquivam-se com `POST /api/v1/categories/{id}/archive`.
- Com `reassignToCategoryId`, as transações e as recorrências passam para a categoria destino. Mover e arquivar acontecem na mesma transação de base de dados.
- Sem destino, as transações e as recorrências ficam ligadas à categoria arquivada, e as recorrências ativas ficam em pausa. Arquivar uma conta também põe em pausa as recorrências dela.
- Uma recorrência em pausa não se retoma enquanto a conta ou a categoria estiver arquivada (`422`).
- `POST /api/v1/accounts/{id}/unarchive` e `POST /api/v1/categories/{id}/unarchive` reativam. As recorrências continuam em pausa até o utilizador as retomar. Uma subcategoria só volta depois da mãe (`422`), e uma categoria só volta se o nome continuar livre (`409`, `CATEGORY_NAME_TAKEN`).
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
