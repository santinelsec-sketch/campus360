export type AccountState =
  | 'PENDING_EMAIL'
  | 'EMAIL_CONFIRMED'
  | 'PENDING_PAYMENT'
  | 'PAYMENT_CONFIRMED'
  | 'ACTIVE'
  | 'EXPIRED'
  | 'SUSPENDED'
  | 'CANCELLED';

export const ALL_ACCOUNT_STATES: readonly AccountState[] = [
  'PENDING_EMAIL',
  'EMAIL_CONFIRMED',
  'PENDING_PAYMENT',
  'PAYMENT_CONFIRMED',
  'ACTIVE',
  'EXPIRED',
  'SUSPENDED',
  'CANCELLED',
] as const;

const transitions: Record<AccountState, readonly AccountState[]> = {
  PENDING_EMAIL: ['EMAIL_CONFIRMED', 'CANCELLED'],
  EMAIL_CONFIRMED: ['PENDING_PAYMENT', 'CANCELLED'],
  PENDING_PAYMENT: ['PAYMENT_CONFIRMED', 'CANCELLED'],
  PAYMENT_CONFIRMED: ['ACTIVE'],
  ACTIVE: ['EXPIRED', 'SUSPENDED', 'CANCELLED'],
  EXPIRED: ['PENDING_PAYMENT', 'CANCELLED'],
  SUSPENDED: ['ACTIVE', 'CANCELLED'],
  CANCELLED: [],
};

export function isAccountState(value: unknown): value is AccountState {
  return typeof value === 'string' && ALL_ACCOUNT_STATES.includes(value as AccountState);
}

export function canTransition(from: AccountState, to: AccountState): boolean {
  return transitions[from]?.includes(to) ?? false;
}

export function assertTransition(from: AccountState, to: AccountState): void {
  if (!canTransition(from, to)) {
    throw new Error(`Transition d'état de compte interdite : ${from} -> ${to}`);
  }
}
