"""Reconciliacoes do snapshot IPM de 12/12 com fonte V04."""
import unittest
from backend.admin_snapshot_v05 import load_admin_snapshot

class OfficialSnapshotV05Tests(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.d = load_admin_snapshot()

    def test_hash_universo_assuntos_e_status(self):
        d = self.d
        c = d["counts"]
        self.assertEqual(d["source"]["unique_protocols"], 8506)
        self.assertEqual(d["source"]["date_cut"], "2026-12-12")
        self.assertEqual(c["opened_year"], {"2025": 4165, "2026": 4341})
        self.assertEqual(sum(c["category_by_year"].values()), 8506)
        self.assertEqual(sum(c["status_by_year"].values()), 8506)
        self.assertEqual(len({x.split("|", 1)[1] for x in c["category_by_year"]}), 54)

    def test_corte_comparavel_e_encerramentos_formais(self):
        c = self.d["counts"]
        self.assertEqual(sum(v for k,v in c["open_month_comp"].items() if k.startswith("2025-")), 4074)
        self.assertEqual(sum(v for k,v in c["open_month_comp"].items() if k.startswith("2026-")), 4341)
        self.assertEqual(sum(c["closed_month"].values()), 4905)
        self.assertEqual(c["status_by_year"]["2026|Encerrado"], 2198)
        self.assertEqual(c["status_by_year"]["2025|Encerrado"], 2707)
        self.assertEqual(sum(v for k,v in c["closed_month"].items() if k.startswith("2026-")), 2804)

    def test_estoque_inatividade_e_fonte(self):
        c = self.d["counts"]
        self.assertEqual(sum(c["stock_category"].values()), 3424)
        self.assertEqual(sum(c["inactivity"].values()), 3424)
        self.assertEqual(sum(c["over30"].values()), 2695)
        self.assertIn("nao SLA", self.d["limitations"]["inactivity"])
        self.assertIn("sector", self.d["limitations"])
        self.assertIn("historical_events", self.d["limitations"])

    def test_nao_publica_dados_pessoais(self):
        import json
        serialized = json.dumps(self.d, ensure_ascii=False)
        for forbidden in ("NomeRequerente", "Requerente - CPF/CNPJ", "Observação Abertura",
                          "Último Trâmite - Observação", "ResponsavelTecnico", "private_base"):
            self.assertNotIn(forbidden, serialized)

if __name__ == "__main__":
    unittest.main()
