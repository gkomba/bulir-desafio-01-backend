#!/usr/bin/env node
/**
 * Dados de exemplo para DESENVOLVIMENTO. Fala com a API em execução (não toca
 * na base de dados), por isso respeita as regras de negócio e não precisa de
 * dependências extra. Pode correr-se várias vezes: não duplica utilizadores,
 * serviços, reservas nem saldo (o saldo é carregado pelo simulador de
 * pagamentos, com Idempotency-Key). Para recomeçar do zero: docker compose down -v.
 *
 *   npm run seed                                  (API em http://localhost:3000)
 *   docker compose exec api npm run seed          (dentro do contentor)
 *   SEED_API_URL=http://localhost:4000/v1 npm run seed
 *
 * Recusa correr em produção ou contra uma API que não seja local.
 * Todas as contas usam a senha SEED_PASSWORD, definida abaixo.
 */

const LOCAL_HOSTS = new Set(['localhost', '127.0.0.1', '[::1]']);
const API_URL = (
  process.env.SEED_API_URL ?? `http://localhost:${process.env.PORT ?? 3000}/v1`
).replace(/\/$/, '');

const SEED_PASSWORD = 'Senha-Segura-123';

const PROVIDERS = [
  {
    fullName: 'Paulo Barbeiro',
    nif: 'SEED00001',
    email: 'barbeiro@seed.bulir.dev',
    services: [
      {
        name: 'Corte de cabelo',
        description: 'Corte masculino com acabamento',
        priceCents: 500_000,
        category: 'BEAUTY',
      },
      {
        name: 'Barba',
        description: 'Aparar e modelar a barba',
        priceCents: 300_000,
        category: 'BEAUTY',
      },
      {
        name: 'Canalização',
        description: 'Reparação de fugas e torneiras',
        priceCents: 800000,
        category: 'HOME',
      },
      {
        name: 'Pintura de interiores',
        description: 'Pintura de uma divisão com tinta incluída',
        priceCents: 2500000,
        category: 'HOME',
      },
      {
        name: 'Aulas de matemática',
        description: 'Explicações ao domicílio, 1 hora',
        priceCents: 400000,
        category: 'EDUCATION',
      },
      {
        name: 'Montagem de computador',
        description: 'Montagem e instalação do sistema',
        priceCents: 1000000,
        category: 'TECHNOLOGY',
      },
    ],
  },
  {
    fullName: 'Marta Massagista',
    nif: 'SEED00002',
    email: 'massagista@seed.bulir.dev',
    services: [
      {
        name: 'Massagem relaxante',
        description: 'Sessão de 60 minutos',
        priceCents: 1_500_000,
        category: 'HEALTH',
      },
      {
        name: 'Massagem desportiva',
        description: 'Sessão de 45 minutos',
        priceCents: 1_200_000,
        category: 'HEALTH',
      },
      {
        name: 'Lavagem automóvel',
        description: 'Lavagem completa interior e exterior',
        priceCents: 350000,
        category: 'AUTOMOTIVE',
      },
      {
        name: 'Decoração de festas',
        description: 'Balões e mesa para aniversários',
        priceCents: 1800000,
        category: 'EVENTS',
      },
      {
        name: 'Reparação de telemóveis',
        description: 'Troca de ecrã e bateria',
        priceCents: 900000,
        category: 'TECHNOLOGY',
      },
      {
        name: 'Aulas de inglês',
        description: 'Conversação, 1 hora',
        priceCents: 450000,
        category: 'EDUCATION',
      },
    ],
  },
];

const CLIENTS = [
  {
    fullName: 'Ana Cliente',
    email: 'ana@seed.bulir.dev',
    topUpCents: 5_000_000,
  },
  {
    fullName: 'Bruno Cliente',
    email: 'bruno@seed.bulir.dev',
    topUpCents: 200_000,
  },
];

