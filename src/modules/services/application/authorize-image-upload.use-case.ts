import { Injectable } from '@nestjs/common';
import {
  ImageStorage,
  type UploadAuthorization,
} from '../domain/image-storage.js';

@Injectable()
export class AuthorizeImageUpload {
  constructor(private readonly images: ImageStorage) {}

  execute(now?: Date): UploadAuthorization {
    return this.images.authorizeUpload(now);
  }
}
