"""Fotografia administrativa IPM dez/2026. Agregados sem dados pessoais.
Separada integralmente dos indicadores operacionais homologados de agosto.
"""
from __future__ import annotations

import base64
import gzip
import hashlib
import json
from collections import Counter
from functools import lru_cache
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
PARTS = tuple(ROOT / "data" / f"admin_v05_part_{n:02d}.b64" for n in range(1, 5))
B64_SHA256 = "f0fc0cff43fd95767580ce1040d61a137cfbf10e385ac67e03f7d8b61143d794"
JSON_SHA256 = "2dd873e200086e40da8080f8f46d2f889d1364ce285f2e098dd8a6f83e45ddff"
SOURCE_SHA256 = "88431be3eaed50300e80554d4c40be3444b20a7c8cdbcecc8c9b58f623b28fef"

class AdminSnapshotInvalid(RuntimeError):
    pass

def _require(value: bool, message: str):
    if not value:
        raise AdminSnapshotInvalid("Gate IPM dezembro bloqueou o dataset: " + message)

def _sum_year(values: dict[str, int], year: str) -> int:
    return sum(int(v) for k, v in values.items() if k.startswith(year + "|"))

@lru_cache(maxsize=1)
def load_admin_snapshot() -> dict:
    _require(all(part.is_file() for part in PARTS), "partes ausentes")
    encoded = "".join(p.read_text("ascii") for p in PARTS)
    _require(hashlib.sha256(encoded.encode("ascii")).hexdigest() == B64_SHA256, "integridade do transporte")
    try:
        raw = gzip.decompress(base64.b64decode(encoded, validate=True))
        _require(hashlib.sha256(raw).hexdigest() == JSON_SHA256, "integridade do JSON")
        data = json.loads(raw)
    except (OSError, ValueError, UnicodeError) as exc:
        raise AdminSnapshotInvalid("Snapshot IPM compactado inválido") from exc
    _require(data.get("schema_version") == 2, "schema")
    source = data.get("source") or {}
    _require(source.get("sha256") == SOURCE_SHA256, "fonte divergente")
    _require(source.get("unique_protocols") == 8506, "total da fonte")
    _require(source.get("date_cut") == "2026-12-12", "data de corte")
    counts = data.get("counts") or {}
    required = (
        "opened_year","open_month_comp","status_by_year","macro_by_year",
        "category_by_year","category_status","closed_month","closed_category",
        "stock_category","inactivity","over30"
    )
    _require(all(isinstance(counts.get(name), dict) for name in required), "séries ausentes")
    _require(counts["opened_year"] == {"2025":4165,"2026":4341}, "entrada por ano")
    _require(sum(counts["status_by_year"].values()) == 8506, "situação de todos os protocolos")
    _require(_sum_year(counts["status_by_year"], "2025") == 4165, "situação 2025")
    _require(_sum_year(counts["status_by_year"], "2026") == 4341, "situação 2026")
    _require(_sum_year(counts["category_by_year"], "2025") == 4165, "assuntos 2025")
    _require(_sum_year(counts["category_by_year"], "2026") == 4341, "assuntos 2026")
    categories = {key.split("|", 1)[1] for key in counts["category_by_year"]}
    _require(len(categories) == 54, "taxonomia 54 assuntos")
    _require(_sum_year(counts["macro_by_year"], "2025") == 4165, "macro 2025")
    _require(_sum_year(counts["macro_by_year"], "2026") == 4341, "macro 2026")
    _require(_sum_year(counts["category_status"], "2025") == 4165, "coortes cruzadas 2025")
    _require(_sum_year(counts["category_status"], "2026") == 4341, "coortes cruzadas 2026")
    _require(sum(counts["stock_category"].values()) == 3424, "estoque administrativo")
    _require(sum(counts["inactivity"].values()) == 3424, "inatividade dos pendentes")
    _require(sum(counts["closed_month"].values()) == 4905, "encerramento formal")
    _require(sum(counts["closed_category"].values()) == 4905, "encerramentos por assunto")
    _require(sum(v for k,v in counts["open_month_comp"].items() if k.startswith("2025-")) == 4074, "comparável 2025")
    _require(sum(v for k,v in counts["open_month_comp"].items() if k.startswith("2026-")) == 4341, "comparável 2026")
    _require(data["duration_formal_by_open_year"]["2026"]["n"] == 2198, "duração 2026")
    _require(data["duration_formal_by_open_year"]["2025"]["n"] == 2707, "duração 2025")
    _require(len(set(counts["status_by_year"])) == len(counts["status_by_year"]), "chaves duplicadas")
    # Não divulgar identificadores, notas livres, CPFs ou listagens individualizadas.
    _require(set(data) == {"schema_version","source","counts","duration_formal_by_open_year","limitations"}, "allowlist")
    _require(set(source) == {"name","sha256","date_cut","unique_protocols","privacy"}, "origem allowlist")
    _require("agregados_sem_ids" in source["privacy"], "privacidade")
    return data

def official_indicator_response() -> dict:
    return load_admin_snapshot()
