import { useEffect, useMemo, useState } from "react";

type Metric = { label: string; value: string; note: string };
type Snapshot = {
  schema_version: number;
  source: { name: string; sha256: string; date_cut: string; unique_protocols: number };
  counts: Record<string, Record<string, number>>;
  duration_formal_by_open_year: Record<string, { n: number; median: number; mean: number; p90: number }>;
  limitations: Record<string, string>;
};
type Props = { scope: string };
const fmt = (n: number) => n.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const n = (obj: Record<string, number>, key: string) => obj[key] ?? 0;
const TERMINAL = ["Encerrado", "Arquivado", "Cancelado"];
const OPEN = ["Tramitando", "Em Análise", "Paralisado", "Aberto"];
const MONTHS = ["Jan", "Fev", "Mar", "Abr", "Mai", "Jun", "Jul", "Ago", "Set", "Out", "Nov", "Dez"];
const CONSTRUCTION = [
  "Alvará de Construção", "Habite-se", "Alvará de Regularização",
  "Alvará de Ampliação", "Alvará de Demolição"
];

function metric(label: string, value: number | string, note: string): Metric {
  return { label, value: typeof value === "number" ? fmt(value) : value, note };
}
function getStatus(c: Snapshot["counts"], year: string, status: string) {
  return n(c.status_by_year, year + "|" + status);
}
function totalStatus(c: Snapshot["counts"], status: string) {
  return getStatus(c, "2025", status) + getStatus(c, "2026", status);
}
function categories(c: Snapshot["counts"], year: string) {
  return Object.entries(c.category_by_year)
    .filter(([key]) => key.startsWith(year + "|"))
    .map(([key, value]) => ({ label: key.slice(5), value }));
}
function categoryStatus(c: Snapshot["counts"], year: string, category: string, status: string) {
  return n(c.category_status, year + "|" + category + "|" + status);
}

