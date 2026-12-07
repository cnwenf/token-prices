import { amount, estimate, formatPrice, ranked } from './pricing.mjs?v=global';
import { languages, resolveLocale, rtlLanguages, translate, translateSource } from './i18n.mjs?v=global';
import { currencyRates, resolveCurrency } from './markets.mjs';

const find = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const languageKey = 'model-price-tag.language';
const currencyKey = 'model-price-tag.currency';
const params = new URLSearchParams(location.search);
const preferences = () => navigator.languages?.length ? navigator.languages : [navigator.language];
let languagePreference = 'auto';
let currencyPreference = params.get('currency') || 'auto';
try {
  const saved = localStorage.getItem(languageKey);
  if (languages.includes(saved)) languagePreference = saved;
  if (!params.has('currency')) currencyPreference = localStorage.getItem(currencyKey) || 'auto';
} catch {
  // Automatic and session-only language selection still work without storage.
}
let locale;
let collator;
let count;
let time, currencyNames;
const t = (key, values) => translate(locale, key, values);
const sourceText = value => translateSource(locale, value);
const icon = name => `<svg class="icon" aria-hidden="true"><use href="icons.svg#${name}"></use></svg>`;
const defaults = { input: 1, output: .25, read: 0, write: 0 };
const fields = ['input', 'output', 'read', 'write', 'total'];
const pageSize = 16;
const modelPositions = new Map();
const preferredSample = ['deepseek', 'tencent-tokenhub', 'alibaba-cn', 'deepinfra'];
const state = {
  currency: 'USD',
  scope: ['cn', 'intl', 'official'].includes(params.get('scope')) ? params.get('scope') : 'all',
  provider: params.get('provider') || '',
  model: params.get('model') || '',
  query: params.get('q') || '',
  special: params.get('special') === '1',
  sort: null, descending: false, page: 1, expanded: new Set(), usage: { ...defaults },
};
let snapshot;
let markets = { zones: {}, currencies: {} };
let rates = { USD: 1 };
let offers = [];
let chartModel;
let providerOptions = '';
let loadFailed = false;
const titles = new Map();

function renderLanguage() {
  find('language').value = languagePreference;
  const next = resolveLocale(preferences(), languagePreference);
  if (next === locale) {
    if (snapshot && !loadFailed) renderCurrencyChange();
    return;
  }
  locale = next;
  document.documentElement.lang = locale;
  document.documentElement.dir = rtlLanguages.has(locale) ? 'rtl' : 'ltr';
  collator = new Intl.Collator(locale, { numeric: true, sensitivity: 'base' });
  currencyNames = new Intl.DisplayNames([locale], { type: 'currency' });
  count = new Intl.NumberFormat(locale, { numberingSystem: 'latn', maximumFractionDigits: 6 });
  time = new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
    numberingSystem: 'latn', calendar: 'gregory',
  });
  for (const element of document.querySelectorAll('[data-i18n]')) {
    element.textContent = t(element.dataset.i18n);
  }
  for (const [marker, attribute] of Object.entries({
    'i18n-aria': 'aria-label', 'i18n-placeholder': 'placeholder', 'i18n-content': 'content',
  })) {
    for (const element of document.querySelectorAll(`[data-${marker}]`)) {
      element.setAttribute(attribute, t(element.getAttribute(`data-${marker}`)));
    }
  }
  if (snapshot && !loadFailed) {
    renderCurrencyChange();
  } else if (loadFailed) {
    renderLoadError();
  }
}

function renderCurrencyChange() {
  const zone = new Intl.DateTimeFormat().resolvedOptions().timeZone;
  const automatic = resolveCurrency(zone, preferences(), markets, rates);
  state.currency = Object.hasOwn(rates, currencyPreference) ? currencyPreference : automatic;
  const selector = find('currency');
  selector.replaceChildren(new Option(t('autoCurrency', { currency: automatic }), 'auto'),
    ...Object.keys(rates).sort().map(code => new Option(`${code} · ${currencyNames.of(code)}`, code)));
  selector.value = Object.hasOwn(rates, currencyPreference) ? currencyPreference : 'auto';
  summaryStatus();
  render();
}

function price(value, currency = state.currency) {
  return formatPrice(value, currency, locale);
}

function valueFor(offer, key) {
  return key === 'total' ? estimate(offer, state.usage, state.currency, rates) : amount(offer, key, state.currency, rates);
}

