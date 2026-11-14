export abstract class BookingsDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class BookableServiceNotFoundError extends BookingsDomainError {
  constructor() {
    super('Serviço não encontrado');
  }
}

export class BookingNotFoundError extends BookingsDomainError {
  constructor() {
    super('Reserva não encontrada');
  }
}

export class InsufficientBalanceError extends BookingsDomainError {
  constructor() {
    super('Saldo insuficiente');
  }
}

export class BookingNotActiveError extends BookingsDomainError {
  constructor() {
    super('A reserva já não está ativa');
  }
}

export class InvalidScheduleError extends BookingsDomainError {
  constructor() {
    super('A data da reserva tem de ser no futuro');
  }
}

export class IdempotencyKeyReusedError extends BookingsDomainError {
  constructor() {
    super('Esta Idempotency-Key já foi usada com outro pedido');
  }
}

export class ProviderBalanceLimitError extends BookingsDomainError {
  constructor() {
    super(
      'O prestador atingiu o limite de saldo e não pode receber esta reserva',
    );
  }
}
