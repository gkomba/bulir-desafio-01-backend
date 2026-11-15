# Bulir — API de Reservas (Desafio 01)

API RESTful para uma plataforma onde **clientes** reservam **serviços** de **prestadores**. Cada reserva move saldo do cliente para o prestador de forma atómica, e o histórico fica guardado.

- **Stack:** Node.js 22, NestJS 12, TypeScript, PostgreSQL 16, Prisma 7, JWT em cookies http-only, Vitest.
- **Moeda:** Kwanza (AOA). Todos os valores monetários são inteiros em cêntimos de Kwanza: `100` = 1,00 Kz.
- **Documentação interativa:** Scalar em `http://localhost:3000/docs` (gerada do código, sempre atualizada).

## Funcionalidades

- Registo de utilizadores (Cliente ou Prestador) com e-mail único. O **NIF é só dos prestadores** (obrigatório e único): o cliente regista-se com nome completo, e-mail e senha.
- Autenticação com JWT: access token de 15 minutos e refresh token de 30 dias, ambos em cookies http-only.
- Recuperação de senha por e-mail (Resend).
- Prestadores gerem os seus serviços (criar, listar, alterar, remover).
- Clientes reservam serviços com verificação de saldo. Os saldos do cliente e do prestador são atualizados numa única transação.
- Cancelar (devolve o valor), reagendar e concluir reservas, com regras de permissão.
- Histórico de reservas com filtro por estado e paginação.
- Simulador de pagamentos para carregar saldo: não cobra nada a ninguém (o desafio não define como o cliente obtém saldo). Tem `Idempotency-Key` e histórico.

## Arranque rápido (Docker)

Precisa de Docker com Compose.

```bash
cp .env.example .env
# edite o .env: pelo menos JWT_SECRET (openssl rand -hex 32) e RESEND_API_KEY
docker compose up --build
```

Isto sobe o PostgreSQL, aplica as migrações e arranca a API em modo de desenvolvimento, com hot reload. Depois:

- API: `http://localhost:3000/v1/...`
- Documentação: `http://localhost:3000/docs`

Se as portas 3000 ou 5432 já estiverem ocupadas, mude `PORT` e `DB_PORT` no `.env`.

Para apagar também os dados: `docker compose down -v`.

## Correr sem Docker

Precisa de Node 22 (`.nvmrc`) e de um PostgreSQL.

```bash
cp .env.example .env              # ajuste DATABASE_URL, JWT_SECRET, ...
npm ci                            # gera também o cliente do Prisma
npx prisma migrate deploy         # aplica as migrações
npm run start:dev
```

Pode usar só a base de dados do Compose: `docker compose up db`.

## Dados de exemplo (só desenvolvimento)

Com a API a correr, `npm run seed` cria dados de exemplo para experimentar a API e para os frontends:

```bash
npm run seed                              # a partir do host
docker compose exec api npm run seed      # dentro do contentor
SEED_API_URL=http://localhost:4000/v1 npm run seed   # se a API não estiver na porta 3000
```

| Conta                       | Perfil    | Notas                                                                                               |
| --------------------------- | --------- | --------------------------------------------------------------------------------------------------- |
| `barbeiro@seed.bulir.dev`   | prestador | Corte de cabelo, Barba, Canalização, Pintura, Aulas de matemática e Montagem de computador          |
| `massagista@seed.bulir.dev` | prestador | Massagens, Lavagem automóvel, Decoração de festas, Reparação de telemóveis e Aulas de inglês        |
| `ana@seed.bulir.dev`        | cliente   | Saldo inicial de 50 000,00 Kz (5 000 000 cêntimos) e 3 reservas (confirmada, cancelada e concluída) |
| `bruno@seed.bulir.dev`      | cliente   | Saldo inicial de 2 000,00 Kz (200 000 cêntimos), sem reservas                                       |

Todas usam a senha `Senha-Segura-123`.

