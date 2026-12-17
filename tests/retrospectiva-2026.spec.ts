import { expect, test } from "@playwright/test";

test("Retrospectiva 2026: API, universos, categorias e filtros de projetos", async ({ page, request }) => {
  const response = await request.get("/api?action=retrospectiva-2026");
  expect(response.ok()).toBeTruthy();
  const data = await response.json();
  expect(data.protocolos.total).toBe(8506);
  expect(data.protocolos.anos_completos).toEqual({ "2025": 4165, "2026": 4341 });
  expect(data.protocolos.assuntos.length).toBe(54);
  expect(data.projetos.registros.length).toBe(159);
  expect(data.projetos.extensao_informada_total_m).toBe(43711.82);
  expect(data.projetos.registros.some((p: { observacoes?: string }) => p.observacoes)).toBeFalsy();

  await page.goto("/#/retrospectiva-2026");
  await expect(page.getByRole("heading", { name: "Retrospectiva 2026" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Entradas mensais | 2025 × 2026" })).toBeVisible();
  await expect(page.getByText("159 de 159 registros")).toBeVisible();
  await expect(page.getByText("54 assuntos")).toHaveCount(0); // a sintese mostra apenas número e legenda
  await expect(page.getByRole("heading", { name: "Todos os assuntos | 2025 × 2026" })).toBeVisible();
  await page.getByRole("checkbox", { name: "Mostrar DNO e residuais" }).check();
  await expect(page.getByText("Declaração de Não Oposição").first()).toBeVisible();
  const projectFilter = page.getByRole("combobox", { name: "Filtrar situação do projeto" });
  await projectFilter.selectOption("Concluído");
  await expect(page.getByText("24 de 159 registros")).toBeVisible();
  await projectFilter.selectOption("");
  await page.getByRole("combobox", { name: "Filtrar tipo de projeto" }).selectOption("Pavimentação");
  await expect(page.getByText("93 de 159 registros")).toBeVisible();
});

test("Página operacional antiga permanece acessível", async ({ page }) => {
  await page.goto("/#/overview");
  await expect(page.locator(".executive-kpi-grid")).toBeVisible();
});
