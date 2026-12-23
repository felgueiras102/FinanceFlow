# FinanceFlow — Technical Blueprint

**Versão:** 1.0 · **Estado:** proposta para aprovação antes da implementação

## 1. Visão do produto

FinanceFlow é uma aplicação SaaS de gestão de finanças pessoais. Cada utilizador gere as suas contas, transações, categorias, orçamentos, movimentos recorrentes e objetivos de poupança. O produto deve demonstrar boas práticas de backend com PHP, Symfony, Doctrine e PostgreSQL, acompanhado por uma interface React completa.

**Objetivos do projeto**

- Demonstrar desenho de APIs REST, modelação relacional, segurança e regras de negócio.
- Implementar isolamento rigoroso dos dados por utilizador.
- Disponibilizar dashboards e relatórios úteis, com filtros e agregações corretas.
- Ter testes automatizados, documentação, Docker e pipeline CI.

**Fora do âmbito da primeira versão**

- Integração bancária real / Open Banking.
- Execução de pagamentos ou transferências bancárias reais.
- Aconselhamento financeiro ou fiscal.
- Multi-moeda com conversão cambial automática (pode ficar preparado para evolução).

## 2. Stack e arquitetura

- Backend: PHP 8.5+, Symfony, Doctrine ORM, PostgreSQL, Symfony Validator, Symfony Security.
- Frontend: React, TypeScript, Vite, Tailwind CSS, shadcn/ui, TanStack Query, React Hook Form, Zod, Recharts.
- Infraestrutura: Docker Compose, Nginx (se necessário), GitHub Actions.
- Testes: PHPUnit, testes de integração com PostgreSQL, Vitest e Playwright.
- API: REST `/api/v1`, JSON, OpenAPI.

**Estilo arquitetural:** monólito modular. Organizar o backend por módulos de negócio, mantendo controllers finos, casos de uso/services explícitos, entidades de domínio e repositórios. Não criar microserviços.

```mermaid
flowchart LR
  U[Browser] --> FE[React + TypeScript]
  FE -->|HTTPS / JSON| API[Symfony REST API]
  API --> AUTH[Security / Authorization]
  API --> APP[Application Services]
  APP --> DOM[Domain Modules]
  DOM --> ORM[Doctrine]
  ORM --> DB[(PostgreSQL)]
  API --> FILES[CSV Import Storage]
  API --> MAIL[Email Sandbox]
```

## 3. Módulos funcionais

1. Identidade e autenticação: registo, login, logout, recuperação de palavra-passe, verificação de email e gestão de sessões.
2. Contas: contas à ordem, poupança, dinheiro e cartões (representação contabilística, sem ligação bancária).
3. Categorias: categorias de rendimento e despesa, predefinidas e personalizadas.
4. Transações: rendimentos, despesas e transferências entre contas.
5. Orçamentos: limites por categoria e período, acompanhamento do gasto.
6. Recorrências: regras para gerar transações futuras, com prevenção de duplicados.
7. Objetivos: metas de poupança, valor-alvo, prazo e contribuições.
8. Importação CSV: upload, mapeamento de colunas, pré-visualização, validação, deteção de duplicados, categorias sugeridas e confirmação. Os lotes não confirmados expiram ao fim de 24 horas.
9. Dashboard e relatórios: saldo, evolução, despesas por categoria, receitas vs. despesas e comparação de períodos.
10. Definições: perfil, preferências, moeda base e exportação dos dados (JSON, ou ZIP com um CSV por tabela).

## 4. Modelo de dados (ERD conceptual)

