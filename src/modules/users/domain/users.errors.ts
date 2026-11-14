export abstract class UsersDomainError extends Error {
  constructor(message: string) {
    super(message);
    this.name = new.target.name;
  }
}

export class DepositLimitExceededError extends UsersDomainError {
  constructor() {
    super('O depósito ultrapassa o saldo máximo permitido');
  }
}
