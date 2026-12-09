"""Prévia de leitura local: nenhuma linha individual é enviada ao navegador."""
from collections import Counter
from functools import lru_cache
from http.server import ThreadingHTTPServer
from pathlib import Path
from datetime import date
from statistics import median
import sys, json, re, sqlite3
from urllib.parse import urlparse

ROOT=Path(__file__).resolve().parents[1]
sys.path.insert(0,str(ROOT/"scripts"))
from dev import DevHandler, _flatten
from territorio_local import load_map

PORT=8173
RUNS=Path.home()/"SEPLAN_IMPORTADOR_IPM"/"SAIDAS_VERIFICADAS"
TERMINAL={"Encerrado","Arquivado","Cancelado"}
STATUS={"Aberto","Arquivado","Cancelado","Em Análise","Encerrado","Paralisado","Tramitando"}
UNCAT="Não classificado"
ORDER=("Externa","Interna SEPLAN","Paralisado")

def calculate(rows, months):
    openings=Counter()
    closures=Counter()
    categories=Counter()
    queues=Counter()
    exits=Counter()
    formal=Counter()
    durations=[]
    approved=0
    for opened, ending, situation, category, op, queue, review in rows:
        openings[opened[:7]]+=1
        categories[category or UNCAT]+=1
        if situation in TERMINAL:
            if ending:
                formal["dated"]+=1
                closures[ending[:7]]+=1
                durations.append((date.fromisoformat(ending[:10])-date.fromisoformat(opened[:10])).days)
            else: formal["undated"]+=1
        elif ending: formal["conflicts"]+=1
        else: formal["active"]+=1
        if op and "CONFLITO_IPM" not in (review or ""):
            approved+=1
            if queue in ORDER: queues[queue]+=1
            if op in {"Concluído","Encerrado"}: exits[op]+=1
    return {"total":len(rows),"formal":{k:formal[k] for k in ("dated","undated","active","conflicts")},
            "median":median(durations) if durations else None,"categories":dict(categories),
            "qualified":len(rows)-categories[UNCAT],"eligible":approved,"queues":dict(queues),"exits":dict(exits),
            "months":[{"month":m,"opened":openings[m],"closed":closures[m]} for m in months]}

@lru_cache(maxsize=2)
def read_snapshot(run):
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}_[a-f\d]{16}",run):
        raise ValueError("Identificador inválido")
    folder=(RUNS/run).resolve(strict=True)
    if folder.parent!=RUNS.resolve(strict=True):
        raise ValueError("Pasta fora da área verificada")
    d=json.loads((folder/"INDICADORES_AGREGADOS.json").read_text(encoding="utf-8-sig"))
    cutoff=d["corte_observado_ou_informado"]
    date.fromisoformat(cutoff)
    months=sorted(set(d["recebidos_por_mes"])|set(d["ipm"]["encerramentos_formais_mes"]))
    cats=set(d["recebidos_por_categoria_homologada"])
    src=(folder/"CLASSIFICACAO_PRIVADA.sqlite").resolve(strict=True)
    if src.parent!=folder: raise ValueError("Banco fora da execução selecionada")
    with sqlite3.connect(src.as_uri()+"?mode=ro",uri=True) as conn:
        rows=tuple(conn.execute("SELECT abertura, encerramento_formal, situacao_ipm, categoria, status_operacional, fila, revisao FROM classificacao"))
    if any(r[2] not in STATUS or (r[3] or UNCAT) not in cats or not r[0] or r[0][:10]>cutoff for r in rows):
        raise ValueError("Campos não reconhecidos na base validada")
    x=calculate(rows,months)
    ref=[next(q["valor"] for q in d["indicadores"] if q["id"]==k) for k in ("KPI02","KPI03","KPI04")]
    f=d["ipm"]
    if (x["total"]!=d["qualidade"]["chaves_unicas"] or x["eligible"]!=d["qualidade"]["status_elegiveis"]
        or x["formal"]!=dict(zip(("dated","undated","active","conflicts"),(f[k] for k in ("terminais_com_data","terminais_sem_data","nao_terminais","conflitos_data_situacao"))))
        or x["categories"]!=d["recebidos_por_categoria_homologada"] or x["queues"]!=ref[1]["por_fila"]
        or x["exits"]!=ref[0]["tipo"] or x["median"]!=ref[2]["mediana_dias_corridos"]
        or {m["month"]:m["opened"] for m in x["months"] if m["opened"]}!=d["recebidos_por_mes"]
        or {m["month"]:m["closed"] for m in x["months"] if m["closed"]}!=f["encerramentos_formais_mes"]):
        raise ValueError("Prévia bloqueada: divergência com o agregado auditado")
    return rows, months, sorted(cats), cutoff, x["total"]

def summary(filters):
    run=(RUNS/"ULTIMA_EXECUCAO.txt").read_text(encoding="utf-8-sig").strip()
    rows,months,cats,cutoff,universe=read_snapshot(run)
    m,c,s=(filters.get(k,"") for k in ("month","category","status"))
    if (m and m not in months) or (c and c not in cats) or (s and s not in STATUS):
        raise ValueError("Filtro inválido para este extrato.")
    chosen=[r for r in rows if (not m or r[0][:7]==m) and (not c or (r[3] or UNCAT)==c) and (not s or r[2]==s)]
    return {"cutoff":cutoff,"universe":universe,"filters":{"months":months,"categories":cats,"statuses":sorted(STATUS)},**calculate(chosen,months)}

class LocalHandler(DevHandler):
    def do_POST(self): self._send_json(405,{"ok":False,"error":"Prévia somente para leitura."})
    def do_GET(self):
        parsed=urlparse(self.path)
        if self.headers.get("Host","") not in {f"127.0.0.1:{PORT}",f"localhost:{PORT}"}:
            self._send_json(403,{"ok":False,"error":"Use o endereço local."})
            return
        if parsed.path=="/api":
            params=_flatten(parsed.query)
            if params.get("action")=="local-map":
                try:
                    self._send_json(200, load_map())
                except (OSError, ValueError, KeyError, TypeError, AttributeError):
                    self._send_json(404, {"ok":False,"error":"Mapa territorial indisponível."})
                return
            if params.get("action")=="local-retrospective":
                try:
                    self._send_json(200,summary(params))
                except (OSError,ValueError,sqlite3.Error,KeyError):
                    self._send_json(422,{"ok":False,"error":"Não foi possível reconciliar a execução verificada do IPM. Confira o importador."})
                return
            if params.get("action") not in {"health","dashboard-copy","admin-session","dashboard","analytics","indicator-bi","construction-data","card-descriptions"}:
                self._send_json(404,{"ok":False,"error":"Ação não disponível nesta prévia local."})
                return
        elif parsed.path not in {"/","/index.html","/favicon.ico"} and not re.fullmatch(r"/assets/[A-Za-z0-9_.-]+\.(js|css|png|svg|woff2|ico)",parsed.path):
            self._send_json(404,{"ok":False})
            return
        super().do_GET()

if __name__=="__main__":
    if "--validar" in sys.argv:
        p=summary({})
        print({k:p[k] for k in ("cutoff","universe","formal","median","queues","exits")})
    else:
        with ThreadingHTTPServer(("127.0.0.1",PORT),LocalHandler) as server:
            if "--abrir" in sys.argv:
                import webbrowser
                webbrowser.open(f"http://127.0.0.1:{PORT}/")
            print(f"SEPLANBI local: http://127.0.0.1:{PORT}/",flush=True)
            server.serve_forever()