- Cada serviço leva uma foto (`scripts/seed-images/`, com os créditos em `CREDITS.md`). O seed pede a assinatura à API, envia a imagem ao Cloudinary e guarda o endereço no serviço, só uma vez por serviço. Sem Cloudinary configurado, avisa e segue sem fotos.
- O seed fala com a própria API, por isso respeita as regras de negócio. O saldo é carregado pelo simulador de pagamentos, com `Idempotency-Key`. Pode repetir-se: não duplica utilizadores, serviços, reservas nem saldo. Para recomeçar do zero, `docker compose down -v`.
- Recusa correr com `NODE_ENV=production` ou contra uma API que não seja local, e não faz parte da imagem de produção.
- O `login` tem um limite de 5 pedidos por minuto. Se o seed o atingir, espera e repete sozinho.

## Variáveis de ambiente

| Variável                                                               | Descrição                                                                                                                                                                                                                                                                       |
| ---------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `PORT`                                                                 | Porta da API (por defeito 3000).                                                                                                                                                                                                                                                |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB`                    | Credenciais do Postgres usadas pelo Compose.                                                                                                                                                                                                                                    |
| `DB_PORT`                                                              | Porta do Postgres exposta no host (dev).                                                                                                                                                                                                                                        |
| `DATABASE_URL`                                                         | Ligação à base de dados. No Compose é calculada a partir das variáveis acima.                                                                                                                                                                                                   |
| `JWT_SECRET`                                                           | Segredo de assinatura do access token. Obrigatório. Gere com `openssl rand -hex 32`. Em produção (`NODE_ENV=production`) a API não arranca com menos de 32 caracteres nem com o valor de exemplo.                                                                               |
| `FRONTEND_URL`                                                         | Base do link enviado no e-mail de recuperação de senha. Obrigatório.                                                                                                                                                                                                            |
| `CORS_ORIGINS`                                                         | Origens de navegador autorizadas, separadas por vírgulas (ver CORS). Opcional.                                                                                                                                                                                                  |
| `TRUST_PROXY`                                                          | Número de proxies entre a internet e a API (1 a 5). Opcional. Atrás de um proxy (Render, Railway, nginx) defina `1`: sem isto, o limite de pedidos conta o IP do proxy e é partilhado por todos os utilizadores. Tem de ser exatamente o número de proxies: se for maior, o cliente consegue forjar o IP e fugir ao limite. Sem proxy, deixe vazio. |
| `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET` | Conta do Cloudinary para as imagens dos serviços (ver Imagens). Opcionais: sem elas, o envio de imagens responde 503.                                                                                                                                                           |
| `RESEND_API_KEY`                                                       | Chave da API do Resend. Obrigatória.                                                                                                                                                                                                                                            |
| `MAIL_FROM`                                                            | Remetente. Com `onboarding@resend.dev` só se entrega ao dono da conta Resend.                                                                                                                                                                                                   |

O `.env` nunca é versionado. Só o `.env.example`, com placeholders.

## API

Todas as rotas têm o prefixo `/v1`, exceto `GET /health`. A documentação completa, com os esquemas, está em `/docs`.

| Método e rota                                 | Quem                 | Descrição                                                               |
| --------------------------------------------- | -------------------- | ----------------------------------------------------------------------- |
| `POST /auth/register`                         | público              | Regista um utilizador. Prestadores enviam também o `nif`; clientes não. |
| `POST /auth/login`                            | público              | Autentica e define os cookies.                                          |
| `POST /auth/refresh`                          | cookie de refresh    | Roda o refresh token e emite novos cookies (ver clientes móveis).       |
| `POST /auth/logout`                           | público              | Revoga o refresh token e limpa os cookies.                              |
| `GET /auth/me`                                | autenticado          | Utilizador atual, com o saldo.                                          |
| `POST /auth/forgot-password`                  | público              | Envia o e-mail de recuperação. Responde sempre 202.                     |
| `POST /auth/reset-password`                   | público              | Define a nova senha com o token do e-mail.                              |
| `POST /payments`                              | cliente              | Carrega saldo com um pagamento simulado. Aceita `Idempotency-Key`.      |
| `GET /payments`, `GET /payments/:id`          | cliente              | Histórico de pagamentos (filtro `status`, paginado) e detalhe.          |
| `POST /services`                              | prestador            | Cria um serviço (com `category` e `imageUrl`, opcionais).               |
| `POST /services/image-signature`              | prestador            | Autoriza o envio de uma imagem (assinatura de curta duração).           |
| `GET /services`, `GET /services/:id`          | autenticado          | Lista (paginada, filtros `providerId` e `category`) e consulta.         |
| `PATCH /services/:id`, `DELETE /services/:id` | prestador dono       | Altera e remove.                                                        |
| `POST /bookings`                              | cliente              | Cria uma reserva e move o saldo. Aceita `Idempotency-Key`.              |
| `GET /bookings`, `GET /bookings/:id`          | autenticado          | Histórico (filtro `status`, paginado) e detalhe.                        |
| `PATCH /bookings/:id`                         | cliente dono         | Reagenda uma reserva ativa.                                             |
| `POST /bookings/:id/cancel`                   | cliente dono         | Cancela e devolve o valor.                                              |
| `POST /bookings/:id/complete`                 | prestador do serviço | Marca como concluída.                                                   |
| `GET /health` (sem `/v1`)                     | público              | Estado da API e da base de dados (200, ou 503 se esta falhar).          |

### Exemplo

```bash
B=http://localhost:3000/v1
J='Content-Type: application/json'

