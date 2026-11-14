import { ROUTE_ARGS_METADATA } from '@nestjs/common/constants.js';
import type { ExecutionContext } from '@nestjs/common';
import { Role } from '../../../users/domain/role.enum.js';
import { User } from './user.decorator.js';

class Probe {
  handler(@User() _user: unknown, @User('id') _id: unknown) {}
}

describe('@User', () => {
  const user = { id: 'u1', role: Role.CLIENT };
  const context = {
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;

  const factories = Object.values(
    Reflect.getMetadata(ROUTE_ARGS_METADATA, Probe, 'handler') as Record<
      string,
      {
        factory: (data: unknown, ctx: ExecutionContext) => unknown;
        data: unknown;
      }
    >,
  );

  it('devolve o utilizador do token sem argumento', () => {
    const { factory, data } = factories.find((f) => f.data === undefined)!;
    expect(factory(data, context)).toEqual(user);
  });

  it('devolve só o campo pedido', () => {
    const { factory, data } = factories.find((f) => f.data === 'id')!;
    expect(factory(data, context)).toBe('u1');
  });
});
