import unittest

from scripts.update import canonical, parse_deepseek, regular_prices


class UpdateTest(unittest.TestCase):
    def test_canonical_respects_explicit_model_versions_and_provider_scope(self):
        aliases = {"openai": "openai"}
        self.assertEqual(canonical("openai", {"id": "gpt-5"}, aliases), "openai/gpt-5")
        self.assertEqual(canonical("other", {"id": "gpt-5"}, aliases), "other/gpt-5")
        self.assertEqual(canonical("other", {"id": "gpt-5", "canonical_model_id": "OpenAI/GPT-5-2026-10-01"}, aliases), "openai/gpt-5-2026-10-01")

    def test_pricing_retains_free_and_distinguishes_missing_and_invalid(self):
        self.assertEqual(regular_prices({"input": 0, "output": 3, "cache_read": 0, "cache_write": -1}),
                         {"input": 0, "output": 3, "read": 0, "write": None})
        self.assertIsNone(regular_prices({"input": 1, "output": None}))

    def test_deepseek_requires_both_windows_and_keeps_cny_source_rates(self):
        def row(*values):
            return "<tr>" + "".join(f"<td>{value}</td>" for value in values) + "</tr>"
        head = row("模型", "deepseek-flash", "deepseek-v4-pro") + row("模型版本", "DeepSeek-V4.1-Flash-1017", "DeepSeek-V4-Pro-0813")
        prices = "".join(
            row(metric, "空闲时段", f"{low}元", f"{low * 2}元") + row("高峰时段", f"{high}元", f"{high * 2}元")
            for metric, low, high in (
                ("百万tokens输入（缓存命中）", 0.02, 0.04),
                ("百万tokens输入（缓存未命中）", 1, 2),
                ("百万tokens输出", 4, 8),
            )
        )
        result = parse_deepseek(f"<table>{head}{prices}</table>")
        self.assertEqual(result["deepseek-flash"]["peak"]["input"], 2)
        self.assertEqual(result["deepseek-flash"]["offPeak"]["read"], 0.02)
        with self.assertRaises(ValueError):
            parse_deepseek(f"<table>{head}</table>")
