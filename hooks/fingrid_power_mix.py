# /// script
# dependencies = ["requests"]
# ///
"""Fetch Finland's real-time electricity production mix and grid state from Fingrid."""

import argparse
from datetime import datetime, timedelta, timezone
import json
import os
import re
import sys
import requests

FINGRID_API_V2_BASE = "https://data.fingrid.fi/api/datasets"
FINGRID_PUBLIC_BASE = "https://data.fingrid.fi/en/datasets"

DATASETS = {
    "nuclear": ("Nuclear Production (MW)", 188),
    "wind": ("Wind Production (MW)", 181),
    "hydro": ("Hydro Production (MW)", 191),
    "chp_district": ("District Heating CHP (MW)", 202),
    "chp_industrial": ("Industrial CHP (MW)", 205),
    "total_production": ("Total Production (MW)", 192),
    "total_consumption": ("Total Consumption (MW)", 193),
    "net_import_export": ("Net Import/Export (MW)", 194),
    "frequency": ("Grid Frequency (Hz)", 177),
}
SOLAR_FORECAST_DATASET_ID = 248


def _parse_iso(ts):
    return datetime.fromisoformat(ts.replace("Z", "+00:00"))


def _fetch_v2_latest(session, dataset_id, api_key):
    headers = {"x-api-key": api_key, "Accept": "application/json"}
    url = f"{FINGRID_API_V2_BASE}/{dataset_id}/data/latest"
    resp = session.get(url, headers=headers, timeout=15)
    resp.raise_for_status()
    payload = resp.json()
    if isinstance(payload, dict) and "value" in payload:
        return payload
    if isinstance(payload, dict) and isinstance(payload.get("data"), list) and payload["data"]:
        return payload["data"][0]
    return None


def _fetch_v2_solar_now(session, api_key):
    now = datetime.now(timezone.utc)
    start = (now - timedelta(minutes=20)).strftime("%Y-%m-%dT%H:%M:%SZ")
    end = (now + timedelta(minutes=20)).strftime("%Y-%m-%dT%H:%M:%SZ")
    headers = {"x-api-key": api_key, "Accept": "application/json"}
    url = f"{FINGRID_API_V2_BASE}/{SOLAR_FORECAST_DATASET_ID}/data"
    resp = session.get(
        url,
        headers=headers,
        params={"startTime": start, "endTime": end, "pageSize": 10},
        timeout=15,
    )
    resp.raise_for_status()
    rows = resp.json().get("data", [])
    if not rows:
        return None
    for row in rows:
        if _parse_iso(row["startTime"]) <= now <= _parse_iso(row["endTime"]):
            return row
    return rows[0]


def _fetch_public_latest(session, dataset_id):
    url = f"{FINGRID_PUBLIC_BASE}/{dataset_id}"
    resp = session.get(url, timeout=15)
    resp.raise_for_status()
    clean = resp.text.replace('\\"', '"')
    pattern = (
        rf'"datasetId":{dataset_id},'
        rf'"startTime":"([^"]+)",'
        rf'"endTime":"([^"]+)",'
        rf'"value":(-?[0-9.]+)'
    )
    match = re.search(pattern, clean)
    if not match:
        return None
    return {
        "datasetId": dataset_id,
        "startTime": match.group(1),
        "endTime": match.group(2),
        "value": float(match.group(3)),
    }


def fetch_dataset_point(session, dataset_id, api_key=None):
    """Fetch the latest observation for a Fingrid dataset via API v2 or public fallback."""
    if api_key:
        try:
            row = _fetch_v2_latest(session, dataset_id, api_key)
            if row is not None:
                return row, "fingrid-v2"
        except Exception:
            pass
    row = _fetch_public_latest(session, dataset_id)
    return row, "fingrid-public"


