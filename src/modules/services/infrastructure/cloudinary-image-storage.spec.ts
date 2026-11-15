import { createHash } from 'node:crypto';
import { ConfigService } from '@nestjs/config';
import { ImageUploadsUnavailableError } from '../domain/services.errors.js';
import {
  ALLOWED_IMAGE_FORMATS,
  CloudinaryImageStorage,
  IMAGE_FOLDER,
  signCloudinaryParams,
} from './cloudinary-image-storage.js';

const config = (values: Record<string, string>) => new ConfigService(values);
const SEGREDO = 'segredo-super-secreto';
const completo = {
  CLOUDINARY_CLOUD_NAME: 'minha-nuvem',
  CLOUDINARY_API_KEY: '123456789012345',
  CLOUDINARY_API_SECRET: SEGREDO,
};

describe('signCloudinaryParams', () => {
  it('é o SHA-1 de "nome=valor" ordenados por nome, unidos por &, mais o segredo', () => {
    const esperado = createHash('sha1')
      .update('folder=a/b&timestamp=1700000000segredo')
      .digest('hex');
    expect(
      signCloudinaryParams({ timestamp: 1700000000, folder: 'a/b' }, 'segredo'),
    ).toBe(esperado);
  });

  it('não depende da ordem em que os parâmetros foram dados', () => {
    const a = signCloudinaryParams({ b: 2, a: 1, c: 3 }, 's');
    const b = signCloudinaryParams({ c: 3, a: 1, b: 2 }, 's');
    expect(a).toBe(b);
  });

  it('muda se mudar um valor, um nome ou o segredo', () => {
    const base = signCloudinaryParams({ folder: 'x', timestamp: 1 }, 's');
    expect(signCloudinaryParams({ folder: 'y', timestamp: 1 }, 's')).not.toBe(
      base,
    );
    expect(signCloudinaryParams({ folder: 'x', timestamp: 2 }, 's')).not.toBe(
      base,
    );
    expect(signCloudinaryParams({ folder: 'x', timestamp: 1 }, 't')).not.toBe(
      base,
    );
  });

  it('tem 40 caracteres hexadecimais', () => {
    expect(signCloudinaryParams({ a: 1 }, 's')).toMatch(/^[0-9a-f]{40}$/);
  });
});

describe('CloudinaryImageStorage.authorizeUpload', () => {
  const storage = new CloudinaryImageStorage(config(completo));
  const agora = new Date('2026-11-15T10:00:00.000Z');

  it('devolve o necessário para a app enviar diretamente ao Cloudinary', () => {
    const a = storage.authorizeUpload(agora);
    expect(a).toMatchObject({
      uploadUrl: 'https://api.cloudinary.com/v1_1/minha-nuvem/image/upload',
      apiKey: '123456789012345',
      timestamp: Math.floor(agora.getTime() / 1000),
      folder: IMAGE_FOLDER,
      allowedFormats: ALLOWED_IMAGE_FORMATS,
    });
  });

  it('assina a pasta, os formatos e o instante, e mais nada', () => {
    const a = storage.authorizeUpload(agora);
    expect(a.signature).toBe(
      createHash('sha1')
        .update(
          `allowed_formats=${ALLOWED_IMAGE_FORMATS}&folder=${IMAGE_FOLDER}&timestamp=${a.timestamp}${SEGREDO}`,
        )
        .digest('hex'),
    );
  });

  it('nunca devolve o segredo, nem sequer como parte de outro valor', () => {
    expect(JSON.stringify(storage.authorizeUpload(agora))).not.toContain(
      SEGREDO,
    );
  });

  it('o instante vem do relógio: duas horas diferentes dão assinaturas diferentes', () => {
    const a = storage.authorizeUpload(new Date('2026-11-15T10:00:00Z'));
    const b = storage.authorizeUpload(new Date('2026-11-15T10:00:01Z'));
    expect(b.timestamp).toBe(a.timestamp + 1);
    expect(b.signature).not.toBe(a.signature);
  });

  it('só se aceitam imagens: jpg, jpeg, png e webp', () => {
    expect(ALLOWED_IMAGE_FORMATS.split(',').sort()).toEqual([
      'jpeg',
      'jpg',
      'png',
      'webp',
    ]);
  });

  it.each([
    ['sem nada', {}],
    ['sem o nome da conta', { ...completo, CLOUDINARY_CLOUD_NAME: '' }],
    ['sem a chave', { ...completo, CLOUDINARY_API_KEY: '' }],
    ['sem o segredo', { ...completo, CLOUDINARY_API_SECRET: '   ' }],
  ])('%s, o envio fica indisponível', (_nome, valores) => {
    expect(() =>
      new CloudinaryImageStorage(config(valores)).authorizeUpload(),
    ).toThrow(ImageUploadsUnavailableError);
  });

  it('ignora espaços à volta dos valores', () => {
    const s = new CloudinaryImageStorage(
      config({
        CLOUDINARY_CLOUD_NAME: '  minha-nuvem ',
        CLOUDINARY_API_KEY: ' 1 ',
        CLOUDINARY_API_SECRET: ' s ',
      }),
    );
    expect(s.authorizeUpload(agora).uploadUrl).toContain('/v1_1/minha-nuvem/');
  });
});

