import datetime as dt
import unittest

from scripts.update import build_exchange


class ExchangeTest(unittest.TestCase):
    def test_validates_market_currencies_and_tracks_each_rate_date(self):
        rows = [
            {"base": "USD", "quote": "JPY", "rate": 150, "date": "2026-12-04"},
            {"base": "USD", "quote": "JPY", "rate": 160, "date": "2026-12-07"},
            {"base": "USD", "quote": "CNY", "rate": 6.6, "date": "2026-12-06"},
            {"base": "USD", "quote": "EUR", "rate": 0, "date": "2026-12-07"},
            {"base": "USD", "quote": "BTC", "rate": .0001, "date": "2026-12-07"},
            {"base": "USD", "quote": "GBP", "rate": .76, "date": "2026-12-09"},
        ]
        fx = build_exchange(rows, {"JPY", "CNY", "EUR", "GBP"}, dt.date(2026, 12, 8))
        self.assertEqual(fx["rates"], {"USD": 1, "CNY": 6.6, "JPY": 160})
        self.assertEqual(fx["dates"], {"JPY": "2026-12-07", "CNY": "2026-12-06"})
        self.assertEqual(fx["date"], "2026-12-07")

    def test_rejects_empty_or_expired_data(self):
        with self.assertRaises(ValueError):
            build_exchange([], {"JPY"}, dt.date(2026, 12, 8))
        with self.assertRaises(ValueError):
            build_exchange([{"base": "USD", "quote": "JPY", "rate": 160, "date": "2026-11-01"}],
                           {"JPY"}, dt.date(2026, 12, 8))