```mermaid
erDiagram
  USER ||--o{ ACCOUNT : owns
  USER ||--o{ CATEGORY : creates
  USER ||--o{ TRANSACTION : records
  USER ||--o{ BUDGET : configures
  USER ||--o{ SAVINGS_GOAL : tracks
  ACCOUNT ||--o{ TRANSACTION : source_or_destination
  CATEGORY ||--o{ TRANSACTION : classifies
  CATEGORY ||--o{ BUDGET : limits
  SAVINGS_GOAL ||--o{ GOAL_CONTRIBUTION : receives
  ACCOUNT ||--o{ GOAL_CONTRIBUTION : funds
  USER ||--o{ RECURRENCE_RULE : defines
  RECURRENCE_RULE ||--o{ TRANSACTION : generates
  USER ||--o{ IMPORT_BATCH : uploads
  ACCOUNT ||--o{ IMPORT_BATCH : receives
  IMPORT_BATCH ||--o{ IMPORT_ROW : contains
  CATEGORY ||--o{ IMPORT_ROW : suggested_for
  IMPORT_ROW }o--o| TRANSACTION : becomes
  USER ||--o{ REFRESH_TOKEN : has
  USER ||--o{ AUDIT_EVENT : triggers

  USER {
    uuid id PK
    string email UK
    string password_hash
    string status
    datetime created_at
  }
  ACCOUNT {
    uuid id PK
    uuid user_id FK
    string name
    string type
    decimal opening_balance
    string currency
    boolean archived
  }
  CATEGORY {
    uuid id PK
    uuid user_id FK
    string name
    string kind
    uuid parent_id FK
  }
  TRANSACTION {
    uuid id PK
    uuid user_id FK
    uuid account_id FK
    uuid category_id FK
    uuid transfer_account_id FK
    string type
    decimal amount
    date transaction_date
    string description
    string status
    string import_fingerprint
  }
  BUDGET {
    uuid id PK
    uuid user_id FK
    uuid category_id FK
    decimal limit_amount
    date period_start
    date period_end
  }
  SAVINGS_GOAL {
    uuid id PK
    uuid user_id FK
    string name
    decimal target_amount
    date target_date
    string status
  }
  GOAL_CONTRIBUTION {
    uuid id PK
    uuid goal_id FK
    uuid account_id FK
    decimal amount
    date contributed_at
  }
  RECURRENCE_RULE {
    uuid id PK
    uuid user_id FK
    string frequency
    date next_run_at
    string status
  }
  IMPORT_BATCH {
    uuid id PK
    uuid user_id FK
    uuid account_id FK
    string filename
    string encoding
    string delimiter
    string status
    int total_rows
    int valid_rows
    int invalid_rows
    int duplicate_rows
    int skipped_rows
    int imported_rows
    json mapping
    datetime created_at
    datetime confirmed_at
  }
  IMPORT_ROW {
    uuid id PK
    uuid batch_id FK
    int row_number
    jsonb raw_data
    date transaction_date
    decimal amount
    string description
    string status
    string error_code
    string error_message
    boolean forced
    string fingerprint
    uuid category_id FK
    boolean category_suggested
    uuid transaction_id FK
  }
  REFRESH_TOKEN {
    uuid id PK
    uuid user_id FK
    string token_hash
    datetime expires_at
  }
  AUDIT_EVENT {
    uuid id PK
    uuid user_id FK
    string action
    string resource_type
    uuid resource_id
    datetime created_at
  }
```

### Regras de modelação

