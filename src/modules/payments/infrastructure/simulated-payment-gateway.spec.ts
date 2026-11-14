import { SimulatedPaymentGateway } from './simulated-payment-gateway.js';

const request = {
  paymentId: 'p1',
  amountCents: 1_000,
  method: 'CARD',
} as const;

describe('SimulatedPaymentGateway', () => {
  const gateway = new SimulatedPaymentGateway();

  it('aprova por defeito, com uma referência SIM-XXXXXXXX', async () => {
    const result = await gateway.charge(request);
    expect(result).toEqual({
      status: 'approved',
      reference: expect.stringMatching(/^SIM-[0-9A-F]{8}$/),
    });
  });

  it('aprova com o cenário SUCCESS e gera referências diferentes', async () => {
    const a = await gateway.charge({ ...request, simulation: 'SUCCESS' });
    const b = await gateway.charge({ ...request, simulation: 'SUCCESS' });
    expect(a).toMatchObject({ status: 'approved' });
    expect(a).not.toEqual(b);
  });

  it('recusa com o cenário DECLINED', async () => {
    expect(
      await gateway.charge({ ...request, simulation: 'DECLINED' }),
    ).toEqual({
      status: 'declined',
      reason: 'DECLINED_BY_ISSUER',
    });
  });

  it('falha com o cenário GATEWAY_ERROR', async () => {
    expect(
      await gateway.charge({ ...request, simulation: 'GATEWAY_ERROR' }),
    ).toEqual({
      status: 'error',
      reason: 'GATEWAY_UNAVAILABLE',
    });
  });
});
