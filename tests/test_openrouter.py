import datetime as dt
import unittest

from scripts.update import merge_openrouter_prices, model_order


def api_model(model_id, slug, prompt="0.00000015", output="0.0000006"):
    return {
        "id": model_id, "canonical_slug": slug, "name": model_id,
        "architecture": {"input_modalities": ["text"], "output_modalities": ["text"]},
        "pricing": {"prompt": prompt, "completion": output, "input_cache_read": "0.0000000025"},
    }


def usage(slug, tokens, date="2026-12-07", variant=None):
    return {
        "date": date + " 00:00:00", "model_permaslug": slug,
        "variant_permaslug": variant or slug, "rankingMetricValue": tokens,
    }


class OpenRouterTest(unittest.TestCase):
    def test_refreshes_prices_and_maps_new_models_and_exact_variants(self):
        old = {"provider": "openrouter", "id": "z-ai/chat", "model": "zhipuai/chat", "prices": {"input": 8}}
        other = {"provider": "cloud", "id": "alpha", "model": "alibaba/alpha"}
        models = [
            api_model("z-ai/chat", "z-ai/chat-20261201"),
            api_model("qwen/alpha", "qwen/alpha-20261201"),
            api_model("qwen/alpha:free", "qwen/alpha-20261201", "0", "0"),
            api_model("qwen/beta", "qwen/beta-20261201"),
            api_model("vendor/missing", "vendor/missing", prompt="bad"),
        ]
        rows, lookup = merge_openrouter_prices([old, other], models, {"qwen": "alibaba"}, "now")
        published = {row["id"]: row for row in rows if row["provider"] == "openrouter"}
        self.assertEqual(published["z-ai/chat"]["prices"], {"input": 0.15, "output": 0.6, "read": 0.0025, "write": None})
        self.assertEqual(published["qwen/alpha:free"]["prices"]["input"], 0)
        self.assertEqual(published["qwen/beta"]["model"], "alibaba/beta")
        self.assertEqual(lookup["qwen/alpha-20261201:free"], "alibaba/alpha")
        self.assertEqual(lookup["z-ai/chat-20261201"], "zhipuai/chat")
        self.assertNotIn("vendor/missing", published)
        self.assertIn(other, rows)

    def test_uses_latest_weekly_volume_order_and_deduplicates_quoted_groups(self):
        rows = [
            usage("vendor/two-date", 10),
            usage("vendor/one-date", 1000, "2026-12-05", "vendor/one-date:free"),
            usage("vendor/one-date", 200),
            usage("vendor/unknown", 5000),
            usage("vendor/zero", 0),
        ]
        lookup = {
            "vendor/two-date": "vendor/two", "vendor/one-date": "vendor/one",
            "vendor/one-date:free": "vendor/one", "vendor/zero": "vendor/zero",
        }
        self.assertEqual(model_order(rows, lookup, dt.date(2026, 12, 8)), (["vendor/one", "vendor/two"], "2026-12-07"))
        with self.assertRaisesRegex(ValueError, "out of date"):
            model_order(rows, lookup, dt.date(2026, 12, 12))