function assertDevelopment() {
  if (process.env.NODE_ENV === 'production') {
    throw new Error('O seed é só para desenvolvimento: NODE_ENV=production.');
  }
  const { hostname } = new URL(API_URL);
  if (!LOCAL_HOSTS.has(hostname)) {
    throw new Error(
      `O seed só corre contra uma API local, e ${hostname} não é local.`,
    );
  }
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

/** Cliente HTTP mínimo que guarda os cookies da sessão. */
function session() {
  const cookies = new Map();

  async function request(method, path, body, headers) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const response = await fetch(`${API_URL}${path}`, {
        method,
        headers: {
          ...(body && { 'Content-Type': 'application/json' }),
          ...headers,
          ...(cookies.size && {
            Cookie: [...cookies].map(([k, v]) => `${k}=${v}`).join('; '),
          }),
        },
        body: body && JSON.stringify(body),
      }).catch(() => {
        throw new Error(
          `não consegui ligar a ${API_URL}. A API está a correr? (docker compose up)`,
        );
      });
      for (const line of response.headers.getSetCookie()) {
        const [pair] = line.split(';');
        const [name, ...value] = pair.split('=');
        cookies.set(name, value.join('='));
      }
      if (response.status === 429) {
        // Limite de pedidos (ex.: 5 logins por minuto): espera e repete.
        const wait = Number(response.headers.get('retry-after') ?? 10);
        console.log(`  limite de pedidos atingido, a esperar ${wait}s...`);
        await sleep((wait + 1) * 1000);
        continue;
      }
      const text = await response.text();
      return { status: response.status, data: text ? JSON.parse(text) : null };
    }
    throw new Error(`${method} ${path}: limite de pedidos persistente`);
  }

  return {
    get: (path) => request('GET', path),
    post: (path, body, headers) => request('POST', path, body, headers),
  };
}

function expect(response, statuses, what) {
  if (!statuses.includes(response.status)) {
    throw new Error(
      `${what}: HTTP ${response.status} ${JSON.stringify(response.data)}`,
    );
  }
  return response.data;
}

async function signIn(user, role) {
  const http = session();
  const registered = await http.post('/auth/register', {
    fullName: user.fullName,
    // Só os prestadores têm NIF.
    ...(user.nif && { nif: user.nif }),
    email: user.email,
    password: SEED_PASSWORD,
    role,
  });
  expect(registered, [201, 409], `registar ${user.email}`);
  const login = await http.post('/auth/login', {
    email: user.email,
    password: SEED_PASSWORD,
  });
  const me = expect(login, [200], `entrar como ${user.email}`);
  console.log(
    `  ${registered.status === 201 ? 'criado ' : 'já existe'} ${role.padEnd(8)} ${user.email}`,
  );
  return { http, id: me.id };
}

async function seedServices(provider, wanted) {
  const existing = expect(
    await provider.http.get(`/services?providerId=${provider.id}&pageSize=100`),
    [200],
    'listar serviços',
  ).items;
  const created = [];
  for (const service of wanted) {
    const found = existing.find((s) => s.name === service.name);
    if (found) {
      created.push(found);
      continue;
    }
    created.push(
      expect(
        await provider.http.post('/services', service),
        [201],
        `criar ${service.name}`,
      ),
    );
  }
  return created;
}

const inDays = (days) => new Date(Date.now() + days * 86_400_000).toISOString();

async function main() {
  assertDevelopment();
  console.log(`Seed contra ${API_URL}\n`);

  console.log('Prestadores e serviços:');
  const providers = [];
  for (const spec of PROVIDERS) {
    const provider = await signIn(spec, 'PROVIDER');
    provider.services = await seedServices(provider, spec.services);
    providers.push(provider);
  }

  console.log('\nClientes:');
  const clients = [];
  for (const spec of CLIENTS) {
    const client = await signIn(spec, 'CLIENT');
    // A Idempotency-Key garante que repetir o seed não carrega saldo outra vez.
    expect(
      await client.http.post(
        '/payments',
        { amountCents: spec.topUpCents, method: 'CARD' },
        { 'Idempotency-Key': `seed-${spec.email.split('@')[0]}` },
      ),
      [200, 201],
      'carregar saldo',
    );
    clients.push(client);
  }

  console.log('\nReservas:');
  const [ana] = clients;
  const [barber, masseuse] = providers;
  const haveBookings =
    expect(await ana.http.get('/bookings'), [200], 'listar reservas').total > 0;
  if (haveBookings) {
    console.log('  a Ana já tem reservas, nada a fazer');
  } else {
    const book = async (service, days) =>
      expect(
        await ana.http.post('/bookings', {
          serviceId: service.id,
          scheduledAt: inDays(days),
        }),
        [201],
        `reservar ${service.name}`,
      );
    await book(barber.services[0], 3); // fica confirmada
    const toCancel = await book(barber.services[1], 5);
    const toComplete = await book(masseuse.services[0], 7);
    expect(
      await ana.http.post(`/bookings/${toCancel.id}/cancel`),
      [200],
      'cancelar',
    );
    expect(
      await masseuse.http.post(`/bookings/${toComplete.id}/complete`),
      [200],
      'concluir',
    );
    console.log('  3 reservas da Ana: 1 confirmada, 1 cancelada e 1 concluída');
  }

  console.log(`\nPronto. Entre com qualquer conta, senha: ${SEED_PASSWORD}`);
  for (const u of [...PROVIDERS, ...CLIENTS]) console.log(`  ${u.email}`);
}

main().catch((error) => {
  console.error(`\nSeed falhou: ${error.message}`);
  process.exit(1);
});