function accessibleQuote(offer) {
  const { input, output } = offer.prices;
  const text = offer.id + ' ' + offer.name;
  return input === 0 || output === 0 || /(?:\b(free|batch|spot|flex|uncensored|ultra[- ]?fast|priority|prime|fast|preview-free|fp8|w4afp8)\b|免费|限免|闲时)/i.test(text);
}

function inScope(provider) {
  if (state.scope === 'all') return true;
  if (state.scope === 'official') return provider.kind === 'official';
  return provider.region === state.scope;
}

function syncUrl() {
  const url = new URL(location.href);
  for (const [key, value] of Object.entries({
    currency: Object.hasOwn(rates, currencyPreference) ? currencyPreference : '',
    scope: state.scope === 'all' ? '' : state.scope,
    provider: state.provider, model: state.model, q: state.query, special: state.special ? '1' : '',
  })) {
    if (value) url.searchParams.set(key, value);
    else url.searchParams.delete(key);
  }
  history.replaceState(null, '', url);
}

function matchingGroups() {
  const terms = state.query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const grouped = new Map();
  for (const offer of offers) {
    if (!inScope(offer.vendor) || (state.provider && state.provider !== offer.provider)) continue;
    if (state.model && offer.model !== state.model) continue;
    if (!state.special && offer.special) continue;
    if (!terms.every(term => offer.search.includes(term))) continue;
    if (!grouped.has(offer.model)) grouped.set(offer.model, []);
    grouped.get(offer.model).push(offer);
  }

  const activeSort = state.sort || 'total';
  const out = [];
  for (const [key, members] of grouped) {
    const officialFirst = [...members].sort((a, b) => collator.compare(sourceText(a.vendor.name), sourceText(b.vendor.name)));
    const sorted = ranked(officialFirst, offer => valueFor(offer, activeSort), state.descending);
    out.push({
      key, title: titles.get(key), members: sorted, first: sorted[0],
      providers: new Set(members.map(offer => offer.provider)).size,
    });
  }
  out.sort((a, b) => (
    (modelPositions.get(a.key) ?? Number.MAX_SAFE_INTEGER) - (modelPositions.get(b.key) ?? Number.MAX_SAFE_INTEGER)
    || b.providers - a.providers
    || collator.compare(b.first.release, a.first.release)
    || collator.compare(a.title, b.title)
  ));
  return state.sort ? ranked(out, group => valueFor(group.first, activeSort), state.descending) : out;
}

function renderControls() {
  for (const button of document.querySelectorAll('[data-scope]')) {
    const active = state.scope === button.dataset.scope;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    let mark = 'chevrons-up-down';
    if (state.sort === button.dataset.sort) {
      button.parentElement.setAttribute('aria-sort', state.descending ? 'descending' : 'ascending');
      mark = state.descending ? 'arrow-down' : 'arrow-up';
    } else {
      button.parentElement.removeAttribute('aria-sort');
    }
    button.querySelector('use').setAttribute('href', 'icons.svg#' + mark);
  }
  for (const button of document.querySelectorAll('[data-pick]')) {
    button.setAttribute('aria-pressed', String(state.model === button.dataset.pick));
  }
  const vendors = Object.entries(snapshot.providers).filter(([, vendor]) => inScope(vendor));
  const options = [`<option value="">${esc(t('allProviders'))}</option>`, ...vendors.sort((a, b) =>
    collator.compare(sourceText(a[1].name), sourceText(b[1].name))).map(([key, vendor]) =>
    `<option value="${esc(key)}">${esc(sourceText(vendor.name))}</option>`)].join('');
  if (options !== providerOptions) {
    find('provider').innerHTML = options;
    providerOptions = options;
  }
  if (!vendors.some(([key]) => key === state.provider)) state.provider = '';
  find('provider').value = state.provider;
  find('special').checked = state.special;
  find('reset').hidden = !(state.provider || state.model || state.query || state.scope !== 'all' || state.special || state.sort);
}

function vendorCell(offer, providerCount = 0, isDescending = false) {
  const vendor = offer.vendor;
  const name = sourceText(vendor.name);
  const roleKey = { official: 'maker', cloud: 'cloud', gateway: 'gateway' }[vendor.kind];
  const description = providerCount > 1
    ? t(isDescending ? 'worstFrom' : 'bestFrom', { count: count.format(providerCount) })
    : [t(vendor.region === 'cn' ? 'china' : 'international'), t(roleKey)].join(' · ');
  return `<td><div class="provider-text"><span class="vendor-name" title="${esc(name)}">${esc(name)}</span><span class="sub">${esc(description)}</span></div></td>`;
}

