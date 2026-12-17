import { useEffect, useMemo, useState } from "react";

type Status = { situacao: string; ano_2025: number; ano_2026: number };
type Assunto = { assunto: string; ano_2025: number; ano_2026: number; ranking: boolean };
type Mes = { mes: string; ano_2025: number; ano_2026: number };
type Projeto = { registro: string; denominacao: string; grupo_origem: string; familia: string; situacao_fonte: string; extensao_informada_m: number | null };
type Retrospectiva = {
  schema_version: number;
  fonte: { ultima_abertura_referenciada: string; projetos_data_referencia: string | null; protocolo_recorte: string };
  protocolos: {
    total: number; assuntos_distintos: number; pendencias_classificacao: number;
    anos_completos: Record<string, number>;
    periodos_comparaveis_ate_12_dezembro: Record<string, number>;
    crescimento_comparavel_percentual: number;
    assuntos: Assunto[]; situacoes_ipm: Status[]; entrada_mensal: Mes[];
    licenciamento_cinco: { solicitacoes_2026: number };
  };
  projetos: {
    total: number; por_situacao: { situacao: string; quantidade: number; extensao_cadastrada_m: number }[];
    por_familia: { familia: string; quantidade: number }[];
    registros: Projeto[]; extensao_informada_total_m: number;
    pavimentacoes_sem_extensao: number;
  };
  limites: string[];
};

const num = (v: number) => v.toLocaleString("pt-BR", { maximumFractionDigits: 2 });
const kms = (v: number) => (v / 1000).toLocaleString("pt-BR", { minimumFractionDigits: 2, maximumFractionDigits: 2 }) + " km";
const MONTHS = ["Jan","Fev","Mar","Abr","Mai","Jun","Jul","Ago","Set","Out","Nov","Dez"];

