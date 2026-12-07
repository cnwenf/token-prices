import { amount, estimate, formatPrice, ranked } from './pricing.mjs';

const find = id => document.getElementById(id);
const esc = value => String(value ?? '').replace(/[&<>"']/g, char => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;',
}[char]));
const collator = new Intl.Collator('zh-Hans', { numeric: true, sensitivity: 'base' });
const count = new Intl.NumberFormat('zh-Hans');
const time = new Intl.DateTimeFormat('zh-CN', {
  timeZone: 'Asia/Shanghai', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const defaults = { input: 1, output: .25, read: 0, write: 0 };
const fields = ['input', 'output', 'read', 'write', 'total'];
const labels = { input: '输入', output: '输出', read: '缓存命中', write: '缓存写入', total: '估算合计' };
const pageSize = 16;
const featured = [
  ['deepseek/deepseek-v4.1-flash-1017', 'DeepSeek V4.1 Flash 1017', 'DeepSeek'],
  ['moonshotai/kimi-k3.1-pro', 'Kimi K3.1 Pro', 'Kimi'],
  ['anthropic/claude-sonnet-4-6', 'Claude Sonnet 4.6', 'Claude'],
  ['openai/gpt-5.5', 'GPT-5.5', 'GPT'],
  ['zhipuai/glm-5.3', 'GLM-5.3', 'GLM'],
  ['google/gemini-3.1-pro-preview', 'Gemini 3.1 Pro Preview', 'Gemini'],
  ['alibaba/qwen4-max', 'Qwen4 Max', 'Qwen'],
];
const featuredIndex = new Map(featured.map(([key], index) => [key, index]));
const preferredSample = ['deepseek', 'tencent-tokenhub', 'alibaba-cn', 'deepinfra'];
const params = new URLSearchParams(location.search);
const state = {
  currency: params.get('currency') === 'USD' ? 'USD' : 'CNY',
  scope: ['cn', 'intl', 'official'].includes(params.get('scope')) ? params.get('scope') : 'all',
  provider: params.get('provider') || '',
  model: params.get('model') || '',
  query: params.get('q') || '',
  special: params.get('special') === '1',
  sort: null, descending: false, page: 1, expanded: new Set(), usage: { ...defaults },
};
let snapshot;
let offers = [];
let chartModel;
let providerOptions = '';
const titles = new Map();

function price(value, currency = state.currency) {
  return formatPrice(value, currency);
}

function valueFor(offer, key) {
  const rate = snapshot.exchange?.rate;
  return key === 'total' ? estimate(offer, state.usage, state.currency, rate) : amount(offer, key, state.currency, rate);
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
    currency: state.currency === 'USD' ? 'USD' : '',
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
    const officialFirst = [...members].sort((a, b) => collator.compare(a.vendor.name, b.vendor.name));
    const sorted = ranked(officialFirst, offer => valueFor(offer, activeSort), state.descending);
    out.push({
      key, title: titles.get(key), members: sorted, first: sorted[0],
      providers: new Set(members.map(offer => offer.provider)).size,
    });
  }
  out.sort((a, b) => (
    (featuredIndex.get(a.key) ?? 999) - (featuredIndex.get(b.key) ?? 999)
    || b.providers - a.providers
    || collator.compare(b.first.release, a.first.release)
    || collator.compare(a.title, b.title)
  ));
  return state.sort ? ranked(out, group => valueFor(group.first, activeSort), state.descending) : out;
}

function renderControls() {
  for (const button of document.querySelectorAll('[data-currency]')) {
    button.setAttribute('aria-pressed', String(state.currency === button.dataset.currency));
  }
  for (const button of document.querySelectorAll('[data-scope]')) {
    const active = state.scope === button.dataset.scope;
    button.setAttribute('aria-pressed', String(active));
    button.classList.toggle('active', active);
  }
  for (const button of document.querySelectorAll('[data-sort]')) {
    if (state.sort === button.dataset.sort) {
      button.parentElement.setAttribute('aria-sort', state.descending ? 'descending' : 'ascending');
    } else {
      button.parentElement.removeAttribute('aria-sort');
    }
  }
  for (const button of document.querySelectorAll('[data-pick]')) {
    button.setAttribute('aria-pressed', String(state.model === button.dataset.pick));
  }
  const vendors = Object.entries(snapshot.providers).filter(([, vendor]) => inScope(vendor));
  const options = ['<option value="">全部厂商</option>', ...vendors.sort((a, b) =>
    collator.compare(a[1].name, b[1].name)).map(([key, vendor]) =>
    `<option value="${esc(key)}">${esc(vendor.name)}</option>`)].join('');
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
  const role = { official: '原厂', cloud: '云平台', gateway: '聚合平台' }[vendor.kind];
  const description = providerCount > 1
    ? `${providerCount} 家中${isDescending ? '最高' : '最低'}`
    : [vendor.region === 'cn' ? '中国区' : '海外及国际站', role].join(' · ');
  return `<td><div class="provider-text"><span class="vendor-name" title="${esc(vendor.name)}">${esc(vendor.name)}</span><span class="sub">${esc(description)}</span></div></td>`;
}

function priceCells(offer, minimal = {}) {
  return fields.map(key => {
    const value = valueFor(offer, key);
    const classes = ['number', key === 'total' ? 'total-cell' : '', value === null ? 'missing' : ''];
    if (value !== null && minimal[key] === value) classes.push('best-value');
    return `<td class="${classes.join(' ')}"${value === null ? ' title="来源未提供，或合计缺少所需费率"' : ''}>${price(value)}</td>`;
  }).join('');
}

function sourceCell(offer) {
  return `<td><button type="button" class="source-button" data-offer="${offer.index}" aria-label="${esc(offer.vendor.name + ' ' + offer.name + ' 报价来源')}">详情</button></td>`;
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
  const caption = providers > 1 ? `${providers} 家平台 · ${members.length} 条报价` : first.id;
  const header = `<tr class="group${open ? ' expanded' : ''}"><td>
    <button class="model-button" type="button" data-expand="${esc(key)}" aria-expanded="${open}">
      <span class="toggle" aria-hidden="true">${open ? '−' : '+'}</span>
      <span class="model-text"><span class="model-name" title="${esc(title)}">${esc(title)}</span><span class="sub" title="${esc(caption)}">${esc(caption)}</span></span>
    </button></td>${vendorCell(first, availableVendors, state.descending)}${priceCells(first, minimum)}${sourceCell(first)}</tr>`;
  if (!open) return header;
  return header + members.map(offer => `<tr class="offer"><td><div class="endpoint"><span class="model-name" title="${esc(offer.name)}">${esc(offer.name)}</span><span class="sub" title="${esc(offer.id)}">${esc(offer.id)}${offer.special ? ' · 特殊端点' : ''}</span></div></td>${vendorCell(offer)}${priceCells(offer, minimum)}${sourceCell(offer)}</tr>`).join('');
}

function usageText(usage) {
  const base = `${count.format(usage.input)}M 输入 + ${count.format(usage.output)}M 输出`;
  const cache = `${usage.read ? ` · 命中 ${usage.read}%` : ''}${usage.write ? ` · 写入 ${usage.write}%` : ''}`;
  return base + cache;
}

function renderCatalog() {
  const groups = matchingGroups();
  const last = Math.max(1, Math.ceil(groups.length / pageSize));
  state.page = Math.min(last, state.page);
  const start = (state.page - 1) * pageSize;
  find('quote-table').innerHTML = groups.length
    ? groups.slice(start, start + pageSize).map(renderGroup).join('')
    : '<tr><td class="blank" colspan="8">没有符合条件的报价</td></tr>';
  const rowCount = groups.reduce((sum, group) => sum + group.members.length, 0);
  const groupName = state.model && titles.get(state.model) ? titles.get(state.model) + ' · ' : '';
  find('result').textContent = `${groupName}${count.format(groups.length)} 个模型 · ${count.format(rowCount)} 条报价`;
  find('pager').innerHTML = last > 1
    ? `<button type="button" data-page="${state.page - 1}" ${state.page === 1 ? 'disabled' : ''}>上一页</button>
       <span>第 ${state.page} / ${last} 页</span>
       <button type="button" data-page="${state.page + 1}" ${state.page === last ? 'disabled' : ''}>下一页</button>`
    : '';
  const currency = state.currency === 'CNY' ? '人民币' : '美元';
  const basis = state.sort && state.sort !== 'total' ? ` · 按${labels[state.sort]}选取每组代表报价` : '';
  find('table-notes').textContent = `${currency} · 估算用量 ${usageText(state.usage)}${basis} · — 表示费率缺失或无法换算`;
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
  find('spread-heading').textContent = titles.get(chartModel) || '报价样本';
  find('spread-open').disabled = !chartModel;
  find('spread-bars').innerHTML = selected.length ? selected.map((offer, index) => {
    const total = valueFor(offer, 'total');
    const width = top ? (100 * total / top).toFixed(2) : 0;
    const vendor = {'阿里云百炼中国站': '阿里云百炼', '腾讯云 TokenHub': '腾讯云 TokenHub'}[offer.vendor.name] || offer.vendor.name;
    return `<div class="bar-row${index === 0 ? ' best' : ''}"><span>${esc(vendor)}</span>
      <span class="bar-track" aria-hidden="true"><span class="bar-fill" style="--fill:${width}%"></span></span>
      <strong>${price(total)}</strong></div>`;
  }).join('') : '<p>当前用量没有完整报价</p>';
  find('spread-foot').textContent = `按 ${usageText(state.usage)} 估算 · 已展示平台样本`;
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
  find('updated').textContent = `${stale ? '快照已超过 36 小时 · ' : ''}最近更新 ${last}（北京时间）${failed ? ' · 部分来源沿用旧值' : ''}`;
  find('hero-facts').innerHTML = `<span><strong>${count.format(Object.keys(snapshot.providers).length)}</strong> 个厂商目录</span>
    <span><strong>${count.format(titles.size)}</strong> 个模型</span>
    <span><strong>${count.format(offers.length)}</strong> 条报价</span>`;
  const fx = snapshot.exchange;
  find('sources-content').innerHTML = snapshot.sources.map(source => sourceLine(
    source.name, source.url, source.state === 'ok' ? '已更新' : source.checked ? '沿用旧值' : '暂不可用'
  )).join('') + (fx ? `<p class="method">参考汇率：1 USD = ${fx.rate} CNY（${esc(fx.date)}）。人民币换算随汇率变化，国内来源的美元折算价以原始厂商口径为准。</p>` : '');
}

function openOffer(index) {
  const offer = offers[index];
  if (!offer) return;
  find('offer-title').textContent = offer.vendor.name + ' · 报价详情';
  const rates = (label, prices) => `<div class="offer-rates"><strong>${esc(label)}</strong>
    <p>${fields.slice(0, 4).map(field => `${labels[field]} ${price(prices[field], offer.currency)}`).join(' · ')}</p></div>`;
  const links = [[offer.source, offer.sourceUrl], ['厂商定价或文档', offer.vendor.url]]
    .filter(([, url], i) => url?.startsWith('https://') && (i === 0 || url !== offer.sourceUrl));
  find('offer-content').innerHTML = `<p><strong>${esc(offer.name)}</strong></p>
    <p class="offer-id">${esc(offer.id)}</p>
    <p>单价口径 ${offer.currency} / 百万 Token${offer.context ? ' · 标称上下文 ' + count.format(offer.context) : ''}</p>
    <p>最后获取 ${time.format(new Date(offer.checked))}（北京时间）</p>
    ${offer.note ? `<p>${esc(offer.note)}</p>` : ''}
    ${offer.special ? '<p>属于免费或特殊端点，请查阅速率、优惠或部署条件。</p>' : ''}
    ${rates(offer.options?.length ? '高峰时段' : '基础费率', offer.prices)}
    ${offer.tiers.map(tier => rates(`单次上下文超过 ${count.format(tier.over)} Token`, tier.prices)).join('')}
    ${(offer.options || []).map(option => rates(option.label, option.prices)).join('')}
    <div class="source-links">${links.map(([label, url]) => `<a target="_blank" rel="noopener noreferrer" href="${esc(url)}">${esc(label)}</a>`).join('')}</div>`;
  find('offer-dialog').showModal();
}

function setUsageFields(usage) {
  const form = find('estimate-form');
  for (const [key, value] of Object.entries(usage)) form.elements[key].value = value;
  form.elements.write.setCustomValidity('');
}

document.addEventListener('click', ({ target }) => {
  const button = target.closest('button');
  if (!button) return;
  if ('close' in button.dataset) return button.closest('dialog').close();
  if (!snapshot) return;
  const { currency, scope, sort, pick, expand, offer, page } = button.dataset;
  if (currency) updateFilters({ currency });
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
find('sources-open').addEventListener('click', () => find('sources-dialog').showModal());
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
    form.elements.write.setCustomValidity('缓存命中与写入比例之和不能超过 100%。');
    form.elements.write.reportValidity();
    return;
  }
  find('estimate-dialog').close();
  updateFilters({ usage });
});

