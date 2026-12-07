import localized from './locale-copy.mjs';

const coreLanguages = ['zh-Hans', 'zh-Hant', 'en'];
export const languages = [...coreLanguages, ...Object.keys(localized)];
export const rtlLanguages = new Set(['ar', 'fa', 'he', 'ur']);

export function resolveLocale(preferences, manual) {
  if (languages.includes(manual)) return manual;
  for (const candidate of preferences) {
    try {
      const { language, script, region } = new Intl.Locale(candidate);
      if (language === 'zh' || language === 'yue') {
        if (script === 'Hans') return 'zh-Hans';
        if (script === 'Hant' || language === 'yue' || ['TW', 'HK', 'MO'].includes(region)) return 'zh-Hant';
        return 'zh-Hans';
      }
      const normalized = ['no', 'nn'].includes(language) ? 'nb' : language;
      if (languages.includes(normalized)) return normalized;
    } catch (error) {
      if (!(error instanceof RangeError || error instanceof TypeError)) throw error;
    }
  }
  return 'en';
}

const copy = {
  title: ['模型价签 · 大模型 API 报价对比', '模型價籤 · 大模型 API 報價比較', 'Model Price Tag · Compare AI API pricing'],
  description: ['比较大模型 API 的输入、输出、缓存命中与写入报价，覆盖国内外云厂商、原厂和聚合平台。', '比較大模型 API 的輸入、輸出、快取命中與寫入費率，涵蓋中國及海外雲端服務、原廠和聚合平台。', 'Compare AI API rates for input, output, cache reads, and cache writes across model makers, clouds, and gateways.'],
  brand: ['模型价签', '模型價籤', 'Model Price Tag'],
  navigation: ['主导航', '主導覽', 'Main navigation'],
  quotes: ['报价表', '報價表', 'Pricing'],
  sources: ['数据来源', '資料來源', 'Sources'],
  currency: ['显示币种', '顯示幣別', 'Display currency'],
  language: ['显示语言', '顯示語言', 'Display language'],
  auto: ['自动', '自動', 'Auto'],
  autoCurrency: ['{currency} · 自动', '{currency} · 自動', '{currency} · Auto'],
  headline: ['大模型 API 报价对比', '大模型 API 報價比較', 'Compare AI API prices'],
  heroCopy: ['比较同一模型在各平台的输入、输出和缓存费用，按实际用量估算。', '比較同一模型在各平台的輸入、輸出和快取費率，按實際用量試算。', 'Compare input, output, and cache rates for the same model. Estimate your cost using your own token volumes.'],
  coverage: ['报价覆盖范围', '報價涵蓋範圍', 'Pricing coverage'],
  loading: ['正在加载报价…', '正在載入報價…', 'Loading prices…'],
  spread: ['同模型价差', '同模型價差', 'Same model, different prices'],
  sampleLowest: ['样本最低', '範例最低', 'Sample low'],
  sampleHeading: ['报价样本', '報價範例', 'Sample prices'],
  viewAll: ['查看全部报价', '查看全部報價', 'See all quotes'],
  chart: ['厂商报价比较', '供應商報價比較', 'Provider price comparison'],
  sampleEstimate: ['按示例用量估算', '按範例用量估算', 'Based on sample usage'],
  catalog: ['模型报价', '模型報價', 'Model pricing'],
  unit: ['每百万 Token · 公开按量价格', '每百萬 Token · 公開用量計費', 'Public usage-based rates per million tokens'],
  calculator: ['用量计算', '用量試算', 'Cost calculator'],
  providerScope: ['厂商范围', '供應商範圍', 'Provider scope'],
  allPlatforms: ['全部平台', '所有平台', 'All platforms'],
  china: ['中国区', '中國區', 'China'],
  international: ['海外及国际站', '海外及國際站', 'International'],
  officialPlatforms: ['模型原厂', '模型原廠', 'Model makers'],
  filterProviders: ['筛选厂商', '篩選供應商', 'Filter providers'],
  allProviders: ['全部厂商', '所有供應商', 'All providers'],
  searchLabel: ['搜索模型或厂商', '搜尋模型或供應商', 'Search models or providers'],
  searchPlaceholder: ['搜索模型、厂商或 API ID', '搜尋模型、供應商或 API ID', 'Search models, providers, or API IDs'],
  popular: ['常用模型', '常用模型', 'Popular models'],
  includeSpecial: ['含免费及特殊端点', '含免費及特殊端點', 'Include free and special endpoints'],
  resetFilters: ['清除筛选', '清除篩選', 'Clear filters'],
  scrollableTable: ['可横向滚动的模型报价表', '可橫向捲動的模型報價表', 'Model prices, scroll horizontally'],
  model: ['模型', '模型', 'Model'],
  provider: ['厂商', '供應商', 'Provider'],
  input: ['输入', '輸入', 'Input'],
  output: ['输出', '輸出', 'Output'],
  read: ['缓存命中', '快取命中', 'Cache read'],
  write: ['缓存写入', '快取寫入', 'Cache write'],
  total: ['估算合计', '試算總額', 'Est. total'],
  source: ['来源', '來源', 'Source'],
  tableHint: ['— 表示来源未提供该项价格。点击模型展开各厂商报价。', '— 表示來源未提供該項價格。點選模型展開各供應商報價。', 'A dash indicates an unpublished rate. Select a model to see provider quotes.'],
  pagination: ['报价分页', '報價分頁', 'Price pagination'],
  updatedDaily: ['报价每日更新', '報價每日更新', 'Prices updated daily'],
  updateHistory: ['查看更新记录', '查看更新記錄', 'Update history'],
  projectSource: ['项目源码', '專案原始碼', 'Source code'],
  estimateTitle: ['按用量估算', '按用量試算', 'Estimate your cost'],
  close: ['关闭', '關閉', 'Close'],
  estimateHint: ['缓存命中与写入都从输入 Token 中分配。报价缺少所需费率时，合计显示为「—」。', '快取命中與寫入都從輸入 Token 中分配。報價缺少所需費率時，總額顯示為「—」。', 'Cache reads and writes are included in your input token count. A dash appears when the estimate requires an unpublished rate.'],
  usageInput: ['总输入（百万 Token）', '總輸入（百萬 Token）', 'Total input (million tokens)'],
  usageOutput: ['输出（百万 Token）', '輸出（百萬 Token）', 'Output (million tokens)'],
  usageRead: ['缓存命中（输入占比 %）', '快取命中（占輸入 %）', 'Cache reads (% of input)'],
  usageWrite: ['缓存写入（输入占比 %）', '快取寫入（占輸入 %）', 'Cache writes (% of input)'],
  usageReset: ['恢复默认', '還原預設', 'Reset defaults'],
  usageApply: ['应用用量', '套用用量', 'Apply usage'],
  sourcesTitle: ['数据来源与口径', '資料來源與計費基準', 'Sources and pricing methodology'],
  sourceMethod: [
    '标准报价为来源的基础文本 Token 费率。模型按原始 ID 或来源声明的标准模型 ID 归组。云平台的地域、限速、量化和峰谷时段可能不同。',
    '標準報價為來源的基本文字 Token 費率。模型依原始 ID 或來源所列的標準模型 ID 分組。雲端平台的區域、速率限制、量化和尖離峰時段可能不同。',
    'Listed rates are the source’s base text token prices. Models are grouped by original or source-declared canonical ID. Regions, rate limits, quantization, and peak-hour schedules vary by provider.',
  ],
  estimateMethod: [
    '估算使用表内基础费率。长上下文按单次请求的长度分档，展开报价说明可以查看。估算不含缓存存储、工具调用、流量、税费或订阅套餐。',
    '試算使用表中的基本費率。長上下文依單次請求長度分級，請在報價詳情查看。試算不含快取儲存、工具呼叫、流量、稅費或訂閱方案。',
    'Estimates use base rates. See quote details for long-context tiers, which depend on the length of each request. Cache storage, tool calls, network traffic, taxes, and subscriptions are outside the estimate.',
  ],
  officialMethod: [
    '「模型原厂」指模型开发者自己的 API 平台，可能同时托管其他模型。厂商和费率的最终口径以对应来源为准。',
    '「模型原廠」指模型開發者自己的 API 平台，也可能代管其他模型。供應商及費率以各自來源為準。',
    'Model makers are companies that provide an API for models they develop. They may also host other models. Consult each source for current pricing terms.',
  ],
  quoteSource: ['报价来源', '報價來源', 'Quote source'],
  quoteAria: ['{name} 报价来源', '{name} 報價來源', 'Source for {name}'],
  details: ['详情', '詳情', 'Details'],
  bestFrom: ['{count} 家中最低', '{count} 家中最低', 'Lowest of {count}'],
  worstFrom: ['{count} 家中最高', '{count} 家中最高', 'Highest of {count}'],
  providerQuotes: ['{providers} 家平台 · {quotes} 条报价', '{providers} 家平台 · {quotes} 筆報價', '{providers} providers · {quotes} quotes'],
  special: ['特殊端点', '特殊端點', 'Special endpoint'],
  maker: ['原厂', '原廠', 'Model maker'],
  cloud: ['云平台', '雲端平台', 'Cloud'],
  gateway: ['聚合平台', '聚合平台', 'Gateway'],
  missing: ['来源未提供，或合计缺少所需费率', '來源未提供，或總額缺少所需費率', 'Rate unpublished or required for this estimate'],
  usageBase: ['{input}M 输入 + {output}M 输出', '{input}M 輸入 + {output}M 輸出', '{input}M input + {output}M output'],
  hitShare: ['命中 {value}%', '命中 {value}%', '{value}% cache read'],
  writeShare: ['写入 {value}%', '寫入 {value}%', '{value}% cache write'],
  noMatches: ['没有符合条件的报价', '沒有符合條件的報價', 'No matching quotes'],
  modelCount: ['{count} 个模型', '{count} 個模型', '{count} model'],
  modelsCount: ['{count} 个模型', '{count} 個模型', '{count} models'],
  quoteCount: ['{count} 条报价', '{count} 筆報價', '{count} quote'],
  quotesCount: ['{count} 条报价', '{count} 筆報價', '{count} quotes'],
  previous: ['上一页', '上一頁', 'Previous'],
  next: ['下一页', '下一頁', 'Next'],
  pageStatus: ['第 {page} / {last} 页', '第 {page} / {last} 頁', 'Page {page} of {last}'],
  chosenBy: ['按{field}选取每组代表报价', '按{field}選取各組代表報價', 'Lead quote per model ranked by {field}'],
  tableDisplay: ['{currency} · 估算用量 {usage}', '{currency} · 試算用量 {usage}', '{currency} · Estimated for {usage}'],
  unavailableRate: ['— 表示费率缺失或无法换算', '— 表示費率缺少或無法換算', 'A dash indicates an unavailable rate or conversion'],
  noComplete: ['当前用量没有完整报价', '目前用量沒有完整報價', 'No complete quotes for this usage'],
  chartUsage: ['按 {usage} 估算 · 已展示平台样本', '按 {usage} 試算 · 部分平台範例', 'Selected platforms · Estimated for {usage}'],
  stale: ['快照已超过 36 小时', '快照已超過 36 小時', 'Snapshot is more than 36 hours old'],
  updated: ['最近更新 {date}（UTC）', '最近更新 {date}（UTC）', 'Updated {date} (UTC)'],
  someStale: ['部分来源未更新', '部分來源未更新', 'Some sources did not update'],
  statProviders: ['个厂商目录', '個供應商目錄', 'provider catalogs'],
  statModels: ['个模型', '個模型', 'models'],
  statQuotes: ['条报价', '筆報價', 'quotes'],
  statusCurrent: ['已更新', '已更新', 'Updated'],
  statusStale: ['沿用旧值', '沿用舊值', 'Previous values'],
  statusUnavailable: ['暂不可用', '暫無資料', 'Unavailable'],
  referenceFX: [
    '参考汇率 1 USD = {rate} {currency}（{date}）。实际费用以厂商的结算币种和报价为准。',
    '參考匯率 1 USD = {rate} {currency}（{date}）。實際費用以供應商的結算幣別和報價為準。',
    'Reference exchange rate 1 USD = {rate} {currency} ({date}). Check the provider for its billing currency and rates.',
  ],
  quoteDetails: ['报价详情', '報價詳情', 'Quote details'],
  vendorDocs: ['厂商定价或文档', '供應商定價或文件', 'Provider pricing or docs'],
  rateUnit: ['单价口径 {currency} / 百万 Token', '單價基準 {currency} / 百萬 Token', '{currency} per million tokens'],
  contextSize: ['标称上下文 {size}', '標示的上下文長度 {size}', 'Advertised context {size}'],
  retrieved: ['最后获取 {date}（UTC）', '最後擷取 {date}（UTC）', 'Retrieved {date} (UTC)'],
  specialHint: ['属于免费或特殊端点，请查阅速率、优惠或部署条件。', '屬於免費或特殊端點，請查閱速率限制、優惠或部署條件。', 'Free or special endpoint. Check rate limits, promotions, and deployment terms.'],
  peak: ['高峰时段', '尖峰時段', 'Peak hours'],
  baseRate: ['基础费率', '基本費率', 'Base rates'],
  overContext: ['单次上下文超过 {size} Token', '單次上下文超過 {size} Token', 'Request context over {size} tokens'],
  invalidUsage: ['缓存命中与写入比例之和不能超过 100%。', '快取命中與寫入比例合計不得超過 100%。', 'Cache reads and writes together cannot exceed 100%.'],
  loadFailed: ['暂时无法读取报价', '目前無法讀取報價', 'Pricing is temporarily unavailable'],
  retry: ['请刷新页面重试', '請重新整理頁面再試一次', 'Refresh the page to try again'],
};