# Prestador: registar, entrar e criar um serviço (preço em cêntimos de Kwanza: 10000 = 100,00 Kz)
curl -s -H "$J" $B/auth/register -d '{"fullName":"Pedro Prestador","nif":"111111111","email":"p@exemplo.com","password":"senha-forte-123","role":"PROVIDER"}'
curl -s -c p.jar -H "$J" $B/auth/login -d '{"email":"p@exemplo.com","password":"senha-forte-123"}'
curl -s -b p.jar -H "$J" $B/services -d '{"name":"Corte de cabelo","description":"Corte masculino","priceCents":10000}'

# Cliente: registar, entrar, carregar saldo e reservar
curl -s -H "$J" $B/auth/register -d '{"fullName":"Carla Cliente","email":"c@exemplo.com","password":"senha-forte-123","role":"CLIENT"}'
curl -s -c c.jar -H "$J" $B/auth/login -d '{"email":"c@exemplo.com","password":"senha-forte-123"}'
curl -s -b c.jar -H "$J" $B/payments -d '{"amountCents":50000,"method":"CARD"}'   # simulador: aprova e credita
curl -s -b c.jar -H "$J" $B/bookings -d '{"serviceId":"<id do serviço>","scheduledAt":"2026-12-01T10:00:00Z"}'
curl -s -b c.jar $B/auth/me          # saldo do cliente: 40000
curl -s -b p.jar $B/auth/me          # saldo do prestador: 10000
```

Todos os valores monetários estão em **Kwanza (AOA)** e são sempre **inteiros em cêntimos de Kwanza** (`priceCents`, `balanceCents`, `amountCents`), para evitar erros de vírgula flutuante. Por exemplo, `priceCents: 500000` é 5 000,00 Kz, e para mostrar o valor basta dividir por 100. A API só trabalha com uma moeda e não devolve o código dela em cada resposta.

### Códigos de erro

| Código | Quando                                                                                                                                          |
| ------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| 202    | Pedido aceite mas ainda sem resultado (por exemplo, repetir uma `Idempotency-Key` cujo pagamento ainda está em curso), ou recuperação de senha. |
| 400    | Corpo, parâmetros ou query inválidos, campos desconhecidos, data no passado, prestador sem NIF ou cliente com NIF.                              |
| 401    | Sem sessão, token inválido ou expirado, credenciais erradas.                                                                                    |
| 402    | Pagamento recusado pelo simulador. O corpo traz o pagamento com `status: FAILED` e o motivo.                                                    |
| 403    | Perfil sem permissão (por exemplo, um cliente a criar um serviço) ou prestador que não é o dono.                                                |
| 404    | Recurso inexistente, ou reserva de que o utilizador não é participante.                                                                         |
| 409    | E-mail ou NIF já registado, reserva que já não está ativa, ou `Idempotency-Key` reutilizada com outro pedido.                                   |
| 422    | Saldo insuficiente para reservar, ou o prestador atingiu o teto de saldo.                                                                       |
| 429    | Limite de pedidos excedido.                                                                                                                     |

## Simulador de pagamentos

`POST /payments` carrega o saldo do cliente. **Não faz nenhum pagamento real**: um gateway simulado responde e, se aprovar, o saldo é creditado.

```bash
curl -s -b c.jar -H "$J" -H "Idempotency-Key: pedido-1" $B/payments \
  -d '{"amountCents":50000,"method":"MULTICAXA_EXPRESS"}'