export function Retrospectiva2026Panel() {
  const [data, setData] = useState<Retrospectiva | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [projectSearch, setProjectSearch] = useState("");
  const [projectStatus, setProjectStatus] = useState("");
  const [family, setFamily] = useState("");
  const [subjectSearch, setSubjectSearch] = useState("");
  const [showExcluded, setShowExcluded] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    fetch("/api?action=retrospectiva-2026", { signal: controller.signal, headers: { Accept: "application/json" } })
      .then(async response => {
        if (!response.ok) throw new Error("API " + response.status);
        return await response.json() as Retrospectiva;
      }).then(result => {
        if (result.schema_version !== 1) throw new Error("Versão do dataset não suportada");
        setData(result);
      }).catch(e => {
        if (e instanceof DOMException && e.name === "AbortError") return;
        setError("A série de retrospectiva não pôde ser carregada. Os demais indicadores não foram afetados.");
      });
    return () => controller.abort();
  }, []);

  const subjects = useMemo(() => {
    if (!data) return [];
    return data.protocolos.assuntos
      .filter(item => showExcluded || item.ranking)
      .filter(item => item.assunto.toLocaleLowerCase("pt-BR").includes(subjectSearch.toLocaleLowerCase("pt-BR")))
      .sort((a, b) => b.ano_2026 - a.ano_2026 || a.assunto.localeCompare(b.assunto, "pt-BR"));
  }, [data, subjectSearch, showExcluded]);

  const projects = useMemo(() => {
    if (!data) return [];
    const s = projectSearch.toLocaleLowerCase("pt-BR");
    return data.projetos.registros.filter(p =>
      (!projectStatus || p.situacao_fonte === projectStatus) &&
      (!family || p.familia === family) &&
      (!s || (p.denominacao + " " + p.grupo_origem).toLocaleLowerCase("pt-BR").includes(s))
    );
  }, [data, projectSearch, projectStatus, family]);

  if (error) return <section className="retro-panel" role="alert">{error}</section>;
  if (!data) return <section className="retro-panel" aria-live="polite">Carregando a retrospectiva…</section>;

  const p = data.protocolos, q = data.projetos;
  const top = [...p.assuntos].filter(x => x.ranking).sort((a, b) => b.ano_2026 - a.ano_2026).slice(0, 10);
  const topMax = Math.max(1, ...top.map(x => x.ano_2026));
  const monthMax = Math.max(1, ...p.entrada_mensal.flatMap(x => [x.ano_2025, x.ano_2026]));
  const filteredKm = projects.reduce((sum, x) => sum + (x.extensao_informada_m ?? 0), 0);

  return <div className="retro-wrap">
    <header className="retro-hero">
      <span className="retro-overline">SEPLAN ITAPOÁ · SÉRIE ANALÍTICA INDEPENDENTE</span>
      <h1>Retrospectiva 2026</h1>
      <p>Protocolos por assunto, situações oficiais do IPM e carteira de projetos. Extração de protocolos até 12/12/2026.</p>
      <div className="retro-hero-meta">
        <span>IPM V03 · Classificação V02</span>
        <span>Carteira de projetos sem data-base</span>
        <span>Sem alteração nos KPI operacionais</span>
      </div>
    </header>

    <section className="retro-kpis" aria-label="Indicadores de síntese">
      <article><small>Protocolos abertos em 2026</small><strong>{num(p.anos_completos["2026"])}</strong><span>+{num(p.crescimento_comparavel_percentual)}% ante 2025 no mesmo recorte</span></article>
      <article><small>Assuntos consolidados</small><strong>{num(p.assuntos_distintos)}</strong><span>{num(p.pendencias_classificacao)} protocolos sem identificação suficiente</span></article>
      <article><small>Pedidos de licenciamento</small><strong>{num(p.licenciamento_cinco.solicitacoes_2026)}</strong><span>Cinco categorias principais · entradas</span></article>
      <article><small>Projetos na carteira</small><strong>{num(q.total)}</strong><span>66 civis · 93 pavimentação</span></article>
    </section>

    <section className="retro-panel">
      <div className="retro-heading"><div><h2>Entradas mensais | 2025 × 2026</h2>
        <p>Até 12 de dezembro de cada ano. Dezembro parcial, períodos equivalentes.</p></div>
        <div className="retro-legend"><span className="retro-dot retro-dot-25" />2025 <span className="retro-dot retro-dot-26" />2026</div>
      </div>
      <div className="retro-months" role="img" aria-label="Comparação mensal dos protocolos recebidos em 2025 e 2026">
        {p.entrada_mensal.map((m, i) => <div className="retro-month" key={m.mes}>
          <div className="retro-month-bars">
            <div className="retro-b-25" title={MONTHS[i]+ " 2025: " + num(m.ano_2025)} style={{ height: (m.ano_2025/monthMax*100)+"%" }} />
            <div className="retro-b-26" title={MONTHS[i]+ " 2026: " + num(m.ano_2026)} style={{ height: (m.ano_2026/monthMax*100)+"%" }} />
          </div>
          <b>{MONTHS[i]}</b><small>{num(m.ano_2026)}</small>
        </div>)}
      </div>
      <p className="retro-note">2025: {num(p.periodos_comparaveis_ate_12_dezembro["2025"])} · 2026: {num(p.periodos_comparaveis_ate_12_dezembro["2026"])} protocolos no período equivalente.</p>
    </section>

    <div className="retro-two">
      <section className="retro-panel">
        <h2>Dez assuntos mais demandados</h2>
        <p>Frequência de entradas em 2026; DNO e categorias residuais fora do ranking.</p>
        <div className="retro-bars">
          {top.map(item => <div className="retro-bar" key={item.assunto}>
            <div><span>{item.assunto}</span><strong>{num(item.ano_2026)}</strong></div>
            <div className="retro-track"><i style={{ width: (100*item.ano_2026/topMax)+"%" }} /></div>
            <small>2025: {num(item.ano_2025)} · 2026: {num(item.ano_2026)}</small>
          </div>)}
        </div>
      </section>
      <section className="retro-panel">
        <h2>Situação oficial IPM</h2>
        <p>Fotografia administrativa da extração, não equivale a conclusão técnica ou emissão de alvará.</p>
        <div className="retro-scroll"><table><thead><tr><th>Situação</th><th>2025</th><th>2026</th></tr></thead>
          <tbody>{p.situacoes_ipm.map(row => <tr key={row.situacao}><td>{row.situacao}</td><td>{num(row.ano_2025)}</td><td>{num(row.ano_2026)}</td></tr>)}</tbody>
          <tfoot><tr><th>Total</th><th>{num(p.anos_completos["2025"])}</th><th>{num(p.anos_completos["2026"])}</th></tr></tfoot>
        </table></div>
        <p className="retro-note">2025 está completo nessa tabela; 2026 é parcial. Não comparar percentuais de encerramento como produtividade.</p>
      </section>
    </div>

    <section className="retro-panel">
      <div className="retro-heading"><div><h2>Todos os assuntos | 2025 × 2026</h2>
        <p>Contagens por protocolo distinto, com classificação normalizada e mesmo corte de 12/12.</p></div>
        <label className="retro-toggle"><input type="checkbox" checked={showExcluded} onChange={e => setShowExcluded(e.target.checked)} /> Mostrar DNO e residuais</label>
      </div>
      <input className="retro-input" aria-label="Pesquisar assunto" placeholder="Filtrar assunto..." value={subjectSearch} onChange={e => setSubjectSearch(e.target.value)} />
      <div className="retro-scroll retro-tablelimit"><table><thead><tr><th>Assunto final</th><th>2025</th><th>2026</th><th>Diferença</th></tr></thead>
        <tbody>{subjects.map(item => <tr key={item.assunto}><td>{item.assunto}</td><td>{num(item.ano_2025)}</td><td><b>{num(item.ano_2026)}</b></td><td>{item.ano_2026-item.ano_2025>0?"+":""}{num(item.ano_2026-item.ano_2025)}</td></tr>)}</tbody>
      </table></div>
      <p className="retro-note">{num(subjects.length)} categorias exibidas de {num(p.assuntos_distintos)}. Os excluídos permanecem no total de protocolos.</p>
    </section>

    <section className="retro-panel">
      <div className="retro-heading"><div><h2>Projetos civis e pavimentação</h2>
        <p>{num(q.total)} registros informados pela SEPLAN, sem data-base verificável de execução.</p></div>
        <div className="retro-km"><strong>{kms(q.extensao_informada_total_m)}</strong><small>extensões cadastradas</small></div>
      </div>
      <div className="retro-status-grid">
        {q.por_situacao.map(s => <div key={s.situacao}><small>{s.situacao}</small><strong>{num(s.quantidade)}</strong><span>{kms(s.extensao_cadastrada_m)} informados</span></div>)}
      </div>
      <div className="retro-filters">
        <input aria-label="Pesquisar projeto ou via" placeholder="Pesquisar projeto ou via..." value={projectSearch} onChange={e => setProjectSearch(e.target.value)} />
        <select aria-label="Filtrar situação do projeto" value={projectStatus} onChange={e => setProjectStatus(e.target.value)}>
          <option value="">Todas as situações</option>
          {q.por_situacao.map(s => <option key={s.situacao} value={s.situacao}>{s.situacao}</option>)}
        </select>
        <select aria-label="Filtrar tipo de projeto" value={family} onChange={e => setFamily(e.target.value)}>
          <option value="">Todos os tipos</option>
          {q.por_familia.map(s => <option key={s.familia} value={s.familia}>{s.familia}</option>)}
        </select>
      </div>
      <div className="retro-scroll retro-tablelimit"><table><thead><tr><th>Projeto ou trecho</th><th>Tipo</th><th>Situação informada</th><th>Extensão</th></tr></thead>
        <tbody>{projects.map(item => <tr key={item.registro}><td>{item.denominacao}</td><td>{item.familia}</td><td>{item.situacao_fonte}</td><td>{item.extensao_informada_m==null?"Não informada":num(item.extensao_informada_m)+" m"}</td></tr>)}</tbody>
      </table></div>
      <p className="retro-note">{num(projects.length)} de {num(q.total)} registros · {kms(filteredKm)} com extensão informada nos filtros · 31 pavimentações sem extensão na fonte integral.</p>
    </section>

    <footer className="retro-disclaimer">
      <strong>Leitura correta dos indicadores.</strong>
      <p>Estes números descrevem entradas do IPM e registros de uma carteira de projetos. Nenhuma metragem pode ser interpretada como pavimentação executada; fase declarada não comprova obra concluída. Os status e categorias desta série não substituem a semântica operacional do SEPLANBI.</p>
      <p>Fontes: classificação V02 / base V03 e Projetos SEPLAN Divulgação. Corte de protocolos: 12/12/2026. Projetos: data de referência não informada.</p>
    </footer>
  </div>;
}
