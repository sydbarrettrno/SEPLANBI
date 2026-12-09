import { useEffect, useState, useRef } from "react";
import { formatNumber } from "./format";


type District={name:string;path:string;counts:Record<string,number>};
type MapData = { bairros: District[]; categorias: Record<string,number> };

const classes=["0","1–10","11–50","51–100","101–250","251+"];
const palette=["#e3e9ef","#d8eafa","#a8d0ee","#5aa8dd","#2479b7","#124477"];
const sum=(o:Record<string,number>)=>Object.values(o).reduce((a,b)=>a+b,0);
const color=(n:number)=>palette[n===0?0:n<=10?1:n<=50?2:n<=100?3:n<=250?4:5];
const pct=(a:number,b:number)=>b?(100*a/b).toLocaleString("pt-BR",{maximumFractionDigits:2})+"%":"—";
const order=(a:string,b:string)=>a.localeCompare(b,"pt-BR");

export function LocalMap() {
  const [data,setData]=useState<MapData|null>(null);
  const [failed,setFailed]=useState(false);
  useEffect(()=>{
    const ctl=new AbortController();
    fetch("/api?action=local-map",{signal:ctl.signal}).then(r=>{
      if(!r.ok) throw Error("Mapa local indisponível");
      return r.json() as Promise<MapData>;
    }).then(setData).catch(()=>{if(!ctl.signal.aborted)setFailed(true);});
    return ()=>ctl.abort();
  },[]);
  if(failed)return <p className="panel" role="status">Mapa ainda não carregado neste computador. Importe o HTML territorial com o script indicado no guia da prévia e recarregue esta página.</p>;
  if(!data)return <p className="panel" role="status">Carregando mapa territorial…</p>;
  return <MapView districts={data.bairros} totals={data.categorias} />;
}
function MapView({districts,totals}:{districts:District[];totals:Record<string,number>}) {
  const [category,setCategory]=useState(""),[selected,pick]=useState(""),[hover,setHover]=useState("");
  const [view,setView]=useState({x:0,y:0,k:1});
  const drag=useRef<{x:number;y:number;ox:number;oy:number;ratio:number;id:number;moved:boolean}|null>(null);
  const suppress=useRef(false);
  const count=(d:District)=>category?(d.counts[category]??0):sum(d.counts);
  const total=category?totals[category]:sum(totals);
  const mapped=districts.reduce((a,b)=>a+count(b),0);
  const focus=districts.find(d=>d.name===selected);
  const active=districts.find(d=>d.name===hover)||focus;
  const ranked=[...districts].sort((a,b)=>count(b)-count(a)||order(a.name,b.name));
  const zoom=(by:number)=>setView(v=>{const k=Math.min(4,Math.max(1,v.k+by)),half=390/v.k-390/k;return {k,x:v.x+half,y:v.y+half};});
  return <div className="lp-map">
    <div className="panel lp-map-toolbar">
      <label>Serviço na base territorial<select value={category} onChange={e=>setCategory(e.target.value)}><option value="">Todos os serviços</option>{Object.keys(totals).sort(order).map(k=><option key={k}>{k}</option>)}</select></label>
      <p>Fonte: auditoria territorial SEPLAN V02, mapa interativo V03. Esta aba usa a classificação territorial própria; seus filtros não alteram os demais indicadores da prévia.</p>
    </div>
    <div className="lp-map-kpis" aria-live="polite">
      <div className="panel"><span>Total na base territorial</span><strong data-testid="map-total">{formatNumber(total)}</strong></div>
      <div className="panel"><span>Vinculados a bairros</span><strong data-testid="map-mapped">{formatNumber(mapped)}</strong></div>
      <div className="panel"><span>Sem vínculo territorial</span><strong data-testid="map-unmatched">{formatNumber(total-mapped)}</strong></div>
      <div className="panel"><span>Cobertura do mapa</span><strong data-testid="map-coverage">{pct(mapped,total)}</strong></div>
    </div>
    <div className="lp-map-layout">
      <section className="panel lp-map-panel">
        <div className="panel-heading">
          <div><h2>Protocolos por bairro</h2><p>Clique no bairro para ver a contagem. Amplie e arraste para aproximar a área urbana.</p></div>
          <div className="lp-map-tools"><button aria-label="Ampliar mapa" onClick={()=>zoom(.5)} disabled={view.k>=4}>+</button><button aria-label="Reduzir mapa" onClick={()=>zoom(-.5)} disabled={view.k<=1}>−</button><button onClick={()=>setView({x:0,y:0,k:1})}>Enquadrar</button></div>
        </div>
        <div className="lp-map-viewport">
          <svg viewBox={view.x+" "+view.y+" "+(780/view.k)+" "+(780/view.k)} role="group" aria-label="Mapa coroplético dos bairros de Itapoá"
            onPointerDown={e=>{suppress.current=false;if(view.k<=1)return;const rect=e.currentTarget.getBoundingClientRect();drag.current={x:e.clientX,y:e.clientY,ox:view.x,oy:view.y,ratio:(780/view.k)/Math.min(rect.width,rect.height),id:e.pointerId,moved:false};}}
            onPointerMove={e=>{const p=drag.current;if(!p)return;const dx=e.clientX-p.x,dy=e.clientY-p.y;if(!p.moved&&Math.hypot(dx,dy)<5)return;if(!p.moved)e.currentTarget.setPointerCapture(p.id);p.moved=true;suppress.current=true;setView(v=>({...v,x:p.ox-dx*p.ratio,y:p.oy-dy*p.ratio}));}}
            onPointerUp={()=>{drag.current=null;}} onPointerCancel={()=>{drag.current=null;suppress.current=false;}} onPointerLeave={()=>{if(!drag.current?.moved)drag.current=null;}}>
            {districts.map(d=><path key={d.name} d={d.path} fill={color(count(d))} fillRule="evenodd" tabIndex={0} role="button"
              aria-label={d.name+": "+formatNumber(count(d))+" protocolos vinculados"} aria-pressed={selected===d.name}
              className={selected===d.name?"is-selected":""} onFocus={()=>setHover(d.name)} onBlur={()=>setHover("")}
              onMouseEnter={()=>setHover(d.name)} onMouseLeave={()=>setHover("")}
              onClick={()=>{if(!suppress.current)pick(d.name);}} onKeyDown={e=>{if(e.key==="Enter"||e.key===" "){e.preventDefault();pick(d.name);}}}><title>{d.name+" · "+formatNumber(count(d))+" vínculos"}</title></path>)}
          </svg>
          <output className="lp-map-tip" aria-live="polite">{active?active.name+" · "+formatNumber(count(active))+" vínculos":"Itapoá · Bairros"}</output>
        </div>
        <div className="lp-map-legend" aria-label="Faixas de quantidade por bairro">{classes.map((k,i)=><span key={k}><i style={{background:palette[i]}}/>{k}</span>)}</div>
        <p className="lp-scope">Cinza: nenhum vínculo registrado para a seleção. Não significa ausência de demanda. Protocolos sem vínculo não entram na coloração.</p>
      </section>
      <section className="panel lp-map-rank">
        <div className="panel-heading"><div><h2>{focus?.name??"Distribuição por bairros"}</h2><p>{focus?formatNumber(count(focus))+" protocolos vinculados na seleção":"Selecione um bairro no mapa ou na lista."}</p></div>{focus&&<button className="ghost-button" onClick={()=>pick("")}>Limpar bairro</button>}</div>
        {focus&&!category&&<ul className="lp-map-detail">{Object.entries(focus.counts).sort((a,b)=>b[1]-a[1]).slice(0,4).map(([k,v])=><li key={k}>{k}<b>{formatNumber(v)}</b></li>)}</ul>}
        <div className="lp-map-list">{ranked.map(d=><button className="lp-rank" key={d.name} onClick={()=>pick(d.name)} aria-pressed={selected===d.name}><span>{d.name}</span><strong>{formatNumber(count(d))}</strong><i style={{width:count(d)*100/Math.max(1,count(ranked[0]))+"%"}}/></button>)}</div>
      </section>
    </div>
  </div>;
}
