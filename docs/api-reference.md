# Referência da API REST (Backend)

O Livepatch Manager fornece uma API baseada em **FastAPI**, atendendo em `/api/v1/`.

Esta API é consumida tanto pelo Painel Web quanto pelos Agents instalados nos servidores da frota. A documentação interativa (Swagger UI) com o schema OpenAPI completo pode ser acessada dinamicamente via o endpoint raiz:
`http://localhost:8008/docs`

Abaixo estão os agrupamentos e principais responsabilidades da API, conforme definido no backend.

## 1. Agent Endpoint (`/api/v1/agent`)

A porta de entrada de telemetria da frota de servidores. É um endpoint de altíssimo tráfego, chamado a cada 5 minutos por todos os 3000+ servidores simultaneamente.

- **`POST /api/v1/agent/report`**
  Recebe o JSON gerado pelo `livepatch-agent.py`. Processa o status do kernel, patches, e executa uma query eficiente (`upsert`) no PostgreSQL para garantir que o registro do servidor (`ServerModel`) esteja atualizado.

## 2. CVEs Endpoint (`/api/v1/cves`)

Gerencia as Vulnerabilidades e Exposições Comuns (CVEs) mapeadas.

- **`GET /api/v1/cves/`**: Retorna lista paginada de CVEs. Suporta filtros por severidade (`CRITICAL`, `HIGH`, etc.), status, ou por CVE id específico.
- **`GET /api/v1/cves/{cve_id}`**: Detalhes de uma CVE específica e links/patches associados a ela.
- **`POST /api/v1/cves/sync`**: Rota geralmente ativada via cron interno ou manually, puxando dados do feed do NVD (National Vulnerability Database) e populando o banco do PostgreSQL.

## 3. Patches Endpoint (`/api/v1/patches`)

Orquestra a criação e o ciclo de vida dos **Patches Cumulativos**.

- **`GET /api/v1/patches/`**: Lista de patches já configurados/construídos, exibindo status do build (sucesso, em progresso, erro).
- **`POST /api/v1/patches/`**: Cria um novo registro de patch agrupando uma lista de `cve_ids` passadas no body e associadas a uma `kernel_version` alvo. Este comando normalmente não compila nada imediatamente, apenas salva a intenção.
- **`GET /api/v1/patches/{patch_id}`**: Detalha informações de um patch cumulativo (status, logs parciais, hash SHA256 final caso completado).

## 4. Builds Endpoint (`/api/v1/builds`)

Controla as tarefas do Celery que compilam o source kernel em um arquivo `.ko` com as devidas interceptações.

- **`POST /api/v1/builds/{patch_id}/start`**: Dispara uma *task* assíncrona no Celery para o patch ID. Como o Celery foi configurado com `concurrency=1` para esta fila, se um build estiver rodando, o novo ficará "Queued" no Redis.
- **`POST /api/v1/builds/{patch_id}/retry`**: Reposiciona um build falho de volta na fila.
- **`WS /ws/builds/{build_id}`**: WebSocket. Usado pelo Frontend para exibir o log de console (stdout/stderr) em tempo real da saída do compilador ou da máquina de validação SSH.

## 5. Fleet Endpoint (`/api/v1/fleet`)

Análise geral e busca nos servidores conectados. A interface para o usuário final observar sua infraestrutura.

- **`GET /api/v1/fleet/servers`**: Lista paginada dos servidores. É possível filtrar por `kernel_version`, status de saúde (uptime, load alto) ou até por qual servidor não está com o "patch XYZ" ativo.
- **`GET /api/v1/fleet/servers/{server_id}/eligibility`**: Usado pelo motor lógico (Matching Engine) para responder se o servidor precisa ou já está protegido contra um grupo de CVEs específico.

## 6. Dashboard Endpoint (`/api/v1/dashboard`)

Agrupamentos analíticos para a tela inicial do Painel Web.

- **`GET /api/v1/dashboard/stats`**: Retorna as estatísticas macro: total de servidores, total de vulnerabilidades não corrigidas, CVEs críticas ativas, e porcentagem de cobertura da frota.
- **`GET /api/v1/dashboard/recent-builds`**: Consulta leve aos últimos N builds realizados pelo Celery para mostrar rapidamente a atividade do sistema.
