function parseCents(amount: string): number {
  const trimmed = amount.trim();
  const match = /^(\d+)(?:\.(\d{1,2}))?$/.exec(trimmed);
  if (!match) {
    return 0;
  }
  const whole = Number.parseInt(match[1], 10);
  const frac = (match[2] ?? "").padEnd(2, "0");
  return whole * 100 + Number.parseInt(frac, 10);
}

export function formatCents(cents: number): string {
  const whole = Math.floor(cents / 100);
  const rem = cents % 100;
  return `${whole}.${String(rem).padStart(2, "0")}`;
}

export function multiplyMoney(unitPrice: string, quantity: number): string {
  const cents = parseCents(unitPrice);
  return formatCents(cents * quantity);
}

const CURRENCY_LOCALE: Record<string, string> = {
  INR: "en-IN",
  USD: "en-US",
  GBP: "en-GB",
  AED: "en-AE",
};

export function formatCurrency(amount: string, currency = "INR"): string {
  const code = (currency || "INR").toUpperCase();
  const locale = CURRENCY_LOCALE[code] ?? "en-IN";
  const cents = parseCents(amount);
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: code,
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(cents / 100);
}

export function isFreePrice(amount: string): boolean {
  return parseCents(amount) === 0;
}

export function formatTicketPriceLabel(amount: string, currency = "INR"): string {
  if (isFreePrice(amount)) {
    return "Free";
  }
  return formatCurrency(amount, currency);
}
