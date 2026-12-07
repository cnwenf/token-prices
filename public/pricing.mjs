function rateToUsd(currency, rates) {
  if (currency === 'USD') return 1;
  const rate = typeof rates === 'number' && currency === 'CNY' ? rates : rates?.[currency];
  return Number.isFinite(rate) && rate > 0 ? rate : null;
}

export function amount(quote, field, currency, rates) {
  const value = quote.prices[field];
  if (!Number.isFinite(value)) return null;
  if (quote.currency === currency) return value;
  const sourceRate = rateToUsd(quote.currency, rates);
  const displayRate = rateToUsd(currency, rates);
  return sourceRate && displayRate ? value / sourceRate * displayRate : null;
}

export function estimate(quote, usage, currency, rates) {
  const quantities = [usage.input, usage.output, usage.read, usage.write];
  if (quantities.some(value => !Number.isFinite(value) || value < 0) || usage.read + usage.write > 100) {
    return null;
  }
  const parts = {
    input: usage.input * (1 - (usage.read + usage.write) / 100),
    output: usage.output,
    read: usage.input * usage.read / 100,
    write: usage.input * usage.write / 100,
  };
  let total = 0;
  for (const [field, quantity] of Object.entries(parts)) {
    if (quantity === 0) continue;
    const price = amount(quote, field, currency, rates);
    if (price === null) return null;
    total += quantity * price;
  }
  return total;
}

export function ranked(rows, getValue, descending = false) {
  return rows.map(row => ({ row, value: getValue(row) })).sort((a, b) => {
    if (a.value === null) return b.value === null ? 0 : 1;
    if (b.value === null) return -1;
    return descending ? b.value - a.value : a.value - b.value;
  }).map(entry => entry.row);
}

const formatters = new Map();
export function formatPrice(value, currency, locale = 'en') {
  if (!Number.isFinite(value)) return '—';
  const tiny = value > 0 && value < 0.0001;
  const key = [locale, currency, tiny].join('/');
  if (!formatters.has(key)) {
    const precision = tiny
      ? { maximumSignificantDigits: 2 }
      : { minimumFractionDigits: 2, maximumFractionDigits: 4 };
    formatters.set(key, new Intl.NumberFormat(locale, {
      style: 'currency', currency, currencyDisplay: 'narrowSymbol', numberingSystem: 'latn', ...precision,
    }));
  }
  return formatters.get(key).format(value);
}
