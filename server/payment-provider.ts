export interface CheckoutRequest {
  paymentId: string;
  planId: string;
  amountXaf: number;
  currency: 'XAF';
  returnUrl: string;
}

export interface CheckoutResponse {
  checkoutUrl: string;
  providerTransactionId: string;
}

export interface PaymentProvider {
  createCheckout(request: CheckoutRequest): Promise<CheckoutResponse>;
  verifyPayment(providerTransactionId: string): Promise<{ paid: boolean; amountXaf: number; currency: string }>;
  handleWebhook(headers: Record<string, string | undefined>, rawBody: string): Promise<{
    eventId: string;
    providerTransactionId: string;
    status: 'paid' | 'failed';
  }>;
  refund(providerTransactionId: string): Promise<void>;
}

export function assertServerPlan(input: { id: string; durationDays: number; priceXaf: number }): void {
  const plans: Record<string, { durationDays: number; priceXaf: number }> = {
    monthly: { durationDays: 30, priceXaf: 5000 },
    half_year: { durationDays: 180, priceXaf: 30000 },
    annual: { durationDays: 365, priceXaf: 60000 },
  };
  const expected = plans[input.id];
  if (!expected || expected.durationDays !== input.durationDays || expected.priceXaf !== input.priceXaf) {
    throw new Error('Invalid server plan.');
  }
}
