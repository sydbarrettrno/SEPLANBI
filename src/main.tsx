import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import Root from "./RootV3";
import "./styles.css";
import "./indicator-enhancements.css";
import "./flow-audit.css";
import "./executive-reference-v2.css";
import "./ux-security-v1.css";
import "./category-filter.css";
import "./universe-reconciliation.css";
import "./semantic-dashboard-v1.css";
import "./construction-dashboard.css";
import "./construction-interaction.css";
import "./construction-base.css";
import "./construction-private.css";
import "./construction-chart-v2.css";
import "./chart-units-v2.css";
import "./received-layout-v1.css";
import "./hotfix-production-v1.css";
import "./ipm-update.css";
import "./retrospectiva2026.css";
import "./official-indicators-v05.css";

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Root />
  </StrictMode>,
);