```

- **Métodos:** `CARD`, `MULTICAXA_EXPRESS` e `BANK_REFERENCE`. Não se enviam dados de cartão, para ninguém escrever um cartão verdadeiro num simulador.
- **Resultado:** aprovado devolve **201**, e o pagamento fica `SUCCEEDED` com uma referência `SIM-XXXXXXXX`. Recusado devolve **402**, o pagamento fica `FAILED` com o motivo e o saldo não muda. Se o pedido repetido apanhar um pagamento ainda em curso (`PENDING`), devolve **202**.
- **Testar falhas:** o campo opcional `testScenario` escolhe o resultado do simulador, `SUCCESS` (por defeito), `DECLINED` ou `GATEWAY_ERROR`. Um gateway real ignoraria este campo.
- **Idempotency-Key** (opcional, 1 a 64 caracteres `A-Z a-z 0-9 _ -`): repetir o pedido devolve o mesmo pagamento (200, com o cabeçalho `Idempotent-Replayed: true`) e nunca credita duas vezes. A mesma chave com outro valor ou método devolve 409.
- **Integridade:** o pagamento passa de `PENDING` para `SUCCEEDED` e o saldo é creditado na mesma transação, e só uma chamada consegue fazê-lo. O saldo máximo é de 5 000 000 000 cêntimos (50 000 000,00 Kz, ver "Teto de saldo"): acima disso o pagamento fica `FAILED` com `BALANCE_LIMIT_EXCEEDED`.
- Valor entre 1 e 100 000 000 cêntimos (0,01 Kz a 1 000 000,00 Kz) por pagamento, e no máximo 10 pagamentos por minuto.
- `GET /payments` e `GET /payments/:id` mostram o histórico do cliente. Só clientes pagam, e os prestadores recebem 403.

## Imagens dos serviços

As imagens ficam no [Cloudinary](https://cloudinary.com), e **o ficheiro nunca passa pela API**. O envio é assinado pelo backend:

1. O prestador chama `POST /services/image-signature` e recebe `{ uploadUrl, apiKey, timestamp, folder, allowedFormats, signature }`.
2. A app envia a imagem diretamente a `uploadUrl` (POST multipart, com o `file` e esses campos).
3. O Cloudinary responde com o `secure_url`. A app indica-o em `imageUrl` ao criar ou editar o serviço (`PATCH` com `"imageUrl": null` tira a imagem).

- **O segredo nunca sai do servidor.** A assinatura cobre a pasta (`bulir/services`), os formatos (`jpg`, `jpeg`, `png`, `webp`) e o instante: a app não os pode alterar, e a assinatura vale poucos minutos.
- **A API só guarda endereços de imagens da sua conta.** Um `imageUrl` tem de ser `https://res.cloudinary.com/<conta>/image/upload/[...]/bulir/services/<nome>.<formato>`, sem parâmetros, credenciais nem porta, com a pasta e o formato em minúsculas e exatamente como o Cloudinary o devolve (nada de espaços, `..` nem maiúsculas no anfitrião, porque o que se guarda é o texto recebido). Qualquer outro dá 400: não se guardam endereços arbitrários.
- Só os prestadores pedem a assinatura, e só o dono do serviço muda a imagem.
- Sem as três variáveis `CLOUDINARY_*`, a assinatura responde 503 e nenhuma imagem é aceite, mas tudo o resto funciona.
- Limitação: quando uma imagem é substituída ou removida, a antiga continua no Cloudinary (apagá-la exigiria outra chamada com o segredo). Pode limpar-se mais tarde.
- A assinatura é o SHA-1 de `allowed_formats=…&folder=…&timestamp=…` mais o segredo, como o Cloudinary pede, calculada com o `crypto` do Node (sem dependências novas).

