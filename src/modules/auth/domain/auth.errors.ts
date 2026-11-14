export abstract class AuthDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class EmailOrNifAlreadyRegisteredError extends AuthDomainError {
  constructor() {
    super('E-mail ou NIF já registado');
  }
}

export class InvalidCredentialsError extends AuthDomainError {
  constructor() {
    super('Credenciais inválidas');
  }
}

export class InvalidSessionError extends AuthDomainError {
  constructor() {
    super('Sessão inválida');
  }
}

export class InvalidResetTokenError extends AuthDomainError {
  constructor() {
    super('Token inválido ou expirado');
  }
}

export class UserNotFoundError extends AuthDomainError {
  constructor() {
    super('Utilizador não encontrado');
  }
}

export class InvalidNifForRoleError extends AuthDomainError {
  constructor(role: 'PROVIDER' | 'CLIENT') {
    super(
      role === 'PROVIDER'
        ? 'O NIF é obrigatório para prestadores'
        : 'Clientes não têm NIF',
    );
  }
}