function priceCells(offer, minimal = {}) {
  return fields.map(key => {
    const value = valueFor(offer, key);
    const classes = ['number', key === 'total' ? 'total-cell' : '', value === null ? 'missing' : ''];
    if (value !== null && minimal[key] === value) classes.push('best-value');
    const display = esc(price(value));
    const title = value === null ? esc(t('missing')) : display;
    return `<td class="${classes.join(' ')}" title="${title}"><bdi>${display}</bdi></td>`;
  }).join('');
}

function sourceCell(offer) {
  const name = sourceText(offer.vendor.name) + ' ' + offer.name;
  return `<td><button type="button" class="source-button" data-offer="${offer.index}" aria-label="${esc(t('quoteAria', { name }))}">${esc(t('details'))}</button></td>`;
}

function renderGroup(group) {
  const { key, first, members, providers, title } = group;
  const open = state.expanded.has(key);
  const minimum = {};
  const activeSort = state.sort || 'total';
  const availableVendors = new Set(members.filter(offer => valueFor(offer, activeSort) !== null).map(offer => offer.provider)).size;
  if (open && providers > 1) {
    for (const field of fields) {
      const entries = members.filter(offer => valueFor(offer, field) !== null);
      if (new Set(entries.map(offer => offer.provider)).size > 1) {
        minimum[field] = Math.min(...entries.map(offer => valueFor(offer, field)));
      }
    }
  }
  const caption = providers > 1
    ? t('providerQuotes', { providers: count.format(providers), quotes: count.format(members.length) }) : first.id;
  const header = `<tr class="group${open ? ' expanded' : ''}"><td>
    <button class="model-button" type="button" data-expand="${esc(key)}" aria-expanded="${open}">
      <span class="toggle">${icon(open ? 'minus' : 'plus')}</span>
      <span class="model-text"><span class="model-name" title="${esc(title)}">${esc(title)}</span><span class="sub" title="${esc(caption)}">${esc(caption)}</span></span>
    </button></td>${vendorCell(first, availableVendors, state.descending)}${priceCells(first, minimum)}${sourceCell(first)}</tr>`;
  if (!open) return header;
  return header + members.map(offer => `<tr class="offer"><td><div class="endpoint"><span class="model-name" title="${esc(offer.name)}">${esc(offer.name)}</span><span class="sub" title="${esc(offer.id)}">${esc(offer.id)}${offer.special ? ' · ' + esc(t('special')) : ''}</span></div></td>${vendorCell(offer)}${priceCells(offer, minimum)}${sourceCell(offer)}</tr>`).join('');
}

function usageText(usage) {
  const parts = [t('usageBase', { input: count.format(usage.input), output: count.format(usage.output) })];
  if (usage.read) parts.push(t('hitShare', { value: count.format(usage.read) }));
  if (usage.write) parts.push(t('writeShare', { value: count.format(usage.write) }));
  return parts.join(' · ');
}

function renderCatalog() {
  const groups = matchingGroups();
  const last = Math.max(1, Math.ceil(groups.length / pageSize));
  state.page = Math.min(last, state.page);
  const start = (state.page - 1) * pageSize;
  find('quote-table').innerHTML = groups.length
    ? groups.slice(start, start + pageSize).map(renderGroup).join('')
    : `<tr><td class="blank" colspan="8">${esc(t('noMatches'))}</td></tr>`;
  const rowCount = groups.reduce((sum, group) => sum + group.members.length, 0);
  const groupName = state.model && titles.get(state.model) ? titles.get(state.model) + ' · ' : '';
  const modelCount = t(groups.length === 1 ? 'modelCount' : 'modelsCount', { count: count.format(groups.length) });
  const quoteCount = t(rowCount === 1 ? 'quoteCount' : 'quotesCount', { count: count.format(rowCount) });
  find('result').textContent = `${groupName}${modelCount} · ${quoteCount}`;
  find('pager').innerHTML = last > 1
    ? `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>${esc(t('previous'))}</button>
       <span>${esc(t('pageStatus', { page: count.format(state.page), last: count.format(last) }))}</span>
       <button type="button" data-page="${state.page + 1}" ${state.page === last ? 'disabled' : ''}>${esc(t('next'))}</button>`
    : '';
  const currency = state.currency;
  const notes = [t('tableDisplay', { currency, usage: usageText(state.usage) })];
  if (state.sort && state.sort !== 'total') notes.push(t('chosenBy', { field: t(state.sort) }));
  notes.push(t('unavailableRate'));
  find('table-notes').textContent = notes.join(' · ');
}