describe('CloudinaryImageStorage.isOwnImageUrl', () => {
  const storage = new CloudinaryImageStorage(config(completo));
  const base = 'https://res.cloudinary.com/minha-nuvem/image/upload';

  it.each([
    `${base}/v1700000000/bulir/services/abc123.jpg`,
    `${base}/bulir/services/abc123.png`,
    `${base}/v1/bulir/services/abc_123-XYZ.webp`,
    `${base}/c_fill,w_400,h_400/v1700000000/bulir/services/abc123.jpeg`,
    `${base}/c_fill,w_400,h_400,q_auto,f_auto/v1/bulir/services/abc123.jpg`,
  ])('aceita %s', (url) => {
    expect(storage.isOwnImageUrl(url)).toBe(true);
  });

  it.each([
    [
      'outro anfitrião',
      'https://evil.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'anfitrião parecido (sufixo)',
      'https://res.cloudinary.com.evil.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'anfitrião parecido (prefixo)',
      'https://evilres.cloudinary.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'http em vez de https',
      'http://res.cloudinary.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'outra conta',
      'https://res.cloudinary.com/outra-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    ['outra pasta', `${base}/v1/outra/pasta/a.jpg`],
    ['pasta com o nome parecido', `${base}/v1/bulir/servicesX/a.jpg`],
    ['fora da pasta', `${base}/v1/a.jpg`],
    ['em subpastas', `${base}/v1/bulir/services/sub/a.jpg`],
    ['formato que não é imagem', `${base}/v1/bulir/services/a.svg`],
    ['um executável', `${base}/v1/bulir/services/a.exe`],
    ['sem extensão', `${base}/v1/bulir/services/a`],
    [
      'recurso de vídeo',
      'https://res.cloudinary.com/minha-nuvem/video/upload/v1/bulir/services/a.jpg',
    ],
    ['com parâmetros', `${base}/v1/bulir/services/a.jpg?x=1`],
    ['com fragmento', `${base}/v1/bulir/services/a.jpg#x`],
    [
      'com credenciais',
      'https://user:pass@res.cloudinary.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'com porta',
      'https://res.cloudinary.com:8443/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    ['a tentar subir de pasta', `${base}/v1/bulir/services/../../outra/a.jpg`],
    [
      'com a extensão em maiúsculas (o Cloudinary distingue-as)',
      `${base}/v1/bulir/services/abc.JPG`,
    ],
    ['com a pasta em maiúsculas', `${base}/v1/Bulir/Services/abc.jpg`],
    ['com um espaço no princípio', ` ${base}/v1/bulir/services/a.jpg`],
    ['com um espaço no fim', `${base}/v1/bulir/services/a.jpg `],
    ['com uma quebra de linha no meio', `${base}/v1/bulir/services/a\n.jpg`],
    [
      'com uma tabulação',
      `https://res.cloudinary.com/minha-nuvem/image/up\tload/v1/bulir/services/a.jpg`,
    ],
    ['com %2e%2e a subir de pasta', `${base}/x/%2e%2e/bulir/services/a.jpg`],
    [
      'com ..  a subir de pasta (já resolvido pelo URL)',
      `${base}/x/../bulir/services/a.jpg`,
    ],
    [
      'com o anfitrião em maiúsculas',
      'https://RES.cloudinary.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'com o ponto final do anfitrião',
      'https://res.cloudinary.com./minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    [
      'com userinfo disfarçado',
      'https://res.cloudinary.com@evil.com/minha-nuvem/image/upload/v1/bulir/services/a.jpg',
    ],
    ['vazio', ''],
    ['texto que não é um endereço', 'não é um endereço'],
    ['javascript:', 'javascript:alert(1)'],
    ['data:', 'data:image/png;base64,AAAA'],
  ])('recusa %s', (_nome, url) => {
    expect(storage.isOwnImageUrl(url)).toBe(false);
  });

  it('sem a conta configurada, não aceita nenhum endereço', () => {
    const sem = new CloudinaryImageStorage(config({}));
    expect(sem.isOwnImageUrl(`${base}/v1/bulir/services/a.jpg`)).toBe(false);
  });
});
