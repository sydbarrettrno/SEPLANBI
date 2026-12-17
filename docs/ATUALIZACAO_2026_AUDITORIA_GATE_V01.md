# SEPLANBI — Gate de atualização segura 2026 V01

Data da auditoria: 16/12/2026. **Não publicar nem mesclar automaticamente.**

## Escopo da solicitação
Atualizar o SEPLANBI publicado em `seplanbi.vercel.app` usando a consolidação IPM V03 (assunto original/final e situação oficial) e a planilha de divulgação de projetos, sem sobrepor métricas operacionais não equivalentes.

## Baseline confirmado
- Vercel: projeto `seplanbi`, ID `prj_loKnGqz2d61q2qVGRCaWA0M2xwcS`; domínio de produção `seplanbi.vercel.app`.
- GitHub: `sydbarrettrno/SEPLANBI`; commit em produção/branch `main`: `d1d456054331926c9cabe99fddf67de3d7eaa3ca`.
- `data/metadata.json`: 7.063 protocolos (4.165 de 2025 e 2.898 de 2026), corte 28/08/2026, 42 categorias, seis status operacionais e 20 projetos com referência em 27/08/2026.
- `data/incremental_public.json`: mais um protocolo incremental (29/08/2026). Snapshot publicado não representa a nova extração de dezembro.

## Fontes de dezembro e auditoria realizada
1. `SEPLANBI_Base_Consolidada_Assuntos_Status_V03.xlsx`, SHA-256 `ac330a46e3b7d3973a5dd46adc800907169039b2af9eec06ba9d787ee4900010`.
   - 8.506 linhas/protocolos únicos: 4.165 (2025) e 4.341 (2026); 54 assuntos finais; nove casos sem identificação suficiente.
   - Sete estados **oficiais** do IPM: Encerrado, Tramitando, Em Análise, Paralisado, Arquivado, Cancelado e Aberto. Não substituir os seis status operacionais sem política de tradução, fontes, impactos e revisão.
   - 2025 até 12/12: 4.074; 2026 até 12/12: 4.341; crescimento de 6,55%.
   - As 54 frequências por assunto, 12 contagens mensais e sete distribuições anuais de situação coincidem com a leitura individual dos 8.506 registros.
2. `Projetos_SEPLAN_Divulgacao.xlsx`, SHA-256 `29339bdecfd8232bea352c65410335062f2b9f3ddcb53d05fb366bb36d6b7739`.
   - 159 registros (24 concluídos, 27 em andamento, 108 previstos), com 66 de projetos civis e 93 de pavimentação.
   - 159 descrições e extensões conferidas individualmente com as abas e linhas de origem; 0 divergências; extensão informada 43.711,82 m.
   - 31 registros de pavimentação sem extensão; sem data de referência; IDs de origem reaproveitados; uma linha sem ID original; dois títulos interrogativos. Esses 159 registros **não** equivalem aos 20 projetos auditados de agosto.
3. Pacote segregado `SEPLANBI_Atualizacao_2026_V01.zip`: dois testes de reconciliação e privacidade passaram; **não** equivale a homologação operacional, visual, segurança em produção ou comprovação de deploy.

## Bloqueadores para atualizar KPIs operacionais e substituir o dataset principal
- O universo de 7.064 registros efetivos (7.063 + 1 incremental) não é o de 8.506; faltam reconciliação de alterações nos registros antigos e o delta integral dos novos registros.
- 42 categorias do contrato V07 não equivalem diretamente aos 54 assuntos V02/V03; não modificar silenciosamente a taxonomia histórica.
- Seis status operacionais não equivalem aos sete status administrativos IPM; conclusão operacional, encerramento formal e status são conceitos distintos.
- O campo de situação IPM de dezembro é uma fotografia; não prova data de conclusão operacional nem atos emitidos.
- Nove registros com classificação pendente e carteira de 159 projetos sem data-base exigem rotulagem e ressalvas explícitas.
- A fonte V03 contém texto livre e dados pessoais: **proibido** publicar Excel integral, campos de observação ou identidades no Git/API.

## Caminho seguro
A. Manter **inalterado** o dataset operacional e os KPI do dashboard até novo ETL e reconciliação de universo e semântica.
B. Preparar **série pública separada** de retrospectiva, com apenas agregados de assuntos/status e carteira de divulgação sanitizada, identificando o corte em 12/12/2026 e ausência de data-base dos projetos.
C. Em branch isolada e preview, validar: integridade/hash das fontes; reconciliação 8.506/159; allowlist e varredura de privacidade; tipo/formato de API; TypeScript/build; testes de navegação e filtros; comparação visual desktop/móvel; rotas anteriores; HTTP e console.
D. Antes de produção, confirmar aprovação administrativa do conteúdo público e do contrato dos KPI; capturar deployment de rollback e usar promoção de release testada.
E. Não usar o indicador de 20 projetos de agosto como se fosse o conjunto de 159, nem atribuir execução física à extensão cadastrada.

## Resultado do gate
**BLOQUEADA SUBSTITUIÇÃO DA PRODUÇÃO**. Os totais da nova retrospectiva estão aritmeticamente reconciliados, porém a integração do histórico e da semântica operacional não está comprovada. Este documento não autoriza publicação.