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

export class NotServiceOwnerError extends ServicesDomainError {
  constructor() {
    super('Só o prestador dono do serviço pode alterá-lo');
  }
}
