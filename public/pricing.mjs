export function amount(quote, field, currency, rate) {
  const value = quote.prices[field];
  if (!Number.isFinite(value)) return null;
  if (quote.currency === currency) return value;
  if (!rate) return null;
  return currency === 'CNY' ? value * rate : value / rate;
}

export function estimate(quote, usage, currency, rate) {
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
    const price = amount(quote, field, currency, rate);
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

const figures = new Intl.NumberFormat('en', { minimumFractionDigits: 2, maximumFractionDigits: 4 });
export function formatPrice(value, currency) {
  if (!Number.isFinite(value)) return '—';
  const symbol = currency === 'CNY' ? '¥' : '$';
  if (value > 0 && value < 0.0001) return symbol + value.toPrecision(2);
  return symbol + figures.format(value);
}
