import { corsOptions, parseCorsOrigins } from './cors.js';

describe('parseCorsOrigins', () => {
  it('sem valor, não autoriza nenhuma origem', () => {
    expect(parseCorsOrigins(undefined)).toEqual([]);
    expect(parseCorsOrigins('')).toEqual([]);
    expect(parseCorsOrigins('  ,  , ')).toEqual([]);
  });

  it('aceita uma origem', () => {
    expect(parseCorsOrigins('http://localhost:5173')).toEqual([
      'http://localhost:5173',
    ]);
  });

  it('separa várias origens por vírgulas, ignorando espaços', () => {
    expect(
      parseCorsOrigins(' http://localhost:5173 , http://localhost:8081 '),
    ).toEqual(['http://localhost:5173', 'http://localhost:8081']);
  });

  it('reduz cada endereço à origem: sem barra final nem caminho', () => {
    expect(
      parseCorsOrigins(
        'http://localhost:5173/, https://app.exemplo.com/entrar?x=1',
      ),
    ).toEqual(['http://localhost:5173', 'https://app.exemplo.com']);
  });

  it('não repete origens', () => {
    expect(parseCorsOrigins('http://a.com,http://a.com/,http://b.com')).toEqual(
      ['http://a.com', 'http://b.com'],
    );
  });

  it('distingue o esquema e a porta', () => {
    expect(
      parseCorsOrigins('http://a.com,https://a.com,http://a.com:8080'),
    ).toEqual(['http://a.com', 'https://a.com', 'http://a.com:8080']);
  });

  it.each(['*', 'http://a.com,*', ' * '])(
    'recusa o curinga em "%s": com cookies as origens têm de ser explícitas',
    (valor) => {
      expect(() => parseCorsOrigins(valor)).toThrow(/não pode ser "\*"/);
    },
  );

  it('os erros dizem de que variável vem o valor inválido', () => {
    expect(() => parseCorsOrigins('x y', 'FRONTEND_URL')).toThrow(
      /^FRONTEND_URL tem um endereço inválido/,
    );
    expect(() => parseCorsOrigins('*', 'FRONTEND_URL')).toThrow(
      /^FRONTEND_URL não pode ser/,
    );
    expect(() => parseCorsOrigins('x y')).toThrow(
      /^CORS_ORIGINS tem um endereço inválido/,
    );
  });

  it('nunca autoriza a origem "null" (páginas isoladas e ficheiros locais)', () => {
    expect(() => parseCorsOrigins('null')).toThrow(/endereço inválido/);
    expect(() => parseCorsOrigins('localhost:5173')).toThrow(
      /endereço inválido/,
    );
    expect(() => parseCorsOrigins('file:///tmp/a.html')).toThrow(
      /endereço inválido/,
    );
    expect(() => parseCorsOrigins('data:text/html,x')).toThrow(
      /endereço inválido/,
    );
  });

  it.each([
    'localhost:5173',
    'não é um endereço',
    'http//a.com',
    'ftp://a.com',
  ])(
    'recusa o endereço inválido "%s", em vez de o ignorar em silêncio',
    (valor) => {
      expect(() => parseCorsOrigins(valor)).toThrow(/endereço inválido/);
    },
  );
});

describe('corsOptions', () => {
  const options = corsOptions(['http://localhost:5173']);

  it('autoriza só as origens indicadas, com credenciais', () => {
    expect(options.origin).toEqual(['http://localhost:5173']);
    expect(options.credentials).toBe(true);
  });

  it('permite os cabeçalhos que os clientes web enviam', () => {
    expect(options.allowedHeaders).toEqual([
      'Content-Type',
      'Authorization',
      'X-Client-Type',
      'Idempotency-Key',
    ]);
  });

  it('permite todos os métodos da API', () => {
    expect(options.methods).toEqual([
      'GET',
      'POST',
      'PATCH',
      'PUT',
      'DELETE',
      'OPTIONS',
    ]);
  });

  it('deixa o navegador ler o cabeçalho de repetição da idempotência', () => {
    expect(options.exposedHeaders).toContain('Idempotent-Replayed');
  });
});
