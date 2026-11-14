import { MAX_BALANCE_CENTS } from '../../users/domain/user.repository.js';
import { IdempotencyKeyReusedError } from '../domain/payments.errors.js';
import {
  createPaymentsContext,
  type PaymentsContext,
  ThrowingGateway,
} from '../testing/payments-test-context.js';

const card = { amountCents: 10_000, method: 'CARD' } as const;

describe('CreatePayment', () => {
  let ctx: PaymentsContext;
  beforeEach(() => {
    ctx = createPaymentsContext();
  });

  describe('aprovado', () => {
    it('credita o saldo e devolve o pagamento SUCCEEDED com referência', async () => {
      const user = await ctx.newClient(500);
      const { payment, replayed } = await ctx.createPayment.execute(
        user.id,
        card,
      );

      expect(replayed).toBe(false);
      expect(payment).toMatchObject({
        userId: user.id,
        amountCents: 10_000,
        method: 'CARD',
        status: 'SUCCEEDED',
        failureReason: null,
      });
      expect(payment.gatewayReference).toMatch(/^SIM-[0-9A-F]{8}$/);
      expect(payment.settledAt).toBeInstanceOf(Date);
      expect(await ctx.users.balanceOf(user.id)).toBe(10_500);
    });

    it.each(['CARD', 'MULTICAXA_EXPRESS', 'BANK_REFERENCE'] as const)(
      'aceita o método %s',
      async (method) => {
        const user = await ctx.newClient();
        const { payment } = await ctx.createPayment.execute(user.id, {
          amountCents: 100,
          method,
        });
        expect(payment).toMatchObject({ method, status: 'SUCCEEDED' });
      },
    );

    it('sem Idempotency-Key, dois pedidos iguais são dois pagamentos', async () => {
      const user = await ctx.newClient();
      await ctx.createPayment.execute(user.id, card);
      await ctx.createPayment.execute(user.id, card);
      expect(await ctx.users.balanceOf(user.id)).toBe(20_000);
      expect(ctx.payments.items).toHaveLength(2);
    });
  });

  describe('recusado', () => {
    it('DECLINED: fica FAILED e não mexe no saldo', async () => {
      const user = await ctx.newClient(500);
      const { payment } = await ctx.createPayment.execute(user.id, {
        ...card,
        simulation: 'DECLINED',
      });
      expect(payment).toMatchObject({
        status: 'FAILED',
        failureReason: 'DECLINED_BY_ISSUER',
        gatewayReference: null,
      });
      expect(await ctx.users.balanceOf(user.id)).toBe(500);
    });

    it('GATEWAY_ERROR: fica FAILED e não mexe no saldo', async () => {
      const user = await ctx.newClient(500);
      const { payment } = await ctx.createPayment.execute(user.id, {
        ...card,
        simulation: 'GATEWAY_ERROR',
      });
      expect(payment).toMatchObject({
        status: 'FAILED',
        failureReason: 'GATEWAY_UNAVAILABLE',
      });
      expect(await ctx.users.balanceOf(user.id)).toBe(500);
    });

    it('se o gateway lançar uma exceção, o pagamento fica FAILED e não rebenta', async () => {
      const broken = createPaymentsContext(new ThrowingGateway());
      const user = await broken.newClient(500);
      const { payment } = await broken.createPayment.execute(user.id, card);
      expect(payment).toMatchObject({
        status: 'FAILED',
        failureReason: 'GATEWAY_UNAVAILABLE',
      });
      expect(await broken.users.balanceOf(user.id)).toBe(500);
    });

    it('um pagamento recusado fica registado no histórico', async () => {
      const user = await ctx.newClient();
      await ctx.createPayment.execute(user.id, {
        ...card,
        simulation: 'DECLINED',
      });
      const page = await ctx.listPayments.execute({
        userId: user.id,
        page: 1,
        pageSize: 10,
      });
      expect(page.total).toBe(1);
      expect(page.items[0].status).toBe('FAILED');
    });
  });

  describe('limite de saldo', () => {
    it('aceita chegar exatamente ao limite', async () => {
      const user = await ctx.newClient(MAX_BALANCE_CENTS - 10_000);
      const { payment } = await ctx.createPayment.execute(user.id, card);
      expect(payment.status).toBe('SUCCEEDED');
      expect(await ctx.users.balanceOf(user.id)).toBe(MAX_BALANCE_CENTS);
    });

    it('com 1 cêntimo a mais, fica FAILED e o saldo não muda', async () => {
      const user = await ctx.newClient(MAX_BALANCE_CENTS - 9_999);
      const { payment } = await ctx.createPayment.execute(user.id, card);
      expect(payment).toMatchObject({
        status: 'FAILED',
        failureReason: 'BALANCE_LIMIT_EXCEEDED',
      });
      expect(await ctx.users.balanceOf(user.id)).toBe(
        MAX_BALANCE_CENTS - 9_999,
      );
    });
  });

  describe('idempotência', () => {
    it('a mesma chave devolve o mesmo pagamento e só credita uma vez', async () => {
      const user = await ctx.newClient();
      const first = await ctx.createPayment.execute(user.id, {
        ...card,
        idempotencyKey: 'abc-1',
      });
      const second = await ctx.createPayment.execute(user.id, {
        ...card,
        idempotencyKey: 'abc-1',
      });

      expect(first.replayed).toBe(false);
      expect(second.replayed).toBe(true);
      expect(second.payment.id).toBe(first.payment.id);
      expect(await ctx.users.balanceOf(user.id)).toBe(10_000);
      expect(ctx.payments.items).toHaveLength(1);
    });

    it('repetir um pedido recusado devolve o mesmo FAILED, sem nova tentativa', async () => {
      const user = await ctx.newClient();
      const first = await ctx.createPayment.execute(user.id, {
        ...card,
        idempotencyKey: 'k',
        simulation: 'DECLINED',
      });
      // Mesmo que agora o simulador aprovasse, a chave já tem resultado.
      const second = await ctx.createPayment.execute(user.id, {
        ...card,
        idempotencyKey: 'k',
      });
      expect(second.payment.id).toBe(first.payment.id);
      expect(second.payment.status).toBe('FAILED');
      expect(await ctx.users.balanceOf(user.id)).toBe(0);
    });

    it('a mesma chave com outro valor ou método é rejeitada', async () => {
      const user = await ctx.newClient();
      await ctx.createPayment.execute(user.id, {
        ...card,
        idempotencyKey: 'k',
      });
      await expect(
        ctx.createPayment.execute(user.id, {
          ...card,
          amountCents: 99,
          idempotencyKey: 'k',
        }),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
      await expect(
        ctx.createPayment.execute(user.id, {
          ...card,
          method: 'BANK_REFERENCE',
          idempotencyKey: 'k',
        }),
      ).rejects.toBeInstanceOf(IdempotencyKeyReusedError);
      expect(await ctx.users.balanceOf(user.id)).toBe(10_000);
    });

    it('chaves iguais de utilizadores diferentes não se misturam', async () => {
      const a = await ctx.newClient();
      const b = await ctx.newClient();
      await ctx.createPayment.execute(a.id, { ...card, idempotencyKey: 'k' });
      const other = await ctx.createPayment.execute(b.id, {
        ...card,
        idempotencyKey: 'k',
      });
      expect(other.replayed).toBe(false);
      expect(await ctx.users.balanceOf(b.id)).toBe(10_000);
    });
  });
});
