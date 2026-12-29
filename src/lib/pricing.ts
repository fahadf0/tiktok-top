export type Priceable = {
  unitCost: number;
  unitPrice: number;
  minQuantity: number;
  maxQuantity: number;
  usesBudget: boolean;
  minBudget: number;
  maxBudget: number;
  budgetFeeBps: number;
};

export type Quote = {
  quantity: number;
  budget: number;
  subtotal: number;
  budgetFee: number;
  total: number;
  cost: number;
};

export type QuoteResult = { ok: true; quote: Quote } | { ok: false; error: "quantity" | "budget" | "total" };

/** Payments and columns are 32-bit integers. */
const MAX_TOTAL = 2_000_000_000;

/** The one price formula. The browser uses it for display, the server for charging. */
export function quote(service: Priceable, quantity: number, budget: number): QuoteResult {
  if (!Number.isInteger(quantity) || quantity < service.minQuantity || quantity > service.maxQuantity)
    return { ok: false, error: "quantity" };
  const spend = service.usesBudget ? budget : 0;
  if (service.usesBudget && (!Number.isInteger(spend) || spend < service.minBudget || spend > service.maxBudget))
    return { ok: false, error: "budget" };
  const subtotal = service.unitPrice * quantity;
  const budgetFee = Math.round((spend * service.budgetFeeBps) / 10_000);
  const total = subtotal + spend + budgetFee;
  const cost = service.unitCost * quantity + spend;
  if (total <= 0 || total > MAX_TOTAL || cost > MAX_TOTAL) return { ok: false, error: "total" };
  return { ok: true, quote: { quantity, budget: spend, subtotal, budgetFee, total, cost } };
}

/** Selling price for a cost and a markup over that cost, both editable in the admin form. */
export function priceFromMargin(cost: number, marginPercent: number): number {
  return Math.round(cost * (1 + marginPercent / 100));
}

export function marginPercent(cost: number, price: number): number | null {
  return cost > 0 ? Math.round(((price - cost) / cost) * 1000) / 10 : null;
}
