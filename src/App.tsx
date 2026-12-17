import { useEffect, useMemo, useState } from "react";
import { fetchDashboard, fetchExtendedIndicator } from "./api";
import { AdminDescriptions } from "./components/AdminDescriptions";
import { BiPanel } from "./components/BiPanel";
import { DashboardShell } from "./components/DashboardShell";
import { DrilldownTable } from "./components/DrilldownTable";
import { FilterBar } from "./components/FilterBar";
import { Header } from "./components/Header";
import { IndicatorCoverage } from "./components/IndicatorCoverage";
import { IndicatorDetail } from "./components/IndicatorDetail";
import { KpiCard } from "./components/KpiCard";
import { IPMUpdatePage } from "./components/IPMUpdatePage";
import { OfficialIndicatorsPanel } from "./components/OfficialIndicatorsPanel";
import { MonthlyFlowBarChart } from "./components/MonthlyFlowBarChart";
import { useDashboardContent } from "./content/DashboardContentContext";
import { formatDays, formatNumber, formatPercent, monthLabel } from "./format";
import type { DashboardData, DashboardFilters, DetailId, PageId } from "./types";
import { drillBreadcrumb } from "./analytics";

const INITIAL_FILTERS: DashboardFilters = {
  from: "",
  to: "",
  year: "",
  month: "",
  macro: "",
  category: "",
  status: "",
  owner: "",
  sector: "",
  outputType: "",
  ageBand: "",
  q: "",
  threshold: "30",
  recordset: "all",
  offset: 0,
  limit: 50,
};

function comparisonLabel(value: number | null | undefined, subject: string) {
  if (value == null) return `${subject}: sem comparação`;
  const direction = value > 0 ? "↑" : value < 0 ? "↓" : "→";
  return `${direction} ${formatPercent(Math.abs(value))} vs. período anterior`;
}

interface AppProps {
  adminAuthorized?: boolean;
}

