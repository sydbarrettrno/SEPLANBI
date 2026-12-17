"""Testes de consistência da série independente de retrospectiva."""
import json
import unittest

from backend.retrospectiva import retrospectiva_response

class TestRetrospectiva(unittest.TestCase):
    def test_cardinalidades(self):
        data = retrospectiva_response()
        p, q = data["protocolos"], data["projetos"]
        self.assertEqual(p["total"], 8506)
        self.assertEqual(p["anos_completos"], {"2025": 4165, "2026": 4341})
        self.assertEqual(p["periodos_comparaveis_ate_12_dezembro"], {"2025": 4074, "2026": 4341})
        self.assertEqual(p["assuntos_distintos"], 54)
        self.assertEqual(p["pendencias_classificacao"], 9)
        self.assertEqual(q["total"], 159)
        self.assertEqual(sum(x["extensao_informada_m"] or 0 for x in q["registros"]), 43711.82)

    def test_sintese_sem_entrada_privada(self):
        data = retrospectiva_response()
        projects = data["projetos"]["registros"]
        self.assertTrue(all(set(item)=={
            "registro","denominacao","grupo_origem","familia","situacao_fonte","extensao_informada_m"
        } for item in projects))
        for forbidden in ("Observação abertura", "Observação último trâmite",
                          "NomeRequerente", "ResponsavelTecnico", "CPF/CNPJ"):
            self.assertNotIn(forbidden, json.dumps(data, ensure_ascii=False))

if __name__ == "__main__":
    unittest.main()