function renderChart() {
  const candidates = offers.filter(offer => offer.model === chartModel && !offer.special && valueFor(offer, 'total') !== null);
  let selected = preferredSample.map(provider => ranked(
    candidates.filter(offer => offer.provider === provider), offer => valueFor(offer, 'total'))[0]).filter(Boolean);
  for (const offer of ranked(candidates, row => valueFor(row, 'total'))) {
    if (selected.length >= 4) break;
    if (!selected.some(row => row.provider === offer.provider)) selected.push(offer);
  }
  selected = ranked(selected, offer => valueFor(offer, 'total'));
  const top = Math.max(0, ...selected.map(offer => valueFor(offer, 'total')));
  find('spread-heading').textContent = titles.get(chartModel) || t('sampleHeading');
  find('spread-open').disabled = !chartModel;
  const ticks = top > 0
    ? `<div class="bar-axis" aria-hidden="true">${[0, top / 2, top].map(value => `<span>${esc(price(value))}</span>`).join('')}</div>`
    : '';
  find('spread-bars').innerHTML = selected.length ? ticks + selected.map((offer, index) => {
    const total = valueFor(offer, 'total');
    const width = top ? (100 * total / top).toFixed(2) : 0;
    const vendor = sourceText(offer.provider === 'alibaba-cn' ? '阿里云百炼' : offer.vendor.name);
    return `<div class="bar-row${index === 0 ? ' best' : ''}"><span class="bar-name">${esc(vendor)}
      ${index === 0 ? `<span class="bar-low">${esc(t('sampleLowest'))}</span>` : ''}</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="--fill:${width}%"></span></span>
      <strong><bdi>${esc(price(total))}</bdi></strong></div>`;
  }).join('') : `<p>${esc(t('noComplete'))}</p>`;
  find('spread-foot').textContent = t('chartUsage', { usage: usageText(state.usage) });
}

function render() {
  if (!snapshot) return;
  renderControls();
  renderChart();
  renderCatalog();
  syncUrl();
}

function updateFilters(patch) {
  Object.assign(state, { page: 1 }, patch);
  render();
}

function pickModel(key, scroll) {
  if (!key) return;
  const open = key !== state.model || scroll;
  find('search').value = '';
  updateFilters({
    model: open ? key : '', scope: 'all', provider: '', query: '',
    expanded: open ? new Set([key]) : new Set(),
  });
  if (scroll) find('prices').scrollIntoView();
}

function sourceLine(label, url, status) {
  return `<div class="source-entry"><a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${esc(label)}</a><span>${esc(status)}</span></div>`;
}

function summaryStatus() {
  const stale = Date.now() - Date.parse(snapshot.updated) > 36 * 60 * 60 * 1000;
  const last = time.format(new Date(snapshot.updated));
  const failed = snapshot.sources.some(source => source.state !== 'ok');
  find('updated').textContent = t('updated', { date: last });
  find('snapshot-alert').hidden = !stale && !failed;
  find('snapshot-message').textContent = [stale && t('stale'), failed && t('someStale')].filter(Boolean).join(' · ');
  find('hero-facts').innerHTML = [
    ['statProviders', Object.keys(snapshot.providers).length],
    ['statModels', titles.size],
    ['statQuotes', offers.length],
  ].map(([label, total]) => `<span><strong>${count.format(total)}</strong> ${esc(t(label))}</span>`).join(' ');
  const fx = snapshot.exchange;
  const reference = state.currency === 'USD' ? 'CNY' : state.currency;
  const rate = rates[reference];
  find('sources-content').innerHTML = snapshot.sources.map(source => sourceLine(
    sourceText(source.name), source.url, t(source.state === 'ok' ? 'statusCurrent' : source.checked ? 'statusStale' : 'statusUnavailable')
  )).join('') + (fx && rate
    ? `<p class="method">${esc(t('referenceFX', { rate: count.format(rate), currency: reference, date: fx.dates?.[reference] || fx.date }))}</p>`
    : '');
}