try {
  const response = await fetch('prices.json', { cache: 'no-cache' });
  if (!response.ok) throw new Error(`Pricing HTTP ${response.status}`);
  snapshot = await response.json();
  const officialNames = new Set();
  offers = snapshot.offers.map((offer, index) => {
    const vendor = snapshot.providers[offer.provider];
    if (!titles.has(offer.model) || (vendor.kind === 'official' && !officialNames.has(offer.model))) {
      titles.set(offer.model, offer.name);
      if (vendor.kind === 'official') officialNames.add(offer.model);
    }
    return {
      ...offer, index, vendor, special: accessibleQuote(offer),
      search: [offer.name, offer.id, offer.model, offer.provider, vendor.name].join(' ').toLowerCase(),
    };
  });
  for (const offer of offers) {
    offer.search += ' ' + titles.get(offer.model).toLowerCase();
  }
  for (const [key, title] of featured) if (titles.has(key)) titles.set(key, title);
  chartModel = featured.find(([key]) => offers.some(offer => offer.model === key && !offer.special))?.[0];
  find('shortcuts').innerHTML = featured.filter(([key]) => titles.has(key)).map(([key, , label]) =>
    `<button type="button" data-pick="${esc(key)}" aria-pressed="false">${esc(label)}</button>`).join('');
  if (state.model && titles.has(state.model)) state.expanded.add(state.model);
  else state.model = '';
  find('search').value = state.query;
  summaryStatus();
  render();
} catch (error) {
  console.error(error);
  find('result').textContent = '暂时无法读取报价';
  find('quote-table').innerHTML = '<tr><td class="blank" colspan="8">请刷新页面重试</td></tr>';
}