- Usar UUIDs, chaves estrangeiras, índices e restrições `NOT NULL`/`UNIQUE` adequadas.
- Dinheiro deve usar `DECIMAL`, nunca `float`; definir escala e moeda por transação/conta.
- Guardar instantes em UTC; datas contabilísticas como `DATE` quando não representam um instante.
- Uma transferência é uma operação lógica com duas pernas contabilísticas ou uma entidade `Transfer` que referencia as duas transações. Deve ser atómica.
- Não permitir apagar contas com transações; permitir arquivar.
- Transações confirmadas não devem ser alteradas silenciosamente: usar edição auditada ou estorno.
- Uma regra recorrente deve ter uma chave de idempotência por ocorrência para impedir geração duplicada.
- Definir explicitamente se saldo é calculado a partir das transações ou mantido como projeção; se houver saldo materializado, atualizar na mesma transação e testar reconciliação.
- Importação CSV: o lote passa por `UPLOADED` → `VALIDATED` (o mapeamento pode repetir-se) → `CONFIRMED`; um lote `UPLOADED` ou `VALIDATED` passa a `EXPIRED` 24 horas depois do upload (tarefa de hora a hora no Scheduler, ou `app:import:expire`), e as suas linhas e o ficheiro são apagados. O ficheiro fica em `var/imports/{env}/{id}.csv`, fora de `public/`, e é apagado também na confirmação. Uma linha cuja categoria foi arquivada aparece sem categoria (`categoryId` a `null`), tal como a confirmação a trata. Mapear, alterar linhas e confirmar são recusados (`409`, "This import has expired.") a partir das 24 horas, mesmo antes de a tarefa correr. Um lote expirado fica com os contadores a zero. A mesma tarefa apaga os ficheiros com mais de 24 horas que nenhum lote aberto usa (uploads falhados ou ficheiros que não se conseguiram apagar). O upload regista `import.uploaded` e a expiração `import.expired` na auditoria.
- Limites do ficheiro: 5 MB, 10 000 linhas e 100 colunas (`TOO_MANY_COLUMNS`); cada célula guarda no máximo 1 KB. Mapear está limitado a 30 vezes por hora por utilizador (`csv_mapping`).
- Valores: o separador decimal vem do mapeamento; os milhares têm de ter grupos de 3 dígitos (com o outro separador ou com espaços) e há no máximo 2 casas decimais. Um valor que não cumpra isto, ou com mais de 15 dígitos inteiros, torna a linha inválida em vez de ser arredondado.
- Cada linha é `VALID`, `INVALID`, `DUPLICATE`, `SKIPPED` ou `IMPORTED`. O valor da linha tem sinal (negativo = despesa, positivo = rendimento); a transação criada tem o valor absoluto e o tipo correspondente. `error_code` explica as linhas inválidas e duplicadas (`INVALID_DATE`, `INVALID_AMOUNT`, `ZERO_AMOUNT`, `MISSING_DESCRIPTION`, `MISSING_COLUMN`, `ALREADY_IMPORTED`, `REPEATED_IN_FILE`).
- Duplicados: `fingerprint = sha256(account_id|data|valor com sinal|descrição normalizada)` (minúsculas, sem acentos, espaços simples). Uma linha é `DUPLICATE` se o fingerprint já existir em `transaction.import_fingerprint` da mesma conta (índice parcial `idx_tx_import_fingerprint`) ou numa linha anterior do mesmo ficheiro. O utilizador pode forçar a importação de uma duplicada. Uma transação estornada (e o seu estorno) continua a contar: o movimento do banco já foi importado uma vez, e quem o quiser importar de novo força a linha. Na confirmação, o lote volta a ser comparado com as transações da conta, com as confirmações dessa conta em série (advisory lock): dois lotes do mesmo ficheiro revistos ao mesmo tempo nunca importam o mesmo movimento duas vezes.
- Categoria sugerida: a categoria que o próprio utilizador usou da última vez para o mesmo comerciante e o mesmo tipo (rendimento ou despesa). O comerciante são as duas primeiras palavras úteis da descrição (`MerchantKey`). Nunca usa o histórico de outro utilizador nem categorias arquivadas. Sem histórico, a linha fica sem categoria e importa-se na mesma. Se a categoria for arquivada antes da confirmação, a transação entra sem categoria.
- A confirmação cria todas as transações numa única transação de base de dados, com o lote bloqueado (`SELECT ... FOR UPDATE`): confirmar duas vezes, mesmo em paralelo, não duplica nada.

## 5. Segurança e permissões

