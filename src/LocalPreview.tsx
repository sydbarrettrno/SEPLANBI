import { useEffect, useState } from "react";
import { KpiCard } from "./components/KpiCard";
import { formatDate, formatNumber, monthLabel } from "./format";
import logo from "../assets/logo-municipio-itapoa.png";
import { LocalMap } from "./LocalMap";
import "./previa-local.css";

type Month = {month:string; opened:number; closed:number};
type Result = {cutoff:string; universe:number; total:number; qualified:number; eligible:number; median:number|null;
  formal:{dated:number; undated:number; active:number; conflicts:number}; months:Month[];
  categories:Record<string,number>; queues:Record<string,number>; exits:Record<string,number>;
  filters:{months:string[]; categories:string[]; statuses:string[]}; error?:string};
const INITIAL={month:"",category:"",status:""};
const num=(v:number)=>formatNumber(v);
const pct=(a:number,b:number)=>b ? (100*a/b).toLocaleString("pt-BR",{maximumFractionDigits:1})+"%" : "—";

const LOCAL_INDICATORS = [
  {slug:"recebidos",id:"01",label:"Protocolos recebidos",hint:"Aberturas e serviços"},
  {slug:"saidas",id:"02",label:"Saídas e encerramentos",hint:"Formal e operacional"},
  {slug:"estoque",id:"03",label:"Estoque operacional",hint:"Filas do subconjunto conciliado"},
  {slug:"prazos",id:"04",label:"Tempo de tramitação",hint:"Prazo até o fechamento formal"},
] as const;
const HISTORICAL_INDICATORS = [
  {route:"kpi05",id:"05",label:"Protocolos sem movimentação"},
  {route:"kpi06",id:"06",label:"Cumprimento de prazos (SLA)"},
  {route:"kpi07",id:"07",label:"Análises e reanálises"},
  {route:"kpi08",id:"08",label:"Fiscalizações e vistorias"},
  {route:"kpi09",id:"09",label:"Denúncias"},
  {route:"projects",id:"10",label:"Projetos públicos"},
  {route:"kpi11",id:"11",label:"Responsabilidade e setor"},
] as const;

function Trend({ series, selected, onMonth }: {series:Month[];selected:string;onMonth:(v:string)=>void}) {
  const max=Math.max(1,...series.flatMap(v=>[v.opened,v.closed]));
  return <div className="lp-chart-wrap"><div className="lp-chart" style={{gridTemplateColumns:"repeat("+series.length+",minmax(46px,1fr))"}}>
    {series.map(v=><button type="button" key={v.month} className={"lp-pair"+(selected===v.month?" selected":"")} aria-pressed={selected===v.month}
      aria-label={monthLabel(v.month)+": "+num(v.opened)+" entradas; "+num(v.closed)+" fechamentos formais; filtrar mês de abertura"}
      onClick={()=>onMonth(selected===v.month?"":v.month)}>
      <span className="lp-bars" aria-hidden="true">
        <span className="open" style={{height:100*v.opened/max+"%"}} title={num(v.opened)+" entradas"}>{v.opened>0&&num(v.opened)}</span>
        <span className="closed" style={{height:100*v.closed/max+"%"}} title={num(v.closed)+" fechamentos formais"}>{v.closed>0&&num(v.closed)}</span>
      </span><b>{monthLabel(v.month)}</b></button>)}
  </div></div>;
}

