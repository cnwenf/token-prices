"""Build the public token price snapshot from the upstream catalogs."""
import argparse
import concurrent.futures
import datetime as dt
import json
import math
import re
import sys
import time
from html.parser import HTMLParser
from pathlib import Path
from urllib.request import Request, urlopen

CATALOG_URL = "https://models.dev/api.json"
DEEPSEEK_URL = "https://api-docs.deepseek.com/zh-cn/quick_start/pricing"
FX_URL = "https://api.frankfurter.dev/v2/rate/USD/CNY"
ROOT = Path(__file__).resolve().parents[1]
PRICING_FIELDS = {
    "input": "input", "output": "output", "read": "cache_read", "write": "cache_write",
}


def fetch(url):
    for attempt in range(3):
        try:
            request = Request(url, headers={"User-Agent": "TokenBijia/1.0 public price catalog"})
            with urlopen(request, timeout=25) as response:
                return response.read(16_000_000).decode("utf-8")
        except (OSError, ValueError) as error:
            if attempt == 2:
                raise RuntimeError(f"{url}: {error}") from error
            time.sleep(attempt + 1)


def number(value):
    if isinstance(value, (int, float)) and not isinstance(value, bool) and math.isfinite(value) and value >= 0:
        return value
    return None


def regular_prices(cost):
    values = {key: number(cost.get(field)) for key, field in PRICING_FIELDS.items()}
    return values if values["input"] is not None and values["output"] is not None else None


def safe_url(value):
    return value if isinstance(value, str) and value.startswith("https://") else None


def canonical(provider, model, aliases):
    key = model.get("canonical_model_id")
    if isinstance(key, str) and "/" in key:
        org, name = key.casefold().strip().split("/", 1)
        return f"{aliases.get(org, org)}/{name}"
    return f"{aliases.get(provider, provider)}/{model['id'].casefold()}"


class Tables(HTMLParser):
    def __init__(self):
        super().__init__()
        self.tables = []
        self.table = None
        self.row = None
        self.cell = None

    def handle_starttag(self, tag, attrs):
        if tag == "table":
            self.table = []
        elif tag == "tr" and self.table is not None:
            self.row = []
        elif tag in ("td", "th") and self.row is not None:
            self.cell = []

    def handle_data(self, data):
        if self.cell is not None:
            self.cell.append(data)

    def handle_endtag(self, tag):
        if tag in ("td", "th") and self.cell is not None:
            self.row.append("".join(self.cell).strip())
            self.cell = None
        elif tag == "tr" and self.row is not None:
            self.table.append(self.row)
            self.row = None
        elif tag == "table" and self.table is not None:
            self.tables.append(self.table)
            self.table = None


def parse_deepseek(html):
    parser = Tables()
    parser.feed(html)
    for table in parser.tables:
        versions = next((row[1:] for row in table if row and row[0] == "模型版本"), [])
        ids = next((row[1:] for row in table if row and row[0] == "模型"), [])
        if not versions or len(ids) != len(versions):
            continue
        results = {
            item.split("(")[0].strip(): {"version": version, "peak": {"write": None}, "offPeak": {"write": None}}
            for item, version in zip(ids, versions)
        }
        if not all(re.fullmatch(r"[a-z0-9.-]+", key) for key in results):
            continue
        field = None
        for row in table:
            labels = "".join(row[:-len(ids)])
            if "百万tokens输入（缓存命中）" in labels:
                field = "read"
            elif "百万tokens输入（缓存未命中）" in labels:
                field = "input"
            elif "百万tokens输出" in labels:
                field = "output"
            window = {"空闲时段": "offPeak", "高峰时段": "peak"}.get(row[-len(ids)-1]) if len(row) > len(ids) else None
            if not field or not window:
                continue
            for quote, value in zip(results.values(), row[-len(ids):]):
                if re.fullmatch(r"\d+(?:\.\d+)?\s*元", value):
                    quote[window][field] = float(value.removesuffix("元").strip())
        if all({"input", "output", "read"} <= q[window].keys() for q in results.values() for window in ("peak", "offPeak")):
            return results
    raise ValueError("DeepSeek CNY price table is incomplete or changed format")