def collect_power_mix(api_key=None):
    """Collect Finland's latest power generation mix and grid metrics."""
    session = requests.Session()
    session.headers.update({"User-Agent": "palcsta.github.io/fingrid-mix"})

    values = {}
    timestamps = []
    sources = set()
    errors = {}

    for key, (_, dataset_id) in DATASETS.items():
        try:
            row, src = fetch_dataset_point(session, dataset_id, api_key=api_key)
            if row and row.get("value") is not None:
                values[key] = round(float(row["value"]), 3 if key == "frequency" else 2)
                if row.get("startTime"):
                    timestamps.append(row["startTime"])
                sources.add(src)
            else:
                errors[key] = "No data"
        except Exception as exc:
            errors[key] = str(exc)

    solar_mw = 0.0
    if api_key:
        try:
            solar_row = _fetch_v2_solar_now(session, api_key)
            if solar_row and solar_row.get("value") is not None:
                solar_mw = max(0.0, round(float(solar_row["value"]), 2))
        except Exception:
            pass

    if "total_production" not in values or "total_consumption" not in values:
        return {"error": "Failed to fetch core Fingrid totals", "details": errors}

    nuclear_mw = max(0.0, values.get("nuclear", 0.0))
    wind_mw = max(0.0, values.get("wind", 0.0))
    hydro_mw = max(0.0, values.get("hydro", 0.0))
    chp_mw = max(0.0, round(values.get("chp_district", 0.0) + values.get("chp_industrial", 0.0), 2))
    production_mw = values["total_production"]
    consumption_mw = values["total_consumption"]
    other_mw = max(0.0, round(production_mw - (nuclear_mw + wind_mw + hydro_mw + chp_mw + solar_mw), 2))
    net_ie = values.get("net_import_export", round(production_mw - consumption_mw, 2))
    clean_mw = nuclear_mw + wind_mw + hydro_mw + solar_mw
    clean_share_pct = round((clean_mw / production_mw) * 100, 1) if production_mw > 0 else 0.0

    return {
        "updatedAt": max(timestamps) if timestamps else datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ"),
        "source": "fingrid-v2" if "fingrid-v2" in sources else "fingrid-public",
        "frequencyHz": values.get("frequency"),
        "productionMW": production_mw,
        "consumptionMW": consumption_mw,
        "netImportExportMW": net_ie,
        "cleanSharePct": clean_share_pct,
        "mix": {
            "nuclearMW": nuclear_mw,
            "windMW": wind_mw,
            "hydroMW": hydro_mw,
            "chpMW": chp_mw,
            "solarMW": solar_mw,
            "otherMW": other_mw,
        },
        "errors": errors or None,
    }


def format_hook_context(payload):
    """Format collected grid data as an agent hook context string."""
    if "error" in payload:
        return f"\n[Fingrid Power Mix (Real-time)]\n{payload['error']}"
    mix = payload["mix"]
    lines = [
        "\n[Fingrid Power Mix (Real-time)]",
        f"- Total Production (MW): {payload['productionMW']}",
        f"- Total Consumption (MW): {payload['consumptionMW']}",
        f"- Net Import/Export (MW): {payload['netImportExportMW']}",
        f"- Nuclear Production (MW): {mix['nuclearMW']}",
        f"- Wind Production (MW): {mix['windMW']}",
        f"- Hydro Production (MW): {mix['hydroMW']}",
        f"- CHP Production (MW): {mix['chpMW']}",
        f"- Solar Production (MW): {mix['solarMW']}",
        f"- Grid Frequency (Hz): {payload.get('frequencyHz')}",
    ]
    return "\n".join(lines) + "\n"


def main():
    parser = argparse.ArgumentParser(description="Fetch Fingrid real-time power mix")
    parser.add_argument("--output", help="Write JSON output to file instead of hook format")
    args = parser.parse_args()

    api_key = os.environ.get("FINGRID_API_KEY")
    payload = collect_power_mix(api_key=api_key)

    if args.output:
        if "error" in payload:
            print(json.dumps(payload), file=sys.stderr)
            sys.exit(1)
        with open(args.output, "w", encoding="utf-8") as fh:
            json.dump(payload, fh, indent=2)
            fh.write("\n")
        return

    print(json.dumps({"hookSpecificOutput": {"additionalContext": format_hook_context(payload)}}))


if __name__ == "__main__":
    main()