function openOffer(index) {
  const offer = offers[index];
  if (!offer) return;
  find('offer-title').textContent = sourceText(offer.vendor.name) + ' · ' + t('quoteDetails');
  const rates = (label, prices) => `<div class="offer-rates"><strong>${esc(label)}</strong>
    <p>${fields.slice(0, 4).map(field => `${esc(t(field))} <bdi>${esc(price(prices[field], offer.currency))}</bdi>`).join(' · ')}</p></div>`;
  const links = [[sourceText(offer.source), offer.sourceUrl], [t('vendorDocs'), offer.vendor.url]]
    .filter(([, url], i) => url?.startsWith('https://') && (i === 0 || url !== offer.sourceUrl));
  const terms = [t('rateUnit', { currency: offer.currency })];
  if (offer.context) terms.push(t('contextSize', { size: count.format(offer.context) }));
  find('offer-content').innerHTML = `<p><strong>${esc(offer.name)}</strong></p>
    <p class="offer-id">${esc(offer.id)}</p>
    <p>${esc(terms.join(' · '))}</p>
    <p>${esc(t('retrieved', { date: time.format(new Date(offer.checked)) }))}</p>
    ${offer.note ? `<p>${esc(sourceText(offer.note))}</p>` : ''}
    ${offer.special ? `<p>${esc(t('specialHint'))}</p>` : ''}
    ${rates(t(offer.options?.length ? 'peak' : 'baseRate'), offer.prices)}
    ${offer.tiers.map(tier => rates(t('overContext', { size: count.format(tier.over) }), tier.prices)).join('')}
    ${(offer.options || []).map(option => rates(sourceText(option.label), option.prices)).join('')}
    <div class="source-links">${links.map(([label, url]) => `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)}</a>`).join('')}</div>`;
  find('offer-dialog').showModal();
}

function setUsageFields(usage) {
  const form = find('estimate-form');
  for (const [key, value] of Object.entries(usage)) form.elements[key].value = value;
  form.elements.write.setCustomValidity('');
}

function renderLoadError() {
  find('result').textContent = t('loadFailed');
  find('hero-facts').textContent = t('loadFailed');
  find('quote-table').innerHTML = `<tr><td class="blank" colspan="8">${esc(t('retry'))}</td></tr>`;
}

function setMobileNav(open) {
  find('nav-toggle').setAttribute('aria-expanded', String(open));
  find('primary-nav').classList.toggle('is-open', open);
}

find('nav-toggle').addEventListener('click', event => {
  setMobileNav(event.currentTarget.getAttribute('aria-expanded') !== 'true');
});
find('primary-nav').addEventListener('click', event => {
  if (event.target.closest('a, button')) setMobileNav(false);
});
document.addEventListener('keydown', event => {
  const toggle = find('nav-toggle');
  if (event.key === 'Escape' && toggle.getAttribute('aria-expanded') === 'true') {
    setMobileNav(false);
    toggle.focus();
  }
});

find('language').addEventListener('change', event => {
  languagePreference = event.target.value;
  try {
    if (languagePreference === 'auto') localStorage.removeItem(languageKey);
    else localStorage.setItem(languageKey, languagePreference);
  } catch {
    // The current selection is available even if the browser blocks storage.
  }
  renderLanguage();
});
window.addEventListener('languagechange', renderLanguage);
find('currency').addEventListener('change', event => {
  currencyPreference = event.target.value;
  try {
    if (currencyPreference === 'auto') localStorage.removeItem(currencyKey);
    else localStorage.setItem(currencyKey, currencyPreference);
  } catch {
    // Currency selection still works in the current tab.
  }
  if (snapshot && !loadFailed) renderCurrencyChange();
});

document.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  if ('close' in button.dataset) return button.closest('dialog').close();
  if (!snapshot) return;
  const { scope, sort, pick, expand, offer, page } = button.dataset;
  if (scope) updateFilters({ scope, provider: '', model: '', expanded: new Set() });
  if (sort) updateFilters({ sort, descending: state.sort === sort && !state.descending });
  if (pick) pickModel(pick, false);
  if (expand) {
    if (state.expanded.has(expand)) state.expanded.delete(expand);
    else state.expanded.add(expand);
    renderCatalog();
    [...document.querySelectorAll('[data-expand]')].find(element => element.dataset.expand === expand)?.focus({ preventScroll: true });
  }
  if (offer !== undefined) openOffer(Number(offer));
  if (page) {
    state.page = Number(page);
    renderCatalog();
    find('result').scrollIntoView({ block: 'start' });
    document.querySelector('.table-frame').focus({ preventScroll: true });
  }
});