export default function App({ adminAuthorized = false }: AppProps) {
  const { copy } = useDashboardContent();
  const [page, setPage] = useState<PageId>("overview");
  const [selectedDetail, setSelectedDetail] = useState<DetailId>("all");
  const [menuOpen, setMenuOpen] = useState(false);
  const [filters, setFilters] = useState<DashboardFilters>(INITIAL_FILTERS);
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reloadKey, setReloadKey] = useState(0);
  const [turnaroundTrend, setTurnaroundTrend] = useState<Array<{ label: string; value: number | null }>>([]);

  useEffect(() => {
    const allowed: PageId[] = ["overview", "received", "outputs", "stock", "processes", "indicators", "ipm-update", "admin"];
    const syncHash = () => {
      const candidate = window.location.hash.replace(/^#\/?/, "") as PageId;
      if (!allowed.includes(candidate)) return;
      if ((candidate === "admin" || candidate === "ipm-update") && !adminAuthorized) return;
      setPage(candidate);
    };
    syncHash();
    window.addEventListener("hashchange", syncHash);
    return () => window.removeEventListener("hashchange", syncHash);
  }, [adminAuthorized]);

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    fetchDashboard(filters, controller.signal)
      .then((result) => {
        setData(result);
        if (!filters.from && !filters.to) {
          setFilters((current) => ({
            ...current,
            from: result.meta.period.from,
            to: result.meta.period.to,
          }));
        }
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setError(reason instanceof Error ? reason.message : "Não foi possível carregar o painel.");
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [filters, reloadKey]);

  useEffect(() => {
    if (!filters.from || !filters.to) {
      setTurnaroundTrend([]);
      return;
    }

    const controller = new AbortController();
    setTurnaroundTrend([]);
    fetchExtendedIndicator({
      kpi: 4,
      from: filters.from,
      to: filters.to,
      year: filters.year || undefined,
      month: filters.month || undefined,
      macro: filters.macro || undefined,
      category: filters.category || undefined,
      status: filters.status || undefined,
      sector: filters.sector || undefined,
      q: filters.q || undefined,
      limit: 1,
      offset: 0,
    }, controller.signal)
      .then((result) => {
        const monthly = result.comparison?.monthly ?? [];
        const fallbackYear = filters.year || filters.from.slice(0, 4);
        setTurnaroundTrend(monthly.map((item) => ({
          label: monthLabel(`${fallbackYear}-${String(item.month).padStart(2, "0")}`),
          value: typeof item.current === "number" ? item.current : null,
        })));
      })
      .catch((reason: unknown) => {
        if (reason instanceof DOMException && reason.name === "AbortError") return;
        setTurnaroundTrend([]);
      });
    return () => controller.abort();
  }, [filters.from, filters.to, filters.year, filters.month, filters.macro, filters.category, filters.status, filters.sector, filters.q]);

  const seasonality = useMemo(() => {
    const flow = data?.charts.flow ?? [];
    if (!flow.length) return null;
    const peakIn = flow.reduce((best, item) => item.received > best.received ? item : best);
    const valleyIn = flow.reduce((best, item) => item.received < best.received ? item : best);
    const peakOut = flow.reduce((best, item) => item.concluded > best.concluded ? item : best);
    return { peakIn, valleyIn, peakOut };
  }, [data]);

  const kpiTrends = useMemo(() => {
    if (!data) return null;
    const flow = data.charts.flow;
    const received = flow.map((item) => ({ label: monthLabel(item.month), value: item.received }));
    const concluded = flow.map((item) => ({ label: monthLabel(item.month), value: item.concluded }));
    const balance = flow.map((item) => ({ label: monthLabel(item.month), value: item.received - item.concluded }));

    const isCurrentCut = data.meta.period.to === data.meta.source_updated_at.slice(0, 10);
    const canReconstructStock = isCurrentCut && !filters.status && !filters.owner && !filters.sector;
    const stock = canReconstructStock
      ? (() => {
          let running = data.metrics.stock;
          const points = new Array<{ label: string; value: number }>(flow.length);
          for (let index = flow.length - 1; index >= 0; index -= 1) {
            const item = flow[index]!;
            points[index] = { label: monthLabel(item.month), value: running };
            running -= item.received - item.concluded;
          }
          return points;
        })()
      : [];

    return { received, concluded, balance, stock };
  }, [data, filters.status, filters.owner, filters.sector]);

  const navigate = (nextPage: PageId) => {
    if ((nextPage === "admin" || nextPage === "ipm-update") && !adminAuthorized) return;
    setPage(nextPage);
    window.history.pushState(null, "", `#/${nextPage}`);
    if (nextPage === "overview" || nextPage === "processes") {
      setSelectedDetail("all");
      setFilters((current) => ({ ...current, recordset: "all", offset: 0 }));
    }
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const metrics = data?.metrics;
  const comparison = data?.management.comparison;
  const processCopy = copy.processes.details[selectedDetail];
  const periodLabel = data ? `${data.meta.period.from} a ${data.meta.period.to}` : "Período selecionado";

  return (
    <DashboardShell
      page={page}
      onNavigate={navigate}
      menuOpen={menuOpen}
      onMenuClose={() => setMenuOpen(false)}
      adminAuthorized={adminAuthorized}
      beforeContent={<Header sourceDate={data?.meta.source_updated_at} scopeRows={data?.meta.scope_rows} onMenu={() => setMenuOpen(true)} />}
      afterContent={loading && data ? <div className="refresh-strip" aria-label="Atualizando dados"><i /></div> : null}
    >
      {page !== "admin" && page !== "ipm-update" ? <OfficialIndicatorsPanel scope={page} /> : null}
      <details open className="os-historical" hidden={page === "admin" || page === "ipm-update"}>
        <summary>Consultar indicadores operacionais históricos (agosto/2026)</summary>
        <p className="os-historical-note">Fonte anterior: 28/08/2026. A série abaixo é histórica e não deve ser confundida com o novo snapshot administrativo de 12/12/2026.</p>
      {page !== "admin" && page !== "ipm-update" && page !== "indicators" ? (
        <FilterBar
          filters={filters}
          options={data?.options}
          loading={loading}
          onApply={(next) => setFilters({ ...next, recordset: page === "overview" ? "all" : next.recordset, offset: 0 })}
        />
      ) : null}

      {error ? (
        <section className="error-panel" role="alert">
          <div><span>Falha de conexão</span><strong>Os dados não puderam ser atualizados.</strong><p>{error}</p></div>
          <button className="primary-button" onClick={() => setReloadKey((key) => key + 1)}>Tentar novamente</button>
        </section>
      ) : null}

      {!data && loading ? (
        <section className="loading-screen" aria-live="polite">
          <span className="loading-mark" />
          <div><strong>Preparando a visão executiva</strong><p>Aplicando os filtros aos dados validados…</p></div>
        </section>
      ) : null}

      {data && page === "overview" ? (
        <>
          <section className="page-hero overview-hero overview-hero-clean">
            <div>
              <span className="eyebrow">{copy.overview.eyebrow}</span>
              <h1>{copy.overview.title}</h1>
              <p>{copy.overview.description}</p>
            </div>
          </section>

          {metrics ? (
            <section className="kpi-grid executive-kpi-grid" aria-label="Indicadores principais">
              <KpiCard
                icon="↗"
                eyebrow={copy.overview.cards.received.eyebrow}
                value={formatNumber(metrics.received)}
                description={copy.overview.cards.received.description}
                detail={periodLabel}
                tone="blue"
                trend={comparisonLabel(comparison?.received_change_percent, copy.overview.cards.received.trendSubject)}
                series={kpiTrends?.received}
                tooltip={{
                  what: copy.overview.cards.received.description,
                  interpret: "Mostra o volume de novas demandas que chegaram à SEPLAN.",
                  period: periodLabel,
                }}
                onClick={() => navigate("received")}
              />
              <KpiCard
                icon="✓"
                eyebrow={copy.overview.cards.outputs.eyebrow}
                value={formatNumber(metrics.concluded)}
                description={copy.overview.cards.outputs.description}
                detail={copy.overview.cards.outputs.detail}
                tone="green"
                trend={comparisonLabel(comparison?.cohort_concluded_change_percent, copy.overview.cards.outputs.trendSubject)}
                series={kpiTrends?.concluded}
                tooltip={{
                  what: copy.overview.cards.outputs.description,
                  interpret: "Compare este volume com os recebidos para entender se a equipe está absorvendo a demanda.",
                  period: periodLabel,
                }}
                onClick={() => navigate("outputs")}
              />
              <KpiCard
                icon="⇄"
                eyebrow={copy.overview.cards.balance.eyebrow}
                value={`${metrics.period_balance > 0 ? "+" : ""}${formatNumber(metrics.period_balance)}`}
                description={copy.overview.cards.balance.description}
                detail={`${formatNumber(metrics.received)} recebidos · ${formatNumber(metrics.concluded)} finalizados`}
                tone={metrics.period_balance > 0 ? "orange" : "green"}
                series={kpiTrends?.balance}
                tooltip={{
                  what: copy.overview.cards.balance.description,
                  interpret: metrics.period_balance > 0 ? "Saldo positivo indica pressão de crescimento sobre a fila." : "Saldo neutro ou negativo indica que as finalizações acompanharam ou superaram as entradas.",
                  period: periodLabel,
                }}
                onClick={() => navigate("outputs")}
              />
              <KpiCard
                icon="▤"
                eyebrow={copy.overview.cards.stock.eyebrow}
                value={formatNumber(metrics.stock)}
                description={copy.overview.cards.stock.description}
                detail={`${formatNumber(metrics.internal_queue)} internos · ${formatNumber(metrics.external_wait)} externos`}
                tone="orange"
                series={kpiTrends?.stock}
                tooltip={{
                  what: copy.overview.cards.stock.description,
                  interpret: "Mostra o volume que ainda depende de alguma etapa para sair da carteira de atendimento.",
                  period: `Posição em ${data.meta.period.to}`,
                }}
                onClick={() => navigate("stock")}
              />
              <KpiCard
                icon="◷"
                eyebrow={copy.overview.cards.time.eyebrow}
                value={formatDays(metrics.turnaround.median_days)}
                description={copy.overview.cards.time.description}
                detail={`${copy.overview.cards.time.detailPrefix} ${formatDays(metrics.turnaround.mean_days)} · ${copy.overview.cards.time.detailP90} ${formatDays(metrics.turnaround.p90_days)}`}
                tone="purple"
                series={turnaroundTrend}
                tooltip={{
                  what: copy.overview.cards.time.description,
                  interpret: "A mediana representa o tempo típico das finalizações, reduzindo o efeito de casos extremos.",
                  period: periodLabel,
                }}
                onClick={() => window.location.hash = "#/kpi04"}
              />
            </section>
          ) : null}

          <section className="overview-primary-analysis executive-flow-only">
            <article className="panel flow-panel overview-flow-panel">
              <div className="panel-heading">
                <div>
                  <span className="eyebrow">{copy.overview.flow.eyebrow}</span>
                  <h2>{copy.overview.flow.title}</h2>
                  <p>{copy.overview.flow.description}</p>
                </div>
                <span className="panel-chip">{copy.overview.flow.chip}</span>
              </div>
              <MonthlyFlowBarChart data={data.charts.flow} />
            </article>
          </section>

          <section className="overview-support-grid overview-support-compact">
            <aside className="panel seasonality-panel">
              <span className="eyebrow">{copy.overview.signals.eyebrow}</span>
              <h2>{copy.overview.signals.title}</h2>
              {seasonality ? (
                <div className="seasonality-signals">
                  <div><i className="signal-blue" /><span><small>{copy.overview.signals.peakIn}</small><strong>{monthLabel(seasonality.peakIn.month)}</strong><p>{formatNumber(seasonality.peakIn.received)} protocolos</p></span></div>
                  <div><i className="signal-green" /><span><small>{copy.overview.signals.peakOut}</small><strong>{monthLabel(seasonality.peakOut.month)}</strong><p>{formatNumber(seasonality.peakOut.concluded)} finalizações</p></span></div>
                  <div><i className="signal-slate" /><span><small>{copy.overview.signals.valleyIn}</small><strong>{monthLabel(seasonality.valleyIn.month)}</strong><p>{formatNumber(seasonality.valleyIn.received)} protocolos</p></span></div>
                </div>
              ) : <p>{copy.overview.signals.empty}</p>}
              <div className="management-note"><strong>{copy.overview.signals.howToTitle}</strong><p>{copy.overview.signals.howToText}</p></div>
            </aside>
          </section>
        </>
      ) : null}

      {data && page === "processes" ? (
        <section className="process-page">
          <nav className="drill-breadcrumb" aria-label="Caminho do detalhamento">
            {drillBreadcrumb(selectedDetail, filters).map((item, index) => <span key={`${item}-${index}`}>{item}</span>)}
          </nav>
          <div className="page-hero simple-hero">
            <div><span className="eyebrow">{processCopy.eyebrow}</span><h1>{processCopy.title}</h1><p>{processCopy.description}</p></div>
            <div className="recordset-label"><small>{copy.processes.recordsetLabel}</small><strong>{data.records.recordset === "all" ? copy.processes.allLabel : data.records.recordset}</strong></div>
          </div>
          <IndicatorDetail data={data} detail={selectedDetail} />
          <DrilldownTable
            records={data.records}
            onPage={(offset) => setFilters((current) => ({ ...current, offset }))}
            onProtocol={(protocol) => setFilters((current) => ({ ...current, q: protocol, offset: 0 }))}
          />
        </section>
      ) : null}

      {data && page === "received" ? <BiPanel indicator="received" filters={filters} onFilters={(next) => setFilters({ ...next, recordset: "all", offset: 0 })} /> : null}
      {data && page === "outputs" ? <BiPanel indicator="outputs" filters={filters} onFilters={(next) => setFilters({ ...next, recordset: "all", offset: 0 })} /> : null}
      {data && page === "stock" ? <BiPanel indicator="stock" filters={filters} onFilters={(next) => setFilters({ ...next, recordset: "all", offset: 0 })} /> : null}

      {data && page === "indicators" ? <IndicatorCoverage items={data.indicator_coverage} /> : null}
      </details>

      {page === "ipm-update" && adminAuthorized ? <IPMUpdatePage /> : null}

      {page === "admin" && adminAuthorized ? <AdminDescriptions /> : null}
    </DashboardShell>
  );
}