export function OfficialIndicatorsPanel({ scope }: Props) {
  const [data, setData] = useState<Snapshot | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [year, setYear] = useState("2026");
  const [subject, setSubject] = useState("");
  const [showDno, setShowDno] = useState(false);

  useEffect(() => {
    const ac = new AbortController();
    fetch("/api?action=indicadores-oficiais-v05", { signal: ac.signal, headers: { Accept: "application/json" } })
      .then(async r => { if (!r.ok) throw new Error("HTTP " + r.status); return await r.json() as Snapshot; })
      .then(d => { if (d.schema_version !== 2 || d.source.unique_protocols !== 8506) throw new Error("Contrato inválido"); setData(d); })
      .catch(e => { if (!(e instanceof DOMException && e.name === "AbortError")) setError("Snapshot de dezembro indisponível: indicadores históricos preservados, sem substituir por valores não verificados."); });
    return () => ac.abort();
  }, []);

  const list = useMemo(() => {
    if (!data) return [];
    return categories(data.counts, year)
      .filter(x => showDno || (x.label !== "Declaração de Não Oposição" && x.label !== "Diversos" && !x.label.toLowerCase().includes("pendência")))
      .filter(x => x.label.toLocaleLowerCase("pt-BR").includes(subject.toLocaleLowerCase("pt-BR")))
      .sort((a,b) => b.value - a.value || a.label.localeCompare(b.label,"pt-BR"));
  }, [data, year, subject, showDno]);

  if (error) return <section className="os-error" role="alert">{error}</section>;
  if (!data) return <section className="os-loading" aria-live="polite">Conferindo snapshot oficial de dezembro…</section>;

  const c = data.counts;
  const received26 = n(c.opened_year, "2026");
  const received25 = n(c.opened_year, "2025");
  const comparable25 = Object.entries(c.open_month_comp).filter(([m])=>m.startsWith("2025-")).reduce((s,[,v])=>s+v,0);
  const comparable26 = Object.entries(c.open_month_comp).filter(([m])=>m.startsWith("2026-")).reduce((s,[,v])=>s+v,0);
  const variation = comparable25 ? ((comparable26/comparable25-1)*100).toFixed(2).replace(".",",") : "—";
  const formallyClosedAll = totalStatus(c, "Encerrado");
  const closedThisYear = Object.entries(c.closed_month).filter(([m])=>m.startsWith("2026-")).reduce((s,[,v])=>s+v,0);
  const stock = OPEN.reduce((sum,s) => sum+totalStatus(c,s),0);
  const noMovement30 = Object.values(c.over30).reduce((sum,v)=>sum+v,0);
  const formalDuration = data.duration_formal_by_open_year["2026"];
  const complaints = n(c.category_by_year, "2026|Denúncia");
  const complaintClosed = categoryStatus(c,"2026","Denúncia","Encerrado");
  const permitDemand = CONSTRUCTION.reduce((sum,x)=>sum+n(c.category_by_year,"2026|"+x),0);

  const titles: Record<string, [string,string]> = {
    overview:["Visão executiva — IPM dezembro","Entradas, encerramentos formais e situação administrativa de todos os protocolos de 2025–2026."],
    received:["Protocolos recebidos","Comparativo de entradas e classificação semântica V04 com corte equivalente em 12/12."],
    outputs:["Encerramentos formais","Data e situação oficial do IPM, sem equiparar encerramento a emissão de documento ou conclusão técnica."],
    stock:["Carteira administrativa pendente","Fotografia de situações ainda não terminadas em 12/12/2026, sem inferir responsabilidade interna ou externa."],
    processes:["Assuntos e situações IPM","Cruzamento dos assuntos normalizados com as situações administrativas, para os protocolos 2025–2026."],
    indicators:["Auditoria dos 11 indicadores","Disponibilidade de cada métrica com evidências da V04 e restrições da fonte."],
    construction:["Solicitações de licenciamento","Entradas classificadas em cinco assuntos; não são alvarás efetivamente expedidos."],
    projects:["Carteira administrativa de projetos — dezembro","Carteira gerencial separada dos protocolos administrativos, sem data-base de execução comprovada."],
    kpi04:["KPI 04 — Tempo até encerramento formal","Medido desde a abertura até a baixa formal, para a coorte de protocolos abertos em 2026."],
    kpi05:["KPI 05 — Tempo sem movimentação","Contexto de inatividade administrativa. O atraso interno depende de dados não presentes na V04."],
    kpi06:["KPI 06 — Atendimento aos prazos","Não homologado: a base não contém regra oficial por procedimento nem suspensão de prazo verificável."],
    kpi07:["KPI 07 — Diligências","Não homologado para dezembro: o histórico de movimentações foi preservado de agosto."],
    kpi08:["KPI 08 — Fiscalizações realizadas","Não homologado: pedidos de fiscalização não comprovam ato ou vistoria executada."],
    kpi09:["KPI 09 — Denúncias","Entradas e situações formais estão verificadas; 'respondida' não é inferida de situação administrativa."],
    kpi11:["KPI 11 — Pendências por setor","Não homologado para dezembro: o setor atual não foi preservado na base consolidada V04."],
  };
  const [title, description] = titles[scope] || titles.overview;

  let cards: Metric[] = [
    metric("Entradas em 2026",received26,"Protocolos únicos · data da abertura"),
    metric("Baixas formais no ano de 2026",closedThisYear,"Pela data de encerramento, inclusive coortes anteriores"),
    metric("Estoque administrativo",stock,"Todos os protocolos 2025–2026 ainda não terminais"),
    metric("Assuntos",new Set(Object.keys(c.category_by_year).map(x=>x.slice(5))).size,"Taxonomia V04; DNO fora do ranking"),
  ];
  if (scope==="received") cards=[
    metric("2026 até 12/12",comparable26,"Entradas no período equivalente"),
    metric("2025 até 12/12",comparable25,"Mesmo recorte calendário"),
    metric("Variação anual","+"+variation+"%","Calculada sobre períodos equivalentes"),
    metric("Assuntos consolidados",54,"Fonte V04: categorias distintas"),
  ];
  if (scope==="outputs") cards=[
    metric("Encerramentos em 2026",closedThisYear,"Data de baixa: inclui processos iniciados em 2025"),
    metric("Coorte 2026 encerrada",getStatus(c,"2026","Encerrado"),"Status atual dos abertos em 2026"),
    metric("Coorte 2025 encerrada",getStatus(c,"2025","Encerrado"),"Status atual dos abertos em 2025"),
    metric("Total encerrado",formallyClosedAll,"Não representa atos técnicos expedidos"),
  ];
  if (scope==="stock") cards=[
    metric("Pendentes 2025+2026",stock,"Fotografia IPM · 12/12/2026"),
    metric("Tramitando",totalStatus(c,"Tramitando"),"Responsabilidade não identificada"),
    metric("Paralisados",totalStatus(c,"Paralisado"),"Situação administrativa"),
    metric("Sem movimentação >30 dias",noMovement30,"Inclui esperas externas, sem atribuir culpa"),
  ];
  if (scope==="kpi04") cards=[
    metric("Mediana",formalDuration.median+" dias","Abertos em 2026 que constam encerrados"),
    metric("Média",formalDuration.mean+" dias","Mesmo universo"),
    metric("P90",formalDuration.p90+" dias","Distribuição estatística, não meta"),
    metric("Protocolos elegíveis",formalDuration.n,"Encerrados formalmente da coorte de 2026"),
  ];
  if (scope==="kpi05") cards=[
    metric("Sem movimentação >30 dias",noMovement30,"Fotografia de todos os pendentes"),
    metric("Pendentes",stock,"Base de referência"),
    metric("Movimentação ≤30 dias",stock-noMovement30,"Não comprova atendimento dentro do prazo"),
    metric("Responsabilidade setorial","Indisponível","Setor e esperas não discriminados"),
  ];
  if (scope==="construction") cards=[
    metric("Solicitações em cinco assuntos",permitDemand,"Pedidos abertos em 2026"),
    metric("Alvará de construção",n(c.category_by_year,"2026|Alvará de Construção"),"Protocolos recebidos"),
    metric("Habite-se",n(c.category_by_year,"2026|Habite-se"),"Protocolos recebidos"),
    metric("Atos efetivamente emitidos","Não aferido","Falta documentação de emissão"),
  ];
  if (scope==="kpi09") cards=[
    metric("Denúncias registradas em 2026",complaints,"Categoria normalizada da V04"),
    metric("Formalmente encerradas",complaintClosed,"Coorte de denúncias abertas em 2026"),
    metric("Sem encerramento formal",complaints-complaintClosed,"Inclui outros status administrativos"),
    metric("Respostas efetivamente expedidas","Não aferido","Falta evidência do ato de resposta"),
  ];
  if (["kpi06","kpi07","kpi08","kpi11"].includes(scope)) cards=[
    metric("Classificação do indicador","Não homologado","Dados de dezembro insuficientes para o KPI"),
    metric("Protocolos na base",8506,"Fotografia oficial 2025–2026"),
    metric("Última extração","12/12/2026","Não é consulta em tempo real"),
    metric("Dados históricos","Preservados","Agosto continua consultável em histórico"),
  ];
  if (scope==="projects") cards=[
    metric("Registros na carteira",159,"Fonte Projetos SEPLAN Divulgação"),
    metric("Concluídos na planilha",24,"Conclusão declarada; não obra executada"),
    metric("Em andamento",27,"Situação da planilha"),
    metric("Previstos / em projeto",108,"Sem data de referência da carteira"),
  ];

  const showSubject = ["overview","received","processes","indicators","construction","kpi09"].includes(scope);
  const showMonthly = ["overview","received"].includes(scope);
  const showFormal = ["overview","outputs","kpi04"].includes(scope);
  const showStock = ["overview","stock","kpi05"].includes(scope);
  const showGate = ["indicators","kpi06","kpi07","kpi08","kpi11"].includes(scope);
  const maxMonthly = Math.max(1,...Object.values(c.open_month_comp));
  const statusYear = year==="2026"?received26:received25;

  return <div className="os-root">
    <header className="os-heading">
      <div><span>FONTE AUDITADA · IPM 12/12/2026 · V04</span><h1>{title}</h1><p>{description}</p></div>
      <div className="os-stamp">Série administrativa<br /><b>8.506 protocolos</b></div>
    </header>
    <div className="os-cards" aria-label="Indicadores atualizados de dezembro">
      {cards.map(x=><article key={x.label}><span>{x.label}</span><strong>{x.value}</strong><small>{x.note}</small></article>)}
    </div>
    <aside className="os-source-warning"><b>Escopos independentes.</b> Esta é a fotografia administrativa validada em 12/12/2026. O painel operacional de agosto permanece preservado abaixo, como histórico: não há equivalência automática entre status IPM, produtividade técnica, setor responsável ou atos emitidos.</aside>
    {showMonthly && <section className="os-panel">
      <h2>Entradas por mês · comparação 2025 × 2026</h2><p>Janeiro a novembro completos; dezembro considerado somente até o dia 12 nos dois anos.</p>
      <div className="os-monthly" role="img" aria-label="Entradas mensais comparadas entre 2025 e 2026">
        {MONTHS.map((m,i)=>{
          const mm=String(i+1).padStart(2,"0"),a=n(c.open_month_comp,"2025-"+mm),b=n(c.open_month_comp,"2026-"+mm);
          return <div className="os-month" key={mm}><div className="os-month-bars">
            <i title={m+" 2025: "+a} style={{height:(a/maxMonthly*100)+"%"}} />
            <i title={m+" 2026: "+b} style={{height:(b/maxMonthly*100)+"%"}} />
          </div><small>{m}</small><b>{fmt(b)}</b></div>;
        })}
      </div><div className="os-legend"><i />2025 <i />2026</div>
    </section>}
    {showFormal && <section className="os-panel">
      <h2>Encerramento formal — situação atual</h2><p>Somente a situação “Encerrado” e respectiva data de baixa. Arquivamentos e cancelamentos não são contabilizados como produção.</p>
      <div className="os-formal-grid">
        {Object.entries(data.duration_formal_by_open_year).map(([yr,dt])=><article key={yr}><b>Coorte de abertura {yr}</b><strong>{fmt(dt.n)} encerrados</strong><span>Mediana {fmt(dt.median)} dias · média {fmt(dt.mean)} dias · P90 {fmt(dt.p90)} dias</span></article>)}
      </div>
      <p>Em 2026 ocorreram <b>{fmt(closedThisYear)}</b> encerramentos formais por data, inclusive de processos abertos em 2025.</p>
    </section>}
    {showStock && <section className="os-panel">
      <h2>Situação real dos protocolos</h2><p>Distribuição na fotografia de dezembro, separada do conceito de fila interna e sem atribuição de responsabilidade.</p>
      <div className="os-scroll"><table><thead><tr><th>Situação IPM</th><th>2025</th><th>2026</th><th>Total</th></tr></thead><tbody>
        {[...OPEN,...TERMINAL].map(s=><tr key={s}><td>{s}</td><td>{fmt(getStatus(c,"2025",s))}</td><td>{fmt(getStatus(c,"2026",s))}</td><td><b>{fmt(totalStatus(c,s))}</b></td></tr>)}
        </tbody><tfoot><tr><th>Total</th><th>{fmt(received25)}</th><th>{fmt(received26)}</th><th>{fmt(received25+received26)}</th></tr></tfoot></table></div>
      <p>Sem movimentação há mais de 30 dias: {fmt(noMovement30)} dos {fmt(stock)} pendentes; não classificar como atraso da SEPLAN sem identificar setor, suspensão e esperas externas.</p>
    </section>}
    {showSubject && <section className="os-panel">
      <div className="os-panel-heading"><div><h2>{scope==="construction"?"Solicitações por tipo":"Assuntos normalizados e situação oficial"}</h2><p>Classificação final V04. Frequência sempre por protocolo único.</p></div>
        <div className="os-selectors"><select aria-label="Ano da tabela" value={year} onChange={e=>setYear(e.target.value)}><option value="2026">2026</option><option value="2025">2025</option></select>
        <input aria-label="Pesquisar assunto" placeholder="Pesquisar assunto" value={subject} onChange={e=>setSubject(e.target.value)} /></div>
      </div>
      {scope==="construction" && <p>As cinco categorias escolhidas somam {fmt(permitDemand)} pedidos em 2026; não contam atos expedidos, área construída nem alvarás aprovados.</p>}
      <div className="os-switch"><label><input type="checkbox" checked={showDno} onChange={e=>setShowDno(e.target.checked)}/> Incluir declaração de não oposição, Diversos e pendências</label></div>
      <div className="os-scroll os-table-overflow"><table><thead><tr><th>Assunto</th><th>Total</th><th>Encerrado</th><th>Tramitando</th><th>Demais situações</th></tr></thead><tbody>
        {(scope==="construction"?list.filter(x=>CONSTRUCTION.includes(x.label)):list).map(item=>{
          const ended=categoryStatus(c,year,item.label,"Encerrado");
          const processing=categoryStatus(c,year,item.label,"Tramitando");
          return <tr key={item.label}><td>{item.label}</td><td><b>{fmt(item.value)}</b></td><td>{fmt(ended)}</td><td>{fmt(processing)}</td><td>{fmt(item.value-ended-processing)}</td></tr>;
        })}
      </tbody></table></div><p>{fmt(statusYear)} protocolos abertos em {year}; DNO permanece nos totais da base, fora do ranking por opção de apresentação.</p>
    </section>}
    {showGate && <section className="os-panel">
      <h2>Disponibilidade real dos indicadores</h2>
      <div className="os-scroll"><table><thead><tr><th>Indicador</th><th>Condição em dezembro</th><th>Regra de publicação</th></tr></thead><tbody>
        {[
          ["KPI01 · Recebidos","VALIDADO","Data de abertura IPM"],
          ["KPI02 · Conclusões","PARCIAL","Somente encerramentos formais; não atos técnicos"],
          ["KPI03 · Estoque","VALIDADO COM RESSALVA","Situação administrativa, sem responsabilidade"],
          ["KPI04 · Tempo","PARCIAL","Abertura até encerramento formal"],
          ["KPI05 · Sem movimento","PARCIAL","Inatividade total, sem identificar atraso interno"],
          ["KPI06 · Prazo/SLA","NÃO HOMOLOGADO","Falta regra e suspensão de prazo"],
          ["KPI07 · Diligências","NÃO HOMOLOGADO","Sem histórico completo dezembro"],
          ["KPI08 · Fiscalizações realizadas","NÃO HOMOLOGADO","Sem prova do ato de vistoria"],
          ["KPI09 · Denúncias","PARCIAL","Entradas/situação, sem confirmação de resposta"],
          ["KPI10 · Projetos","BASE COMPLEMENTAR","159 registros; sem data-base da carteira"],
          ["KPI11 · Setor/gargalo","NÃO HOMOLOGADO","Ausência de setor na V04"]
        ].map(([a,b,cc])=><tr key={a}><td>{a}</td><td><b>{b}</b></td><td>{cc}</td></tr>)}
      </tbody></table></div>
    </section>}
    {scope==="projects" && <section className="os-panel"><h2>Carteira de 159 registros</h2><p>Estes dados já estão na seção independente <a href="#/retrospectiva-2026">Retrospectiva 2026</a>. São 66 projetos civis, 93 de pavimentação, com 43,71 km de extensões informadas. A planilha não comprova conclusão de obra em 2026.</p></section>}
    {["kpi06","kpi07","kpi08","kpi11"].includes(scope) && <div className="os-unavailable">Não será exibido percentual, quantidade de atos ou ranking de setor sem evidência verificável. O dado do painel operacional de agosto está acessível no bloco de histórico, com a respectiva data de referência.</div>}
    <footer className="os-footnote">Fonte: SEPLANBI_BASE_COMPLETA_ATUALIZADA_12122026_V04.xlsx · corte 12/12/2026 · 8.506 protocolos de 2025–2026, sem duplicidades. Nenhuma observação, nome ou CPF/CNPJ foi publicado neste módulo.</footer>
  </div>;
}