## CORS

Um navegador só deixa uma página chamar a API se a API o autorizar (CORS). Isto afeta o frontend web e a app móvel aberta no navegador; as apps nativas (Android, iOS, Expo Go) e o `curl` não são afetados.

- As origens autorizadas vêm de `CORS_ORIGINS`, por exemplo `http://localhost:5173,http://localhost:8081`. Sem ela (ou com ela vazia), usa-se só a origem do `FRONTEND_URL`. Cada origem é exata (esquema, anfitrião e porta): `http://localhost:5174` não é `http://localhost:5173`.
- **Nunca `*`.** Os cookies de sessão exigem origens explícitas, e a API recusa arrancar com `*` ou com um endereço que não seja `http` ou `https` (também nunca aceita a origem `null` das páginas isoladas).
- Uma origem não autorizada não recebe `Access-Control-Allow-Origin`, por isso o navegador bloqueia a resposta. O CORS não é autenticação: a API continua a exigir a sessão em todas as rotas protegidas.
- São permitidos os métodos `GET`, `POST`, `PATCH`, `PUT`, `DELETE` e os cabeçalhos `Content-Type`, `Authorization`, `X-Client-Type` e `Idempotency-Key`, com credenciais. A pré-verificação (`OPTIONS`) não exige sessão nem conta para o limite de pedidos. O cabeçalho `Idempotent-Replayed` fica legível pelo navegador.
- Depois de mudar `CORS_ORIGINS`, é preciso reiniciar a API (no Compose: `docker compose up -d api`, que volta a ler o `.env`).

## Autenticação

- O `POST /auth/login` define dois cookies `HttpOnly` e `SameSite=Strict`:
  - `access_token`, 15 minutos, enviado a todas as rotas;
  - `refresh_token`, 30 dias, enviado só a `/v1/auth`.
- Quando o access token expira, a API responde 401. O cliente chama `POST /auth/refresh`, que emite um par novo.
- O refresh token é aleatório e guardado só como hash. **Roda a cada uso**, e se um token já usado for reapresentado, todas as sessões desse utilizador são revogadas. Por isso o frontend não deve fazer vários `refresh` em paralelo: deve partilhar uma única chamada.
- Redefinir a senha revoga as sessões abertas. Um access token já emitido vale até expirar (15 minutos).
- Nos controllers, o utilizador autenticado vem do token através do decorator `@User()`, sem o cliente enviar o id. Há também `@Public()` e `@Roles(...)`.
- Em produção os cookies levam `Secure`, por isso a API tem de estar atrás de HTTPS.

### Clientes móveis (Bearer)

A app móvel (Desafio 3) não é um navegador e não guarda cookies `HttpOnly`. Para a servir sem mudar o comportamento da web, com o cabeçalho `X-Client-Type: mobile`:

- `POST /auth/login` devolve `{ user, accessToken, refreshToken }` no corpo e **não** define cookies.
- `POST /auth/refresh` recebe `{ "refreshToken": "..." }` no corpo e devolve `200` com `{ accessToken, refreshToken }`. A rotação e a deteção de reutilização são as mesmas.
- `POST /auth/logout` recebe `{ "refreshToken": "..." }` no corpo e revoga-o.
- O access token envia-se em `Authorization: Bearer <token>`. Qualquer cliente pode usá-lo: o guard aceita o cookie ou o Bearer, e o cookie tem prioridade.

Sem o cabeçalho, nada muda: a web continua só com cookies. A app guarda os tokens no armazenamento seguro do dispositivo (`expo-secure-store`), e não em `localStorage`.

## Regras de negócio e integridade

