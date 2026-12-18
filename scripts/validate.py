from __future__ import annotations

import json
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
sys.path.insert(0, str(ROOT))

from backend.final_entry import dashboard, health, query_from_params  # noqa: E402
from backend.admin_store import DEFAULT_COPY, DEFAULT_DESCRIPTIONS, load_copy, load_descriptions  # noqa: E402

EXPECTED = {
    "rows": 8506,
    "received_default": 4341,
    "concluded_operational": 3583,
    "concluded_formal": 2829,
    "stock": 2311,
    "internal_queue": 1612,
    "external_wait": 655,
    "paralyzed": 44,
    "stopped_30_internal": 1227,
    "turnaround_median": 44.0,
    "turnaround_p90": 204.0,
}

h = health()
assert h["status"] == "ok", h
assert h["audit"]["rows"] == EXPECTED["rows"], h
assert h["audit"]["unique_protocols"] == EXPECTED["rows"], h
assert h["audit"]["stock"] == EXPECTED["stock"], h
assert h["audit"]["internal_queue"] == EXPECTED["internal_queue"], h
assert h["audit"]["external_wait"] == EXPECTED["external_wait"], h
assert h["audit"]["paralyzed"] == EXPECTED["paralyzed"], h

d = dashboard(query_from_params({}))
m = d["metrics"]
assert m["received"] == EXPECTED["received_default"], m
assert m["concluded"] == EXPECTED["concluded_operational"], m
assert m["concluded_formal"] == EXPECTED["concluded_formal"], m
assert m["stock"] == EXPECTED["stock"], m
assert m["internal_queue"] == EXPECTED["internal_queue"], m
assert m["external_wait"] == EXPECTED["external_wait"], m
assert m["paralyzed"] == EXPECTED["paralyzed"], m
assert m["stopped"]["count"] == EXPECTED["stopped_30_internal"], m
assert round(m["stopped"]["percent"], 1) == 76.1, m
assert m["turnaround"]["median_days"] == EXPECTED["turnaround_median"], m
assert m["turnaround"]["p90_days"] == EXPECTED["turnaround_p90"], m
assert len(d["charts"]["flow"]) == 12, d["charts"]["flow"]
assert sum(item["value"] for item in d["charts"]["received_categories"]) == m["received"]
assert sum(item["value"] for item in d["charts"]["concluded_categories"]) == m["concluded"]
assert sum(item["value"] for item in d["charts"]["categories"]) == m["stock"]
assert sum(item["value"] for item in d["charts"]["internal_categories"]) == m["internal_queue"]
assert len(d["records"]["items"]) <= 200
assert any(x["id"] == "KPI06" and x["status"] != "DISPONÍVEL" for x in d["indicator_coverage"])

cmp = d["management"]["comparison"]
assert cmp["previous"]["received"] == 4074, cmp
assert cmp["current"]["cohort_concluded_formal"] == 2217, cmp
assert cmp["previous"]["cohort_concluded_formal"] == 2077, cmp
assert cmp["received_change_percent"] == 6.6, cmp
assert cmp["cohort_formal_change_percent"] == 6.7, cmp
assert d["management"]["data_quality"]["operational_closed_without_formal_date"] == 1218
assert set(d["options"]["statuses"]) == {
    "Em Análise",
    "Finalização Interna",
    "Aguardando Responsável Externo",
    "Paralisado",
    "Concluído",
    "Encerrado",
}
assert d["management"]["public_projects"]["protocols_identified"] == 20
assert d["management"]["public_projects"]["reference_date"] == "2026-08-27"

admin = load_copy()
assert set(admin["copy"]) == set(DEFAULT_COPY)
assert admin["copy"]["overview"]["title"]
assert admin["copy"]["received"]["title"]
assert admin["copy"]["kpi11"]["matrixTitle"]
assert set(admin["copy"]["indicators"]["items"]) == {f"KPI{i:02d}" for i in range(1, 12)}

legacy_admin = load_descriptions()
assert set(legacy_admin["descriptions"]) == set(DEFAULT_DESCRIPTIONS)

print(json.dumps({
    "status": "VALIDADO",
    "health": h,
    "default_metrics": m,
    "comparison": cmp,
    "editorial_sections": sorted(admin["copy"]),
}, ensure_ascii=False, indent=2))
