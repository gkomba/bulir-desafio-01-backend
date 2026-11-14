export const PaymentMethod = {
  CARD: 'CARD',
  MULTICAXA_EXPRESS: 'MULTICAXA_EXPRESS',
  BANK_REFERENCE: 'BANK_REFERENCE',
} as const;
export type PaymentMethod = (typeof PaymentMethod)[keyof typeof PaymentMethod];

export const PaymentStatus = {
  PENDING: 'PENDING',
  SUCCEEDED: 'SUCCEEDED',
  FAILED: 'FAILED',
} as const;
export type PaymentStatus = (typeof PaymentStatus)[keyof typeof PaymentStatus];

/** Motivos de falha conhecidos. Os do gateway chegam como texto livre. */
export const BALANCE_LIMIT_EXCEEDED = 'BALANCE_LIMIT_EXCEEDED';

export interface PaymentEntity {
  id: string;
  userId: string;
  amountCents: number;
  method: PaymentMethod;
  status: PaymentStatus;
  failureReason: string | null;
  gatewayReference: string | null;
  idempotencyKey: string | null;
  settledAt: Date | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface NewPayment {
  userId: string;
  amountCents: number;
  method: PaymentMethod;
  idempotencyKey: string | null;
}
