"""Retrospectiva pública 2026 segregada dos KPIs operacionais.

O dataset é uma síntese minimizada do IPM V03 e da carteira SEPLAN para
divulgação. Não altera seis status operacionais, taxonomia V07 nem estoque.
"""
from __future__ import annotations

import base64
from collections import Counter
from functools import lru_cache
import gzip
import hashlib
import json
import re
from pathlib import Path

DATA_DIR = Path(__file__).resolve().parents[1] / "data"
PARTS = [DATA_DIR / f"retrospectiva_2026_v01.json.gz.b64.part{x:02d}" for x in range(1, 5)]
EXPECTED_DATASET_SHA256 = "b1944ba7188b64ecead62cc27b5a44805260dba8d86462d23ee22e1d61de9762"
EXPECTED_PROTOCOLOS_SHA = "ac330a46e3b7d3973a5dd46adc800907169039b2af9eec06ba9d787ee4900010"
EXPECTED_PROJETOS_SHA = "29339bdecfd8232bea352c65410335062f2b9f3ddcb53d05fb366bb36d6b7739"
ALLOWED_PROJECT_FIELDS = {
    "registro", "denominacao", "grupo_origem", "familia",
    "situacao_fonte", "extensao_informada_m",
}

def _check(condition: bool, message: str) -> None:
    if not condition:
        raise RuntimeError(f"Retrospectiva bloqueada: {message}.")

@lru_cache(maxsize=1)
def retrospectiva_response() -> dict:
    _check(all(part.is_file() for part in PARTS), "fragmentos ausentes")
    try:
        encoded = "".join(part.read_text(encoding="ascii").strip() for part in PARTS)
        _check(hashlib.sha256(encoded.encode("ascii")).hexdigest() == EXPECTED_DATASET_SHA256,
               "SHA-256 do dataset sanitizado")
        payload = gzip.decompress(base64.b64decode(encoded, validate=True))
        data = json.loads(payload.decode("utf-8"))
    except (OSError, ValueError, UnicodeError) as exc:
        raise RuntimeError("Retrospectiva bloqueada: pacote inválido.") from exc

    _check(data.get("schema_version") == 1, "versão de contrato")
    sources = data["fonte"]
    _check(sources.get("protocolo_sha256") == EXPECTED_PROTOCOLOS_SHA, "origem IPM")
    _check(sources.get("projetos_sha256") == EXPECTED_PROJETOS_SHA, "origem carteira")
    p = data["protocolos"]
    q = data["projetos"]
    years = p["anos_completos"]
    comparables = p["periodos_comparaveis_ate_12_dezembro"]
    _check(p["total"] == 8506 == sum(years.values()), "protocolos totais")
    _check(years == {"2025": 4165, "2026": 4341}, "coortes anuais")
    _check(comparables == {"2025": 4074, "2026": 4341}, "períodos equivalentes")
    _check(len(p["assuntos"]) == p["assuntos_distintos"] == 54, "taxonomia")
    _check(len({x["assunto"] for x in p["assuntos"]}) == 54, "assuntos repetidos")
    _check(sum(x["ano_2025"] for x in p["assuntos"]) == 4074, "categorias 2025")
    _check(sum(x["ano_2026"] for x in p["assuntos"]) == 4341, "categorias 2026")
    _check(sum(x["ano_2025"] for x in p["situacoes_ipm"]) == 4165, "status 2025")
    _check(sum(x["ano_2026"] for x in p["situacoes_ipm"]) == 4341, "status 2026")
    _check(len(p["situacoes_ipm"]) == 7, "status oficiais")
    _check(p["pendencias_classificacao"] == 9, "pendências")
    _check(sum(x["ano_2025"] for x in p["entrada_mensal"]) == 4074, "meses 2025")
    _check(sum(x["ano_2026"] for x in p["entrada_mensal"]) == 4341, "meses 2026")
    _check(p["licenciamento_cinco"]["solicitacoes_2026"] == 1204, "licenciamento")
    _check(q["total"] == len(q["registros"]) == 159, "carteira")
    _check(len({x["registro"] for x in q["registros"]}) == 159, "chaves de projetos")
    _check(sum(x["quantidade"] for x in q["por_situacao"]) == 159, "situação projetos")
    _check(sum(x["quantidade"] for x in q["por_familia"]) == 159, "famílias projetos")
    _check(Counter(x["situacao_fonte"] for x in q["registros"]) == {
        "Concluído": 24, "Em andamento": 27, "Em projeto / Previsto": 108
    }, "situações detalhadas")
    _check(Counter(x["familia"] for x in q["registros"]) == {
        "Projetos civis": 66, "Pavimentação": 93
    }, "famílias detalhadas")
    _check(all(set(x) == ALLOWED_PROJECT_FIELDS for x in q["registros"]), "campos não públicos")
    email = re.compile(r"[\\w.+-]+@[\\w.-]+\\.[A-Za-z]{2,}")
    long_digits = re.compile(r"(?:\\d[\\s./-]*){11,14}")
    _check(not any(email.search(x["denominacao"]) or long_digits.search(x["denominacao"])
                   for x in q["registros"]), "identificador pessoal potencial")
    _check(abs(sum((x["extensao_informada_m"] or 0) for x in q["registros"])
               - 43711.82) < 0.01, "metragem informada")
    _check(sum(x["familia"] == "Pavimentação" and
               x["extensao_informada_m"] is None for x in q["registros"]) == 31,
           "extensões ausentes")
    _check(not any(key in data for key in ("observacoes", "pessoas", "cpf", "cnpj")),
           "campos privados")
    return data
