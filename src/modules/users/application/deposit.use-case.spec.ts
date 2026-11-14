import { InMemoryUserRepository } from '../testing/in-memory-user.repository.js';
import { MAX_BALANCE_CENTS } from '../domain/user.repository.js';
import { DepositLimitExceededError } from '../domain/users.errors.js';
import { Deposit } from './deposit.use-case.js';

describe('Deposit', () => {
  const setup = async () => {
    const users = new InMemoryUserRepository();
    const user = await users.create({
      fullName: 'Ana Silva',
      nif: '123456789',
      email: 'ana@exemplo.com',
      passwordHash: 'hash',
      role: 'CLIENT',
    });
    return { users, user, deposit: new Deposit(users) };
  };

  it('novos utilizadores começam com saldo zero', async () => {
    const { user } = await setup();
    expect(user.balanceCents).toBe(0);
  });

  it('soma ao saldo e devolve o novo valor', async () => {
    const { deposit, user } = await setup();
    expect(await deposit.execute(user.id, 10_000)).toEqual({
      balanceCents: 10_000,
    });
    expect(await deposit.execute(user.id, 2_500)).toEqual({
      balanceCents: 12_500,
    });
  });

  it('aceita chegar exatamente ao limite e rejeita passar dele', async () => {
    const { deposit, user, users } = await setup();
    await expect(deposit.execute(user.id, MAX_BALANCE_CENTS)).resolves.toEqual({
      balanceCents: MAX_BALANCE_CENTS,
    });
    await expect(deposit.execute(user.id, 1)).rejects.toBeInstanceOf(
      DepositLimitExceededError,
    );
    expect(await users.balanceOf(user.id)).toBe(MAX_BALANCE_CENTS);
  });
});
