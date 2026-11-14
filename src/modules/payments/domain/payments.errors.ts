export abstract class PaymentsDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class PaymentNotFoundError extends PaymentsDomainError {
  constructor() {
    super('Pagamento não encontrado');
  }
}

export class IdempotencyKeyReusedError extends PaymentsDomainError {
  constructor() {
    super('Esta Idempotency-Key já foi usada com outro pedido');
  }
}