FinanceFlow começa como aplicação individual: o utilizador autenticado só pode aceder a recursos cujo `user_id` corresponda ao seu ID. Esta regra deve ser aplicada no backend/repositórios, não apenas escondendo elementos no frontend.

| Ação | Anónimo | Utilizador autenticado |
| --- | ---: | ---: |
| Registar conta / iniciar sessão | Sim | Sim |
| Ver/editar o próprio perfil | Não | Sim |
| Consultar contas próprias | Não | Sim |
| Criar/editar transações próprias | Não | Sim |
| Gerir categorias e orçamentos próprios | Não | Sim |
| Importar CSV para as próprias contas | Não | Sim |
| Consultar relatórios próprios | Não | Sim |
| Aceder a dados de outro utilizador | Não | Não |

**Controlos obrigatórios**

- Hash de palavras-passe com algoritmo seguro suportado pelo framework.
- Tokens/sessões com expiração, rotação e revogação; nunca guardar tokens em texto simples na base de dados.
- Rate limiting no login e recuperação de palavra-passe.
- Validação server-side, proteção CSRF quando aplicável, CORS restrito e headers de segurança.
- Validar MIME type, tamanho e conteúdo dos CSV; não executar fórmulas ou conteúdo importado.
- Registar eventos relevantes sem guardar palavras-passe, tokens ou dados financeiros desnecessários.
- Testes negativos para IDOR/BOLA: trocar IDs na URL nunca pode revelar dados de terceiros.

## 6. API inicial

Todas as rotas privadas exigem autenticação. Paginação consistente (`page`, `limit`), ordenação allowlisted e filtros validados.

| Método | Endpoint | Objetivo |
| --- | --- | --- |
| POST | `/api/v1/auth/register` | Criar utilizador (responde sempre `202`; só se entra depois de confirmar o email) |
| POST | `/api/v1/auth/login` | Iniciar sessão |
| POST | `/api/v1/auth/refresh` | Renovar sessão |
| POST | `/api/v1/auth/logout` | Revogar sessão |
| GET/PATCH | `/api/v1/me` | Consultar/editar perfil |
| DELETE | `/api/v1/me` | Apagar a conta e todos os dados (pede a palavra-passe) |
| GET/POST | `/api/v1/accounts` | Listar/criar contas |
| GET/PATCH/DELETE | `/api/v1/accounts/{id}` | Consultar/editar/arquivar conta |
| GET/POST | `/api/v1/categories` | Listar/criar categorias |
| GET/POST | `/api/v1/transactions` | Listar/criar transações (sem `accountId` nem `type`, uma transferência é uma linha só: a perna de saída; as pernas trazem `counterpartAccountId`, a outra conta) |
| GET/PATCH/DELETE | `/api/v1/transactions/{id}` | Consultar/editar/estornar |
| POST | `/api/v1/transfers` | Criar transferência atómica |
| GET/POST | `/api/v1/budgets` | Consultar/criar orçamentos |
| GET/POST | `/api/v1/recurrence-rules` | Gerir recorrências |
| GET/POST | `/api/v1/savings-goals` | Gerir objetivos |
| POST | `/api/v1/imports/csv` | Carregar CSV (multipart: `file`, `accountId`; email verificado; 5 MB e 10 000 linhas; limite `csv_upload`) |
| GET | `/api/v1/imports` | Histórico de importações (paginado) |
| GET | `/api/v1/imports/{id}` | Consultar estado, resumo e linhas (paginadas, filtro `status`) |
| PUT | `/api/v1/imports/{id}/mapping` | Mapear colunas e validar as linhas |
| PATCH | `/api/v1/imports/{id}/rows/{rowId}` | Forçar, ignorar ou desfazer o forçar de uma linha (`force`, `skip`, `unforce`) |
| PUT | `/api/v1/imports/{id}/rows/{rowId}/category` | Mudar ou limpar a categoria de uma linha |
| POST | `/api/v1/imports/{id}/confirm` | Confirmar importação (idempotente) |
| DELETE | `/api/v1/imports/{id}` | Descartar uma importação por confirmar (apaga o lote e as linhas; `409` se já foi confirmada) |
| POST | `/api/v1/me/export?format=json\|csv` | Exportar os dados do utilizador (email verificado; limite `data_export`, 5 por hora; no CSV, as células de texto começadas, depois de eventuais espaços, por `=`, `+`, `-`, `@`, tab, CR ou LF levam o prefixo `'`) |
| GET | `/api/v1/reports/summary` | Resumo financeiro |
| GET | `/api/v1/reports/cashflow` | Evolução de fluxo de caixa |
| GET | `/api/v1/dashboard` | Dados do dashboard |

