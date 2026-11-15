import { createHash } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import {
  ImageStorage,
  type UploadAuthorization,
} from '../domain/image-storage.js';
import { ImageUploadsUnavailableError } from '../domain/services.errors.js';

/** A pasta, no Cloudinary, onde ficam as imagens dos serviços. */
export const IMAGE_FOLDER = 'bulir/services';
export const ALLOWED_IMAGE_FORMATS = 'jpg,jpeg,png,webp';

interface Credentials {
  cloudName: string;
  apiKey: string;
  apiSecret: string;
}

/**
 * Assina os parâmetros como o Cloudinary pede: ordenados por nome, `nome=valor` unidos por
 * `&`, com o segredo no fim, e SHA-1 em hexadecimal.
 * https://cloudinary.com/documentation/authentication_signatures
 */
export function signCloudinaryParams(
  params: Record<string, string | number>,
  apiSecret: string,
): string {
  const toSign = Object.keys(params)
    .sort()
    .map((key) => `${key}=${params[key]}`)
    .join('&');
  return createHash('sha1').update(`${toSign}${apiSecret}`).digest('hex');
}

@Injectable()
export class CloudinaryImageStorage extends ImageStorage {
  constructor(private readonly config: ConfigService) {
    super();
  }

  authorizeUpload(now: Date = new Date()): UploadAuthorization {
    const { cloudName, apiKey, apiSecret } = this.credentials();
    const timestamp = Math.floor(now.getTime() / 1000);
    // Tudo o que a app não pode alterar vai assinado: a pasta e os formatos aceites.
    const signed = {
      allowed_formats: ALLOWED_IMAGE_FORMATS,
      folder: IMAGE_FOLDER,
      timestamp,
    };
    return {
      uploadUrl: `https://api.cloudinary.com/v1_1/${cloudName}/image/upload`,
      apiKey,
      timestamp,
      folder: signed.folder,
      allowedFormats: signed.allowed_formats,
      signature: signCloudinaryParams(signed, apiSecret),
    };
  }

  isOwnImageUrl(value: string): boolean {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME')?.trim();
    if (!cloudName) return false;
    let url: URL;
    try {
      url = new URL(value);
    } catch {
      return false;
    }
    // Só https, no domínio das imagens do Cloudinary, na conta e na pasta certas, sem
    // credenciais, porta, parâmetros nem fragmento.
    if (
      url.protocol !== 'https:' ||
      url.hostname !== 'res.cloudinary.com' ||
      url.port !== '' ||
      url.username !== '' ||
      url.password !== '' ||
      url.search !== '' ||
      url.hash !== ''
    ) {
      return false;
    }
    const prefix = `/${cloudName}/image/upload/`;
    if (!url.pathname.startsWith(prefix)) return false;
    // [transformações/][v123456/]bulir/services/<nome>.<formato>
    const rest = url.pathname.slice(prefix.length);
    return new RegExp(
      `^([A-Za-z0-9_,.:-]+/)*${IMAGE_FOLDER}/[A-Za-z0-9_-]+\\.(jpg|jpeg|png|webp)$`,
      'i',
    ).test(rest);
  }

  private credentials(): Credentials {
    const cloudName = this.config.get<string>('CLOUDINARY_CLOUD_NAME')?.trim();
    const apiKey = this.config.get<string>('CLOUDINARY_API_KEY')?.trim();
    const apiSecret = this.config.get<string>('CLOUDINARY_API_SECRET')?.trim();
    if (!cloudName || !apiKey || !apiSecret) {
      throw new ImageUploadsUnavailableError();
    }
    return { cloudName, apiKey, apiSecret };
  }
}