- **Criar reserva:** só clientes. Numa transação, debita o cliente com `UPDATE ... WHERE balanceCents >= preço`, credita o prestador e grava a reserva. O débito condicional impede que pedidos simultâneos gastem o mesmo saldo.
- **Idempotência:** com o cabeçalho `Idempotency-Key` (1 a 64 caracteres `A-Za-z0-9_-`), repetir o `POST /bookings` devolve a mesma reserva (200, com `Idempotent-Replayed: true`) e não cobra outra vez, mesmo que o saldo já não chegue ou a data já tenha passado. A mesma chave com outro serviço ou outra data devolve 409. Um pedido recusado por falta de saldo não gasta a chave. Pedidos simultâneos com a mesma chave criam uma única reserva: os outros revertem o débito que tinham feito. Depois de reagendar, repetir o pedido original com a data antiga devolve 409.
- **Cancelar:** só o cliente dono, com a reserva ativa. Devolve o valor ao cliente e retira-o ao prestador. A transição `CONFIRMED` para `CANCELLED` só acontece uma vez, por isso o valor nunca é devolvido em duplicado.
- **Concluir:** só o prestador do serviço. Não mexe em saldos, porque o pagamento acontece na reserva.
- **Reagendar:** só o cliente dono, com a reserva ativa e para uma data futura.
- **Estados:** `CONFIRMED`, `COMPLETED` e `CANCELLED`.
- **Categorias:** cada serviço tem uma `category` de uma lista fixa: `HOME`, `BEAUTY`, `TECHNOLOGY`, `EDUCATION`, `HEALTH`, `EVENTS`, `AUTOMOTIVE` e `OTHER`. É opcional ao criar (por omissão, `OTHER`), muda-se com `PATCH` e filtra-se com `GET /services?category=`. Uma categoria fora da lista dá 400. Os serviços que já existiam ficam em `OTHER`. Os nomes em português ficam do lado do cliente.
- A reserva guarda o nome e o preço do serviço no momento da compra. Mudar ou remover o serviço não altera o histórico (a remoção é lógica, com `deletedAt`).
- A base de dados garante o resto, com `CHECK (balanceCents >= 0)` e `CHECK (priceCents > 0)`.
- Quem não é participante de uma reserva recebe 404, para não revelar que ela existe.
- Cada reserva traz `clientName` e `providerName`, para o histórico mostrar quem comprou e quem vendeu. Os nomes são lidos no momento da consulta (uma só consulta por página) e só os participantes da reserva os veem. O e-mail e o NIF da outra parte nunca são devolvidos.
- **Teto de saldo:** o saldo de qualquer utilizador, cliente ou prestador, tem o teto de **50 000 000,00 Kz** (5 000 000 000 cêntimos). Um pagamento que o ultrapassasse fica `FAILED` com `BALANCE_LIMIT_EXCEEDED`. Uma reserva que levasse o saldo do **prestador** acima do teto é recusada com 422, e o cliente não é cobrado (a transação inteira é revertida). Os reembolsos de cancelamento **não** são limitados, para o cliente nunca perder dinheiro, por isso um saldo pode passar do teto por esse valor. Como o teto não cabe num inteiro de 32 bits, o saldo é `BIGINT` na base de dados e um `number` na API, sem perda de precisão.

## Arquitetura

Módulos por funcionalidade, cada um em quatro camadas. As dependências apontam para dentro, e as regras de negócio só dependem de portas (classes abstratas).

```
src/
  app.module.ts, app.setup.ts, docs.setup.ts, main.ts
  shared/database/            PrismaService
  modules/
    auth/ | users/ | services/ | bookings/ | payments/
      domain/                 entidades, portas (repositórios, hasher, tokens, e-mail), erros
      application/            casos de uso: uma classe por ação
      infrastructure/         Prisma, bcrypt, JWT, crypto, Resend (implementam as portas)
      presentation/           controllers, DTOs, guards, decorators, filtros de erros
      testing/                implementações em memória e contextos de teste
prisma/                       schema e migrações
test/                         e2e (e2e-spec) e integração (int-spec)
```

- Padrão Repository: o Prisma só aparece nas classes `Prisma*Repository`.
- Os casos de uso lançam erros de domínio. Um filtro por módulo traduz-os para HTTP.
- Os casos de uso levam `@Injectable()` do Nest, o único acoplamento ao framework nessa camada.

