export abstract class ServicesDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class ServiceNotFoundError extends ServicesDomainError {
  constructor() {
    super('Serviço não encontrado');
  }
}

export class InvalidServiceImageError extends ServicesDomainError {
  constructor() {
    super('A imagem tem de ser uma das enviadas para a plataforma');
  }
}

export class ImageUploadsUnavailableError extends ServicesDomainError {
  constructor() {
    super('O envio de imagens não está disponível');
  }
}

export class NotServiceOwnerError extends ServicesDomainError {
  constructor() {
    super('Só o prestador dono do serviço pode alterá-lo');
  }
}