**Formato de erro:** adotar uma estrutura única com `type`, `title`, `status`, `detail`, `instance` e erros de validação por campo, inspirada em Problem Details.
Alguns erros levam também um membro `code`, estável e sem tradução, para o frontend escolher a mensagem: `CSRF_INVALID`, `EMAIL_NOT_VERIFIED`, `ACCOUNT_ARCHIVED` e, no upload de CSV, `FILE_MISSING`, `FILE_EMPTY`, `FILE_BINARY`, `FILE_NOT_CSV` (texto que não é um extrato, como HTML ou código numa descrição), `FILE_TOO_LARGE`, `SEPARATOR_NOT_DETECTED`, `TOO_MANY_LINES` e `TOO_MANY_COLUMNS`; e, nos `409` da importação, `IMPORT_EXPIRED` ("This import has expired."), `IMPORT_NOT_MAPPED` ("Map the columns before confirming."), `IMPORT_FILE_MISSING` ("The uploaded file is no longer available.") , `IMPORT_NOT_EDITABLE` (o lote já não pode ser mapeado ou revisto) e `IMPORT_ALREADY_CONFIRMED` (descartar uma importação já confirmada). A confirmação numa conta arquivada devolve também `ACCOUNT_ARCHIVED`.

## 7. Interface e experiência

- Layout com sidebar, cabeçalho, seletor de período e dashboard.
- Páginas: Overview, Transactions, Accounts, Budgets, Goals, Reports, Imports e Settings.
- Tabelas com pesquisa, filtros, ordenação, paginação e estados vazios.
- Formulários com validação acessível, confirmação para operações destrutivas e feedback toast.
- Tema claro/escuro, responsividade e acessibilidade por teclado.
- Não usar dados financeiros reais no ambiente de demonstração.

## 8. Testes e critérios de aceitação

- Unitários: cálculo de saldos, orçamentos, recorrências, transferências e agregações.
- Integração: persistência, isolamento entre utilizadores, importação CSV e transações atómicas.
- API: autenticação, autorização, validação, paginação e erros.
- E2E: registo → conta → transação → orçamento → dashboard; importar CSV; criar transferência.
- Segurança: IDOR, mass assignment, brute force, ficheiros inválidos e duplicação de recorrências.
- CI deve executar testes, análise estática, lint e build frontend.

## 9. Plano de implementação sugerido

1. Fundação: repositório, Docker, Symfony, React, PostgreSQL, CI e documentação.
2. Identidade, autenticação e isolamento por utilizador.
3. Contas, categorias e transações.
4. Transferências, orçamentos e recorrências.
5. Objetivos de poupança e dashboard.
6. Relatórios e importação CSV.
7. Frontend completo, testes E2E, segurança e otimização.
8. Documentação, dados de demonstração, deploy e vídeo.

## 10. Definition of Done

- Fluxos principais completos no frontend e API.
- Isolamento entre utilizadores testado.
- Transferências e recorrências idempotentes e consistentes.
- OpenAPI atualizado e README em inglês.
- Docker Compose inicia o projeto de forma reproduzível.
- CI verde, testes relevantes e sem segredos no repositório.
- Screenshots, dados sintéticos e instruções de demonstração incluídos.