## Segurança

- Senhas com bcrypt (12 rounds), e resposta igual para e-mail inexistente e senha errada.
- Cookies `HttpOnly` e `SameSite=Strict` (mitiga CSRF), `Secure` em produção.
- `helmet`, validação global com whitelist (rejeita campos desconhecidos) e Prisma com queries parametrizadas (sem SQL injection).
- Rate limit global de 100 pedidos por minuto por IP. Mais estrito em `login` (5), `refresh` (20), `forgot-password` (3), `reset-password` (5) e `POST /payments` (10).
- Tokens de recuperação de senha de uso único, com 15 minutos de validade, guardados só como hash.
- `forgot-password` responde sempre 202, para não revelar que contas existem.

## Testes

```bash
npm run lint:ci       # lint
npm run test:ci       # unitários, com cobertura
npm run test:e2e      # e2e: a aplicação inteira com repositórios em memória
npm run test:int      # integração e concorrência com um Postgres real
```

- **Unitários:** um spec por caso de uso, mais DTOs, guards, decorator, cookies, filtros e infraestrutura.
- **e2e:** permissões, cookies, expiração de tokens, histórico e regras de saldo, sem base de dados.
- **Integração (`test:int`):** corre contra um Postgres real e prova a atomicidade do saldo, por exemplo 10 reservas em paralelo com saldo para uma, cancelamentos simultâneos e 10 pedidos em paralelo com a mesma `Idempotency-Key`, em reservas e em pagamentos. Fica ignorado se não houver `DATABASE_URL`, e não corre no `test:ci`:

  ```bash
  docker compose up -d db
  DATABASE_URL=postgresql://bulir:bulir@localhost:5432/bulir npx prisma migrate deploy
  DATABASE_URL=postgresql://bulir:bulir@localhost:5432/bulir npm run test:int
  ```

  Use uma base de dados descartável, porque os testes criam utilizadores.

## Docker

| Ficheiro                  | Para quê                                                                                             |
| ------------------------- | ---------------------------------------------------------------------------------------------------- |
| `docker-compose.yml`      | **Desenvolvimento:** hot reload, `src` montado por volume, Postgres exposto em `DB_PORT`.            |
| `docker-compose.prod.yml` | **Produção:** imagem mínima, sem root, Postgres sem porta publicada e migrações como passo separado. |
| `Dockerfile`              | Estágios `dev`, `migrate`, `build` e `prod`.                                                         |

Produção:

```bash
# defina as variáveis no ambiente ou num .env (JWT_SECRET, FRONTEND_URL, RESEND_API_KEY, POSTGRES_*)
docker compose -f docker-compose.prod.yml up --build -d
```

A ordem é: Postgres saudável, depois `migrate` (`prisma migrate deploy`) e, só se terminar com sucesso, a API. O Compose de produção define um healthcheck da API sobre `GET /health` (a cada 15 s, 3 falhas seguidas dão `unhealthy`). A imagem de produção não leva a CLI do Prisma nem as dependências de desenvolvimento.

## Decisões e limitações

- **PostgreSQL em vez de NoSQL:** as reservas precisam de transações ACID e de restrições de integridade.
- **Pagamentos simulados:** o desafio não diz como o cliente obtém saldo, por isso há um simulador. Está atrás da porta `PaymentGateway`: para cobrar a sério troca-se só a implementação em `payments/infrastructure`, sem tocar nas regras de negócio.
- **Idempotência:** existe nas reservas e nos pagamentos (`Idempotency-Key`, opcional). As restantes operações são naturalmente seguras a repetir: cancelar e concluir devolvem 409 se já foram feitos.

## Resolução de problemas

- **`address already in use`:** mude `PORT` ou `DB_PORT` no `.env`.
- **`npm install` falha com `edgesOut`:** é um erro do npm 10 com os peer dependencies. O `.npmrc` do projeto já define `legacy-peer-deps=true`.
- **`EACCES` em `src/generated` depois de usar o Docker:** o Compose pode ter criado essa pasta como root. Apague-a (`sudo rm -rf src/generated`) e corra `npm install`.