const sourceCopy = {
  'DeepSeek 官方': ['DeepSeek 官方', 'DeepSeek Official'],
  'Kimi 国内': ['Kimi 中國站', 'Kimi China'],
  'Kimi 国际': ['Kimi 國際站', 'Kimi Global'],
  '智谱 BigModel': ['智譜 BigModel', 'Zhipu BigModel'],
  'Z.AI 国际': ['Z.AI 國際站', 'Z.AI Global'],
  'MiniMax 国内': ['MiniMax 中國站', 'MiniMax China'],
  'MiniMax 国际': ['MiniMax 國際站', 'MiniMax Global'],
  '阶跃星辰': ['階躍星辰', 'StepFun China'],
  'StepFun 国际': ['StepFun 國際站', 'StepFun Global'],
  '小米 MiMo': ['小米 MiMo', 'Xiaomi MiMo'],
  '美团 LongCat': ['美團 LongCat', 'Meituan LongCat'],
  '蚂蚁百灵': ['螞蟻百靈', 'Ant Ling'],
  '阿里云百炼': ['阿里雲百煉', 'Alibaba Cloud'],
  '阿里云百炼中国站': ['阿里雲百煉中國站', 'Alibaba Cloud Model Studio China'],
  '阿里云百炼国际站': ['阿里雲百煉國際站', 'Alibaba Cloud Model Studio Global'],
  '火山引擎方舟': ['火山引擎方舟', 'Volcengine Ark'],
  '腾讯云 TokenHub': ['騰訊雲 TokenHub', 'Tencent Cloud TokenHub'],
  '华为云 MaaS': ['華為雲 MaaS', 'Huawei Cloud MaaS'],
  '硅基流动中国站': ['矽基流動中國站', 'SiliconFlow China'],
  'SiliconFlow 国际': ['SiliconFlow 國際站', 'SiliconFlow Global'],
  '商汤商量': ['商湯商量', 'SenseTime SenseNova'],
  '七牛云': ['七牛雲', 'Qiniu Cloud'],
  '魔搭 ModelScope': ['魔搭 ModelScope', 'ModelScope'],
  '接口 AI': ['介面 AI', 'Jiekou AI'],
  'Frankfurter 汇率': ['Frankfurter 匯率', 'Frankfurter FX rates'],
  '空闲时段': ['離峰時段', 'Off-peak hours'],
  '表内为高峰时段价格，展开可见空闲时段价格': ['表內為尖峰時段價格，展開可見離峰時段價格。', 'The table uses peak-hour prices. See below for off-peak rates.'],
  'OpenRouter 路由标价，实际单价随端点变化': ['OpenRouter 路由標價，實際費率隨端點變動。', 'OpenRouter lists routing prices. Actual rates vary by endpoint.'],
  '端点和地区以模型 ID 与 AWS 区域价格为准': ['端點與地區以模型 ID 及 AWS 區域價格為準。', 'See the model ID and AWS regional pricing for endpoint-specific rates.'],
  'Models.dev 提供的美元口径，结算币种以原厂为准': ['Models.dev 提供美元報價，結算幣別以原廠為準。', 'Models.dev reports USD prices. Check the provider for its billing currency.'],
};

export function translate(locale, key, values = {}) {
  const template = Object.hasOwn(copy, key)
    ? localized[locale]?.[key] ?? copy[key][coreLanguages.indexOf(locale)] ?? copy[key][2]
    : undefined;
  return template?.replace(/\{(\w+)\}/g, (placeholder, name) => Object.hasOwn(values, name) ? values[name] : placeholder);
}

export function translateSource(locale, original) {
  if (!Object.hasOwn(sourceCopy, original)) return original;
  if (locale === 'zh-Hans') return original;
  if (locale === 'zh-Hant') return sourceCopy[original][0];
  return localized[locale]?.['source:' + original] ?? sourceCopy[original][1];
}