export function LocalPreview({ indicator = "" }: {indicator?:string}) {
  const showMap = indicator === "mapa";
  const current = LOCAL_INDICATORS.find(x=>x.slug===indicator);
  const section = current?.slug ?? "";
  const [menuOpen,setMenu]=useState(false);
  useEffect(()=>{window.scrollTo(0,0);},[section,showMap]);
  useEffect(()=>{
    if(!menuOpen)return;
    const close=(e:KeyboardEvent)=>{if(e.key==="Escape")setMenu(false);};
    window.addEventListener("keydown",close);
    return ()=>window.removeEventListener("keydown",close);
  },[menuOpen]);
  const [f,set]=useState(INITIAL), [data,put]=useState<Result|null>(null), [error,err]=useState(""), [loading,wait]=useState(true);
  useEffect(()=>{
    const ctl=new AbortController();
    wait(true);err("");
    fetch("/api?"+new URLSearchParams({action:"local-retrospective",...f}),{signal:ctl.signal})
      .then(async r=>{ const o=await r.json() as Result;if(!r.ok)throw Error(o.error||"Falha na leitura"); return o; })
      .then(put).catch(e=>{if(!ctl.signal.aborted){err(String(e.message));put(null);}})
      .finally(()=>{if(!ctl.signal.aborted)wait(false)});
    return ()=>ctl.abort();
  },[f]);
  const filter=(key:keyof typeof INITIAL,v:string)=>set(x=>({...x,[key]:v}));
  const d=data;
  const cards=d ? [
    {label:"Protocolos recebidos",value:num(d.total),desc:"Aberturas únicas na seleção",foot:"Extrato do IPM",tone:"blue" as const,series:d.months.map(m=>({label:monthLabel(m.month),value:m.opened})),target:"lp-flow"},
    {label:"Fechamentos formais",value:num(d.formal.dated),desc:"Terminais com data registrada",foot:num(d.formal.undated)+" terminais sem data",tone:"green" as const,series:d.months.map(m=>({label:monthLabel(m.month),value:m.closed})),target:"lp-flow"},
    {label:"Não terminais no IPM",value:num(d.formal.active),desc:"Situação formal no corte",foot:"Não é fila interna",tone:"orange" as const,series:[],target:"lp-queues"},
    {label:"Prazo mediano",value:d.median===null?"—":num(d.median)+" dias",desc:"Da abertura ao fechamento formal",foot:"Dias corridos",tone:"purple" as const,series:[],target:"lp-flow"},
  ]:[];
  const ranked=d?Object.entries(d.categories).filter(([c])=>c!=="Não classificado").sort((a,b)=>b[1]-a[1]||a[0].localeCompare(b[0])).slice(0,7):[];
  return <div className="app-shell lp-page">
    <button className={"sidebar-backdrop"+(menuOpen?" is-open":"")} aria-label="Fechar seleção de indicadores" onClick={()=>setMenu(false)}/>
    <aside id="lp-sidebar" className={"sidebar lp-sidebar"+(menuOpen?" is-open":"")} aria-label="Seleção de indicadores">
      <div className="sidebar-context"><span>SEPLANBI · PRÉVIA LOCAL</span><strong>Indicadores</strong></div>
      <nav aria-label="Indicadores SEPLANBI" className="sidebar-nav-groups">
        <section className="sidebar-nav-section" aria-label="Base da prévia">
          <span className="sidebar-nav-heading">Extrato {d?formatDate(d.cutoff):"atual"}</span>
          <a href="#/previa" aria-current={!current&&!showMap?"page":undefined} onClick={()=>setMenu(false)}><span className="nav-icon" aria-hidden="true">◫</span><span><strong>Visão geral</strong><small>Todos os indicadores da prévia</small></span></a>
          {LOCAL_INDICATORS.map(item=><a key={item.id} href={"#/previa/"+item.slug} aria-current={current?.slug===item.slug?"page":undefined} onClick={()=>setMenu(false)}><span className="nav-icon" aria-hidden="true">{item.id}</span><span><strong>{item.label}</strong><small>{item.hint}</small></span></a>)}
        </section>
        <section className="sidebar-nav-section" aria-label="Território">
          <span className="sidebar-nav-heading">Território</span>
          <a href="#/previa/mapa" aria-current={showMap?"page":undefined} onClick={()=>setMenu(false)}><span className="nav-icon" aria-hidden="true">◇</span><span><strong>Mapa coroplético</strong><small>Distribuição por bairros</small></span></a>
        </section>
        <section className="sidebar-nav-section" aria-label="Indicadores históricos">
          <span className="sidebar-nav-heading">Base histórica · outro corte</span>
          {HISTORICAL_INDICATORS.map(item=><a key={item.id} href={"#/"+item.route} onClick={()=>setMenu(false)}><span className="nav-icon" aria-hidden="true">{item.id}</span><span><strong>{item.label}</strong><small>Histórico</small></span></a>)}
        </section>
      </nav>
    </aside>
    <div className="app-main lp-main">

    <header className="topbar lp-top">
      <button className="menu-button lp-mobile-menu" aria-label="Abrir seleção de indicadores" aria-controls="lp-sidebar" aria-expanded={menuOpen} onClick={()=>setMenu(!menuOpen)}>☰</button><div className="topbar-brand"><img src={logo} alt="Município de Itapoá"/><i aria-hidden="true"/><div><strong>SEPLAN</strong><span>Secretaria de Planejamento Urbano</span></div></div>
      <div className="lp-top-actions"><span>PRÉVIA LOCAL</span><a className="ghost-button" href="#/overview">Consultar base histórica</a></div>
    </header>
    <main className="content lp-content" aria-busy={loading}>
      <section className="lp-hero">
        <p>{showMap?"SEPLANBI / TERRITÓRIO":current?"SEPLANBI / INDICADOR "+current.id:"SEPLANBI / GESTÃO À VISTA"}</p><h1>{showMap?"Mapa coroplético por bairros":current?.label??("Retrospectiva "+(d?.cutoff.slice(0,4)??"SEPLAN"))}</h1>
        <div>{showMap?"Distribuição de protocolos vinculados":current?.hint??"Demanda, situação formal e filas conciliadas"}<span>{showMap?"Base territorial de 2026":d?"IPM · corte "+formatDate(d.cutoff):"Extrato do IPM"}</span></div>
      </section>
      {!showMap&&error && <p role="alert" className="panel">{error}</p>}
      {!showMap&&loading&&!d&&<p role="status">Carregando o extrato verificado…</p>}
      {showMap&&<LocalMap />}
      {!showMap&&d&&<>
        <div className="panel lp-filters" aria-label="Filtros do extrato">
          <label>Mês de abertura<select value={f.month} onChange={e=>filter("month",e.target.value)}><option value="">Todos os meses</option>{d.filters.months.map(x=><option key={x} value={x}>{monthLabel(x)}</option>)}</select></label>
          <label>Categoria homologada<select value={f.category} onChange={e=>filter("category",e.target.value)}><option value="">Todas as categorias</option>{d.filters.categories.map(x=><option key={x}>{x}</option>)}</select></label>
          <label>Situação formal IPM<select value={f.status} onChange={e=>filter("status",e.target.value)}><option value="">Todas as situações</option>{d.filters.statuses.map(x=><option key={x}>{x}</option>)}</select></label>
          <button className="ghost-button" onClick={()=>set(INITIAL)} disabled={!Object.values(f).some(Boolean)}>Limpar filtros</button>
        </div>
        <p className="lp-scope" aria-live="polite">{loading?"Atualizando seleção…":num(d.total)+" de "+num(d.universe)+" protocolos na seleção · "+num(d.qualified)+" com categoria homologada ("+pct(d.qualified,d.total)+")"}</p>
        <div className={"kpi-grid lp-kpis"+(section?" lp-single":"")}>{cards.filter((_,i)=>!section||LOCAL_INDICATORS[i].slug===section).map(c=><KpiCard key={c.label} eyebrow={c.label} value={c.value} description={c.desc} detail={c.foot} tone={c.tone} series={c.series} onClick={()=>document.getElementById(c.target)?.scrollIntoView({behavior:"smooth"})}/>)}</div>
        {(!section||section==="recebidos"||section==="saidas")&&<div className={"lp-columns"+(section==="saidas"?" lp-wide":"")}>
          <section className="panel" id="lp-flow"><div className="panel-heading"><div><h2>Entradas e fechamentos formais</h2><p>O mês do fechamento pode ser diferente do mês de abertura. Clique para filtrar pela abertura.</p></div></div>
            <div className="lp-legend"><span>Entradas</span><span>Fechamentos formais</span></div>
            <Trend series={d.months} selected={f.month} onMonth={v=>filter("month",v)}/>
          </section>
          {section!=="saidas"&&<section className="panel"><div className="panel-heading"><div><h2>Serviços mais demandados</h2><p>Somente categorias homologadas. Volume não mede o esforço de análise.</p></div></div>
            {ranked.length===0&&<p>Sem categoria homologada nesta seleção.</p>}
            {ranked.map(([c,v])=><button type="button" className="lp-rank" key={c} onClick={()=>filter("category",f.category===c?"":c)} aria-pressed={f.category===c}><span>{c}</span><strong>{num(v)}</strong><i aria-hidden="true" style={{width:100*v/(ranked[0]?.[1]||1)+"%"}}/></button>)}
            <p className="lp-scope">{num(d.total-d.qualified)} ainda sem categoria homologada.</p>
          </section>}
        </div>}
        {section==="prazos"&&<section className="panel lp-queues" id="lp-flow"><div className="panel-heading"><div><h2>Como o prazo é contado</h2><p>Da abertura ao fechamento formal, em dias corridos. Inclui a espera externa; não mede só o tempo interno da SEPLAN.</p></div></div><p>{num(d.formal.dated)} processos com data de fechamento e {num(d.formal.undated)} terminais sem data, excluídos do cálculo.</p></section>}
        {(!section||section==="estoque"||section==="saidas")&&<section className="panel lp-queues" id="lp-queues">
          <div className="panel-heading"><div><h2>Situação operacional conciliada</h2><p>Apenas casos com evidência, sem conflito do IPM. Cobertura: {num(d.eligible)} de {num(d.total)} ({pct(d.eligible,d.total)}). Não representa toda a fila municipal.</p></div></div>
          <div>{(["Interna SEPLAN","Externa","Paralisado","Concluído","Encerrado"] as const).map((l,i)=>section==="saidas"&&i<3||section==="estoque"&&i>=3?null:<article key={l}><strong>{num((i<3?d.queues:d.exits)[l]??0)}</strong><span>{i===1?"Aguardando responsável externo":l}</span></article>)}</div>
          {d.formal.conflicts>0&&<p>{num(d.formal.conflicts)} registros com divergência de situação formal e data.</p>}
        </section>}
        <footer className="lp-scope">Indicadores de dezembro no ambiente local. O mapa por bairros usa a base territorial própria, disponível no menu.</footer>
      </>}
    </main>
    </div>
  </div>;
}
