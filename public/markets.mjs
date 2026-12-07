export function currencyRates(exchange) {
  const { rates = {}, rate } = exchange || {};
  return { USD: 1, ...(rate > 0 ? { CNY: rate } : {}), ...rates };
}

export function resolveCurrency(zone, preferences, market, rates, manual) {
  const supported = code => code && Number.isFinite(rates[code]) && rates[code] > 0;
  if (supported(manual)) return manual;
  const region = market.zones[zone];
  if (region && market.currencies[region]) {
    const local = market.currencies[region];
    return supported(local) ? local : 'USD';
  }
  for (const preference of preferences) {
    try {
      const local = new Intl.Locale(preference).maximize();
      const currency = market.currencies[local.region];
      if (supported(currency)) return currency;
    } catch (error) {
      if (!(error instanceof RangeError || error instanceof TypeError)) throw error;
    }
  }
  return 'USD';
}
