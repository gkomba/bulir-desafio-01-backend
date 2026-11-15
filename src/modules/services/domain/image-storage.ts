/** O que a app precisa para enviar uma imagem diretamente ao serviço de armazenamento. */
export interface UploadAuthorization {
  /** Para onde enviar (POST multipart). */
  uploadUrl: string;
  apiKey: string;
  /** Segundos desde 1970; a assinatura só vale para este instante. */
  timestamp: number;
  folder: string;
  allowedFormats: string;
  signature: string;
}

/**
 * Armazenamento das imagens dos serviços. A app envia a imagem diretamente ao serviço
 * (o ficheiro nunca passa pela API) com uma autorização assinada pelo backend, e depois
 * entrega o endereço à API, que só o aceita se for mesmo daqui.
 */
export abstract class ImageStorage {
  /** Falha com `ImageUploadsUnavailableError` se o armazenamento não estiver configurado. */
  abstract authorizeUpload(now?: Date): UploadAuthorization;

  /** Só os endereços das imagens que este armazenamento guarda; nunca um endereço qualquer. */
  abstract isOwnImageUrl(url: string): boolean;
}