find('search').addEventListener('input', event => {
  updateFilters({ query: event.target.value, model: '', expanded: new Set() });
});
find('provider').addEventListener('change', event => updateFilters({ provider: event.target.value }));
find('special').addEventListener('change', event => updateFilters({ special: event.target.checked }));
find('reset').addEventListener('click', () => {
  find('search').value = '';
  updateFilters({ query: '', model: '', scope: 'all', provider: '', special: false, sort: null, descending: false, expanded: new Set() });
});
find('spread-open').addEventListener('click', () => pickModel(chartModel, true));
find('sources-open').addEventListener('click', () => {
  const toggle = find('nav-toggle');
  if (toggle.getAttribute('aria-expanded') === 'true') {
    setMobileNav(false);
    toggle.focus();
  }
  find('sources-dialog').showModal();
});
find('estimate-open').addEventListener('click', () => {
  setUsageFields(state.usage);
  find('estimate-dialog').showModal();
});
find('usage-reset').addEventListener('click', () => setUsageFields(defaults));
find('estimate-form').addEventListener('input', event => event.currentTarget.elements.write.setCustomValidity(''));
find('estimate-form').addEventListener('submit', event => {
  event.preventDefault();
  const form = event.currentTarget;
  const usage = Object.fromEntries([...new FormData(form)].map(([key, value]) => [key, Number(value)]));
  if (usage.read + usage.write > 100) {
    form.elements.write.setCustomValidity(t('invalidUsage'));
    form.elements.write.reportValidity();
    return;
  }
  find('estimate-dialog').close();
  updateFilters({ usage });
});

const languageSelect = find('language');
for (const lang of languages.slice(3)) {
  const nativeName = new Intl.DisplayNames([lang], { type: 'language' }).of(lang);
  const choice = new Option(nativeName, lang);
  choice.lang = lang;
  choice.dir = rtlLanguages.has(lang) ? 'rtl' : 'ltr';
  languageSelect.add(choice);
}
renderLanguage();
try {
  const [response, regionData] = await Promise.all([
    fetch('prices.json', { cache: 'no-cache' }),
    fetch('regions.json').then(result => result.ok ? result.json() : markets).catch(() => markets),
  ]);
  if (!response.ok) throw new Error(`Pricing HTTP ${response.status}`);
  snapshot = await response.json();
  markets = regionData;
  rates = currencyRates(snapshot.exchange);
  const officialNames = new Set();
  const providerSearch = new Map(Object.entries(snapshot.providers).map(([key, vendor]) => [
    key, [...new Set(languages.map(language => translateSource(language, vendor.name)))].join(' '),
  ]));
  offers = snapshot.offers.map((offer, index) => {
    const vendor = snapshot.providers[offer.provider];
    if (!titles.has(offer.model) || (vendor.kind === 'official' && !officialNames.has(offer.model))) {
      titles.set(offer.model, offer.name);
      if (vendor.kind === 'official') officialNames.add(offer.model);
    }
    return {
      ...offer, index, vendor, special: accessibleQuote(offer),
      search: [offer.name, offer.id, offer.model, offer.provider, providerSearch.get(offer.provider)].join(' ').toLowerCase(),
    };
  });
  for (const offer of offers) {
    offer.search += ' ' + titles.get(offer.model).toLowerCase();
  }
  const order = snapshot.modelOrder || [];
  order.forEach((model, position) => modelPositions.set(model, position));
  const providersByModel = new Map();
  for (const offer of offers) {
    if (offer.special) continue;
    if (!providersByModel.has(offer.model)) providersByModel.set(offer.model, new Set());
    providersByModel.get(offer.model).add(offer.provider);
  }
  const popular = order.filter(model => providersByModel.has(model));
  chartModel = popular.find(model => providersByModel.get(model).size > 1)
    || popular[0] || providersByModel.keys().next().value;
  find('shortcuts').innerHTML = popular.slice(0, 4).map(model => {
    const name = esc(titles.get(model));
    return `<button type="button" data-pick="${esc(model)}" aria-pressed="false" title="${name}">${name}</button>`;
  }).join('');
  if (state.model && titles.has(state.model)) state.expanded.add(state.model);
  else state.model = '';
  find('search').value = state.query;
  renderCurrencyChange();
} catch (error) {
  console.error(error);
  loadFailed = true;
  renderLoadError();
}