def catalog_rows(catalog, config, today):
    rows = []
    providers = {}
    aliases = config["aliases"]
    for key, spec in config["providers"].items():
        info = catalog.get(key)
        if not info:
            continue
        name, region, kind, price_url = spec
        source_url = f"https://models.dev/?search={key}"
        providers[key] = {
            "name": name, "region": region, "kind": kind, "url": safe_url(price_url) or safe_url(info.get("doc")),
        }
        for model in info["models"].values():
            if model.get("status") == "deprecated":
                continue
            cost = model.get("cost") or {}
            modes = model.get("modalities", {})
            if "text" not in modes.get("input", []) or "text" not in modes.get("output", []):
                continue
            prices = regular_prices(cost)
            if prices is None:
                continue
            tiers = []
            for tier in cost.get("tiers", []):
                threshold = tier.get("tier", {})
                if threshold.get("type") != "context" or not number(threshold.get("size")):
                    continue
                tiers.append({
                    "over": threshold["size"],
                    "prices": {**{k: None for k in prices}, **{
                        k: number(tier[v]) for k, v in PRICING_FIELDS.items() if v in tier
                    }},
                })
            note = None
            if key == "openrouter":
                note = "OpenRouter 路由标价，实际单价随端点变化"
            elif key == "amazon-bedrock":
                note = "端点和地区以模型 ID 与 AWS 区域价格为准"
            elif region == "cn":
                note = "Models.dev 提供的美元口径，结算币种以原厂为准"
            rows.append({
                "id": model["id"], "model": canonical(key, model, aliases), "name": model.get("name") or model["id"],
                "provider": key, "currency": "USD", "prices": prices,
                "context": number(model.get("limit", {}).get("context")), "tiers": sorted(tiers, key=lambda t: t["over"]),
                "source": "models.dev", "sourceUrl": source_url, "checked": today,
                "release": model.get("release_date", ""), "note": note,
            })
    if len(rows) < 150 or len({row["provider"] for row in rows}) < 20:
        raise ValueError("Models.dev returned unexpectedly few supported prices")
    return rows, providers


def replace_deepseek(rows, quotes, today, previous):
    by_id = {row["id"]: row for row in rows if row["provider"] == "deepseek"}
    updated = {}
    if quotes is not None:
        for key, quote in quotes.items():
            original = by_id.get(key, {})
            updated[key] = {
                **original, "id": key, "model": f"deepseek/{quote['version'].casefold()}",
                "name": quote["version"], "provider": "deepseek", "currency": "CNY",
                "prices": quote["peak"], "context": original.get("context", 1048576), "tiers": [],
                "options": [{"label": "空闲时段", "prices": quote["offPeak"]}],
                "source": "DeepSeek 官方", "sourceUrl": DEEPSEEK_URL, "checked": today,
                "release": original.get("release", ""), "note": "表内为高峰时段价格，展开可见空闲时段价格",
            }
    else:
        updated = {row["id"]: row for row in previous.get("offers", []) if row["sourceUrl"] == DEEPSEEK_URL}
    return [row for row in rows if row["provider"] != "deepseek" or row["id"] not in updated] + list(updated.values())


def read_input(path, url):
    return Path(path).read_text(encoding="utf-8") if path else fetch(url)


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--catalog")
    args.add_argument("--deepseek")
    args.add_argument("--fx")
    options = args.parse_args()
    output = ROOT / "public/prices.json"
    previous = json.loads(output.read_text(encoding="utf-8")) if output.exists() else {}
    config = json.loads((ROOT / "scripts/providers.json").read_text(encoding="utf-8"))
    today = dt.datetime.now(dt.timezone.utc).isoformat(timespec="seconds")
    with concurrent.futures.ThreadPoolExecutor(max_workers=3) as pool:
        catalog_task = pool.submit(read_input, options.catalog, CATALOG_URL)
        deepseek_task = pool.submit(read_input, options.deepseek, DEEPSEEK_URL)
        fx_task = pool.submit(read_input, options.fx, FX_URL)
        rows, providers = catalog_rows(json.loads(catalog_task.result()), config, today)
        states = [{"name": "Models.dev", "url": CATALOG_URL, "state": "ok", "checked": today}]
        try:
            quotes = parse_deepseek(deepseek_task.result())
        except (RuntimeError, ValueError) as error:
            print(f"DeepSeek official: {error}", file=sys.stderr)
            quotes = None
        rows = replace_deepseek(rows, quotes, today, previous)
        official = [r["checked"] for r in rows if r["sourceUrl"] == DEEPSEEK_URL]
        states.append({"name": "DeepSeek 官方", "url": DEEPSEEK_URL, "state": "ok" if quotes else "stale",
                       "checked": max(official, default=None)})
        try:
            fx = json.loads(fx_task.result())
            if fx.get("base") != "USD" or fx.get("quote") != "CNY" or not number(fx.get("rate")):
                raise ValueError("invalid USD/CNY rate")
            exchange = {"rate": fx["rate"], "date": fx["date"], "url": FX_URL}
            fx_state = "ok"
        except (RuntimeError, ValueError, KeyError) as error:
            print(f"Frankfurter: {error}", file=sys.stderr)
            exchange = previous.get("exchange")
            fx_state = "stale"
        states.append({"name": "Frankfurter 汇率", "url": FX_URL, "state": fx_state,
                       "checked": exchange["date"] if exchange else None})

    snapshot = {
        "updated": today, "exchange": exchange, "sources": states,
        "providers": {k: v for k, v in providers.items() if any(row["provider"] == k for row in rows)},
        "offers": sorted(rows, key=lambda r: (r["model"], r["provider"], r["id"])),
    }
    temp = output.with_suffix(".tmp")
    temp.write_text(json.dumps(snapshot, ensure_ascii=False, separators=(",", ":")) + "\n", encoding="utf-8")
    temp.replace(output)
    print(f"Published snapshot: {len(snapshot['providers'])} provider catalogs, {len(set(r['model'] for r in rows))} models, {len(rows)} offers")


if __name__ == "__main__":
    main()
