import {
  ImageStorage,
  type UploadAuthorization,
} from '../domain/image-storage.js';
import { ImageUploadsUnavailableError } from '../domain/services.errors.js';

/** Aceita só os endereços que começam por `https://imagens.teste/`. */
export class FakeImageStorage extends ImageStorage {
  available = true;

  authorizeUpload(now: Date = new Date()): UploadAuthorization {
    if (!this.available) throw new ImageUploadsUnavailableError();
    return {
      uploadUrl: 'https://upload.teste/imagens',
      apiKey: 'chave',
      timestamp: Math.floor(now.getTime() / 1000),
      folder: 'bulir/services',
      allowedFormats: 'jpg,png',
      signature: 'assinatura',
    };
  }

  isOwnImageUrl(url: string): boolean {
    return this.available && url.startsWith('https://imagens.teste/');
  }
}
