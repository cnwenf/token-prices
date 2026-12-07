# Model Price Tag

[Open the price comparison](https://cnwenf.github.io/token-prices/)

Compare the cost of calling the same AI model through model developers, cloud platforms, and gateways. The price table shows input, output, cache read, and cache write rates per million tokens. Enter your expected usage to compare estimated costs across providers.

## Language and currency

The interface supports 33 languages and follows the browser's language preferences. Arabic, Hebrew, Persian, and Urdu use a right-to-left layout. Prices default to the currency associated with the device time zone when a reference rate is available. For a neutral or unrecognized time zone, the browser locale supplies the region. USD is the fallback. Use the header controls to change either setting or return to automatic selection.

The site shows UTC timestamps. Exchange rates are refreshed with each data update and use the latest reference rate available for each supported fiat currency. The estimate is for comparison. Providers bill in their own currencies and may apply separate fees, discounts, or regional rates.

## Data and updates

- [Models.dev](https://models.dev/) provides the main catalog of token prices. [OpenRouter](https://openrouter.ai/docs/api/api-reference/models/list-all-models-and-their-properties) supplies its current API prices, and the [official DeepSeek price list](https://api-docs.deepseek.com/zh-cn/quick_start/pricing) supplies CNY peak and off-peak rates.
- [OpenRouter's public weekly leaderboard](https://openrouter.ai/rankings) supplies the default order for model groups that have pricing. The dated attribution and license are stored alongside each snapshot.
- [Frankfurter](https://frankfurter.dev/) provides reference exchange rates. [IANA time zone data](https://www.iana.org/time-zones) maps time zones to regions, and [Unicode CLDR](https://cldr.unicode.org/) maps regions to currencies.
- [GitHub Actions](https://github.com/cnwenf/token-prices/actions/workflows/prices.yml) refreshes the catalog and exchange rates every day at **20:17 UTC**, saves the snapshot in Git, publishes to GitHub Pages, and verifies that the live file matches the build. The same workflow can be triggered manually.
- If an optional feed is unavailable, the latest successful values carry forward. The homepage shows an alert for a stale source or a pricing snapshot older than 36 hours.

Model IDs identify the quoted providers and versions. Standard rates use the base text-token pricing published by each source. Check each price's details for long-context tiers, regional endpoints, peak hours, and other provider terms.

## Run locally

```sh
python3 -m http.server 8377 --directory public
```

Open [localhost:8377](http://localhost:8377). The site runs on static files and does not require an account or API key.

```sh
python3 scripts/update.py
node --test tests/*.test.mjs
python3 -m unittest discover -s tests
```

Supported provider catalogs are configured in `scripts/providers.json`. The interface uses the Graphite design tokens from [Unslop by Damir Sokolovsky](https://github.com/heydamir/unslop), self-hosted Geist and Noto fonts, and [Lucide icons](https://lucide.dev/).
