"""Unit tests for hooks/fingrid_power_mix.py and power_mix.json output."""

import json
from pathlib import Path
import unittest
from unittest.mock import MagicMock, patch

import fingrid_power_mix as fpm


class FakeResponse:
    def __init__(self, text="", json_data=None, status_code=200):
        self.text = text
        self._json_data = json_data
        self.status_code = status_code

    def raise_for_status(self):
        if self.status_code >= 400:
            raise RuntimeError(f"HTTP {self.status_code}")

    def json(self):
        return self._json_data


class FingridPowerMixTests(unittest.TestCase):
    def test_public_ssr_parser_handles_escaped_nextjs_json(self):
        html = r'\"datasetId\":188,\"startTime\":\"2026-12-01T19:00:00.000Z\",\"endTime\":\"2026-12-01T19:03:00.000Z\",\"value\":2483.72'
        session = MagicMock()
        session.get.return_value = FakeResponse(text=html)

        row, source = fpm.fetch_dataset_point(session, 188, api_key=None)
        self.assertEqual(source, "fingrid-public")
        self.assertEqual(row["value"], 2483.72)
        self.assertEqual(row["startTime"], "2026-12-01T19:00:00.000Z")

    def test_v2_api_preferred_when_api_key_present(self):
        session = MagicMock()
        session.get.return_value = FakeResponse(
            json_data={
                "datasetId": 181,
                "startTime": "2026-12-01T19:00:00Z",
                "endTime": "2026-12-01T19:03:00Z",
                "value": 1999.5,
            }
        )

        row, source = fpm.fetch_dataset_point(session, 181, api_key="secret-key")
        self.assertEqual(source, "fingrid-v2")
        self.assertEqual(row["value"], 1999.5)
        called_headers = session.get.call_args.kwargs["headers"]
        self.assertEqual(called_headers["x-api-key"], "secret-key")

    def test_collect_power_mix_computes_clean_share_and_other(self):
        dataset_values = {
            188: 2500.0,
            181: 2000.0,
            191: 2000.0,
            202: 1000.0,
            205: 500.0,
            192: 9000.0,
            193: 10000.0,
            194: -1000.0,
            177: 50.012,
        }

        def fake_fetch(_session, dataset_id, api_key=None):
            return (
                {
                    "datasetId": dataset_id,
                    "startTime": "2026-12-01T19:00:00.000Z",
                    "value": dataset_values[dataset_id],
                },
                "fingrid-public",
            )

        with patch.object(fpm, "fetch_dataset_point", side_effect=fake_fetch):
            payload = fpm.collect_power_mix(api_key=None)

        self.assertEqual(payload["productionMW"], 9000.0)
        self.assertEqual(payload["consumptionMW"], 10000.0)
        self.assertEqual(payload["netImportExportMW"], -1000.0)
        self.assertEqual(payload["mix"]["chpMW"], 1500.0)
        self.assertEqual(payload["mix"]["otherMW"], 1000.0)
        self.assertEqual(payload["cleanSharePct"], 72.2)

    def test_generated_power_mix_json_schema(self):
        json_path = Path(__file__).resolve().parent.parent / "power_mix.json"
        self.assertTrue(json_path.exists(), "power_mix.json should exist")
        data = json.loads(json_path.read_text(encoding="utf-8"))
        for field in ("updatedAt", "source", "productionMW", "consumptionMW", "mix"):
            self.assertIn(field, data)
        self.assertGreater(data["productionMW"], 0)
        mix_sum = sum(data["mix"].values())
        self.assertAlmostEqual(mix_sum, data["productionMW"], delta=1.0)


if __name__ == "__main__":
    unittest.main()
