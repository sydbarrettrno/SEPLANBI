"""Importa apenas geometrias e contagens do mapa territorial exportado."""
import argparse
from collections import Counter
import json
from pathlib import Path
import re

ROOT = Path(__file__).resolve().parents[1]
MAP_PATH = ROOT / ".local" / "mapa-bairros.json"
MAP_NAME = "Mapa_SEPLAN_2026_Interativo_V03.html"

def label(value):
    return (isinstance(value, str) and 1 <= len(value) <= 110
            and all(c.isalpha() or c.isdigit() or c in " .-'/ºª()&" for c in value))

def read_aggregate(payload):
    if set(payload) != {"bairros", "categorias"}:
        raise ValueError("Contrato de mapa não reconhecido")
    cats, districts = payload["categorias"], payload["bairros"]
    if not 1 <= len(cats) <= 200 or not 1 <= len(districts) <= 100:
        raise ValueError("Dimensões do mapa inválidas")
    if not all(label(k) and type(v) is int and 0 < v <= 1_000_000_000 for k, v in cats.items()):
        raise ValueError("Totais de categorias inválidos")
    mapped = Counter()
    names = set()
    for d in districts:
        if (set(d) != {"name", "path", "counts"} or not label(d["name"]) or d["name"] in names
            or not re.fullmatch(r"M[MLZ0-9.,\- ]{1,500000}", d["path"])
            or not all(k in cats and type(v) is int and 0 < v <= cats[k] for k,v in d["counts"].items())):
            raise ValueError("Bairro inválido")
        names.add(d["name"])
        mapped.update(d["counts"])
    if any(v > cats[k] for k,v in mapped.items()):
        raise ValueError("Contagens no mapa excedem a base territorial")
    return payload

def load_map():
    if MAP_PATH.stat().st_size > 5_000_000:
        raise ValueError("Mapa acima do tamanho permitido")
    return read_aggregate(json.loads(MAP_PATH.read_text(encoding="utf-8")))

def main():
    p = argparse.ArgumentParser(description=__doc__)
    p.add_argument("html", type=Path, nargs="?", default=Path.home()/"Downloads"/MAP_NAME)
    a = p.parse_args()
    if a.html.stat().st_size > 6_000_000:
        raise ValueError("Exportação do mapa acima do tamanho permitido")
    s = a.html.read_text(encoding="utf-8-sig")
    marker = re.search(r"\bconst\s+data\s*=\s*", s)
    if not marker:
        raise ValueError("Não foi encontrada uma exportação territorial compatível")
    d, _ = json.JSONDecoder().raw_decode(s[marker.end():])
    payload = read_aggregate({"bairros":[{"name":r["n"],"path":r["p"],"counts":r["a"]} for r in d["f"]],"categorias":d["total"]})
    MAP_PATH.parent.mkdir(parents=True, exist_ok=True)
    temp = MAP_PATH.with_suffix(".tmp")
    temp.write_text(json.dumps(payload, ensure_ascii=False, separators=(",",":")), encoding="utf-8")
    temp.replace(MAP_PATH)
    print("Mapa local preparado:", len(payload["bairros"]), "bairros.")

if __name__ == "__main__":
    main()
