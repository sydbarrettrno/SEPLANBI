import { expect, test } from "@playwright/test";

test("API pública V05: reconcilia universos e não expõe dados pessoais", async ({ request }) => {
  const r = await request.get("/api?action=indicadores-oficiais-v05");
  expect(r.status()).toBe(200);
  const d = await r.json();
  expect(d.schema_version).toBe(2);
  expect(d.source.unique_protocols).toBe(8506);
  expect(d.source.date_cut).toBe("2026-12-12");
  expect(d.counts.opened_year).toEqual({ "2025": 4165, "2026": 4341 });
  expect(Object.values(d.counts.status_by_year).reduce((a: number,b: any)=>a+Number(b),0)).toBe(8506);
  const serialized = JSON.stringify(d);
  expect(serialized).not.toContain("Requerente - CPF/CNPJ");
  expect(serialized).not.toContain("Observação Abertura");
  expect(serialized).not.toContain("NomeRequerente");
});

test("Todas as abas de indicadores exibem fonte de dezembro e histórico fechado", async ({ page }) => {
  for (const route of ["overview","received","outputs","stock","processes","indicators",
                       "construction","projects","kpi04","kpi05","kpi06","kpi07","kpi08","kpi09","kpi11"]) {
    await page.goto("/#/"+route);
    await expect(page.locator(".os-root h1")).toBeVisible();
    await expect(page.locator(".os-source-warning")).toContainText("12/12/2026");
    await expect(page.locator(".os-cards article")).toHaveCount(4);
    const history = page.locator("details.os-historical");
    await expect(history).toHaveCount(1);
    await expect(history).not.toHaveAttribute("open", "");
  }
});

test("Análise de assuntos por coorte mantém soma e DNO fora do ranking", async ({ page }) => {
  await page.goto("/#/received");
  await expect(page.locator(".os-root h1")).toBeVisible();
  await expect(page.getByText("4.341").first()).toBeVisible();
  const table = page.locator(".os-table-overflow");
  await expect(table.getByText("Alvará de Construção")).toBeVisible();
  await expect(table.getByText("Declaração de Não Oposição")).toHaveCount(0);
  await page.getByRole("checkbox", { name: "Incluir declaração de não oposição" }).check();
  await expect(table.getByText("Declaração de Não Oposição")).toBeVisible();
  await page.getByRole("combobox",{name:"Ano da tabela"}).selectOption("2025");
  await expect(page.getByText("4.165 protocolos abertos em 2025")).toBeVisible();
});

test("KPI indisponível não apresenta indicador inventado", async ({ page }) => {
  await page.goto("/#/kpi11");
  await expect(page.getByText("Não será exibido percentual")).toBeVisible();
  await expect(page.getByText("Sem setor", {exact:true})).toHaveCount(0);
  await expect(page.locator(".os-root h1")).toContainText("Pendências por setor");
});
