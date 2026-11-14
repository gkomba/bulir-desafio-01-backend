import { PaymentNotFoundError } from '../domain/payments.errors.js';
import {
  createPaymentsContext,
  type PaymentsContext,
} from '../testing/payments-test-context.js';

describe('histórico de pagamentos', () => {
  let ctx: PaymentsContext;
  let ana: Awaited<ReturnType<PaymentsContext['newClient']>>;
  let bruno: Awaited<ReturnType<PaymentsContext['newClient']>>;
  let anaIds: string[];

  beforeEach(async () => {
    ctx = createPaymentsContext();
    ana = await ctx.newClient();
    bruno = await ctx.newClient();
    anaIds = [];
    for (const simulation of ['SUCCESS', 'DECLINED', 'SUCCESS'] as const) {
      const { payment } = await ctx.createPayment.execute(ana.id, {
        amountCents: 1_000,
        method: 'CARD',
        simulation,
      });
      anaIds.push(payment.id);
    }
    await ctx.createPayment.execute(bruno.id, {
      amountCents: 500,
      method: 'CARD',
    });
  });

  it('lista só os pagamentos do utilizador, dos mais recentes para os mais antigos', async () => {
    const page = await ctx.listPayments.execute({
      userId: ana.id,
      page: 1,
      pageSize: 20,
    });
    expect(page.total).toBe(3);
    expect(page.items.map((p) => p.id)).toEqual([...anaIds].reverse());
  });

  it('filtra por estado', async () => {
    const failed = await ctx.listPayments.execute({
      userId: ana.id,
      page: 1,
      pageSize: 20,
      status: 'FAILED',
    });
    expect(failed.items.map((p) => p.id)).toEqual([anaIds[1]]);
    const ok = await ctx.listPayments.execute({
      userId: ana.id,
      page: 1,
      pageSize: 20,
      status: 'SUCCEEDED',
    });
    expect(ok.total).toBe(2);
  });

  it('pagina', async () => {
    const page = await ctx.listPayments.execute({
      userId: ana.id,
      page: 2,
      pageSize: 2,
    });
    expect(page.items).toHaveLength(1);
    expect(page.total).toBe(3);
  });

  it('get: o dono vê o pagamento e os outros recebem 404', async () => {
    await expect(
      ctx.getPayment.execute(ana.id, anaIds[0]),
    ).resolves.toMatchObject({ id: anaIds[0] });
    await expect(
      ctx.getPayment.execute(bruno.id, anaIds[0]),
    ).rejects.toBeInstanceOf(PaymentNotFoundError);
    await expect(
      ctx.getPayment.execute(ana.id, 'nao-existe'),
    ).rejects.toBeInstanceOf(PaymentNotFoundError);
  });
});
