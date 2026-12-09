# Prévia local da retrospectiva SEPLANBI

Esta branch adiciona uma prévia apenas para o ambiente local. A compilação normal continua usando a entrada e a API históricas. Não há envio de planilhas, SQLite, protocolos individuais, notas ou dados territoriais neste commit.

## Executar localmente

1. Instale as dependências do projeto com `npm ci`.
2. No mesmo computador em que o importador IPM foi executado, rode `npm run build:local` e `python scripts/previa_local.py --abrir`. O endereço é `http://127.0.0.1:8173/`. No Windows, há também o atalho `scripts/ABRIR_PREVIA_LOCAL.cmd` para iniciar depois da compilação.
3. Para habilitar o mapa, rode `python scripts/territorio_local.py "caminho/Mapa_SEPLAN_2026_Interativo_V03.html"`. O script extrai somente os polígonos de bairros e as contagens; não executa o HTML. O resultado é salvo em `.local/`, que fica fora do Git.
4. Atualize o extrato pelo importador e recarregue o navegador. Os indicadores usam a última saída verificada; o mapa usa a sua própria base territorial, com filtro e cobertura separados.

O painel local lê o SQLite do importador em modo somente leitura e expõe apenas agregados, em localhost. O menu distingue indicadores do extrato e referências históricas. O mapa identifica os protocolos sem vínculo em vez de atribuí-los a bairros.

A branch `feat/previa-local-seplanbi` tem deploy automático desativado no Vercel.
