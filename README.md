# Livepatch Kernel Manager

Sistema open source para gerenciamento de livepatches cumulativos de kernel Linux em larga escala (3000+ servidores Ubuntu), com painel web, agent de inventario e motor de cruzamento automatico.

## Arquitetura

```
┌──────────────────────────────────────────────────────────────────────────┐
│                         Livepatch Manager v2.0                          │
│                                                                          │
│  ┌──────────────┐    ┌──────────────┐    ┌──────────────────────────┐    │
│  │ Painel Web   │    │  Backend     │    │  Celery Workers          │    │
│  │ React + Vite │───▶│  FastAPI     │───▶│  builds (concurrency=1)  │    │
│  │ :5173        │    │  :8008       │    │  default (concurrency=4) │    │
│  └──────────────┘    └──────┬───────┘    └────────────┬─────────────┘    │
│                             │                         │                  │
│                    ┌────────┴────────┐       ┌────────┴────────┐         │
│                    │ PostgreSQL 16   │       │ kpatch-build    │         │
│                    │ Redis 7        │       │ (N CVEs → 1 .ko)│         │
│                    └─────────────────┘       └────────┬────────┘         │
│                                                       │                  │
│  ┌──────────────────────┐              ┌──────────────┴──────────┐      │
│  │ Agent (cron 5min)    │              │ VM de Validacao (SSH)   │      │
│  │ 3000+ servidores     │─── HTTP ───▶│ 4 niveis de teste       │      │
│  │ kernel, patches, etc │              │ insmod → stress → rmmod│      │
│  └──────────────────────┘              └─────────────────────────┘      │
└──────────────────────────────────────────────────────────────────────────┘
```

## Conceito: Patches Cumulativos

O `kpatch` nao empilha patches — um novo `.ko` substitui o anterior (Atomic Replace). Por isso o sistema usa **patches cumulativos**: multiplas CVEs sao combinadas em um unico modulo `.ko` via `kpatch-build`:

```bash
kpatch-build -n "cumulative-6.8.0-101-2024-03" cve1.patch cve2.patch cve3.patch
```

O **Matching Engine** cruza automaticamente servidores (via agent) com CVEs e patches disponiveis, determinando quais servidores sao elegiveis para cada patch cumulativo.

## Componentes

| Diretorio | Descricao |
|-----------|-----------|
| `web/backend/` | API FastAPI — models, routers, services, Celery tasks |
| `web/frontend/` | Painel React + Vite + TailwindCSS |
| `web/agent/` | Agent leve para coleta de inventario nos servidores |
| `web/docker-compose.yml` | Ambiente de desenvolvimento completo |
| `scripts/` | Scripts de setup, build, CVE monitoring, signing |
| `docker/` | Dockerfile para ambiente de build kpatch |
| `ci/` | Pipelines CI/CD (GitLab CI e GitHub Actions) |
| `ansible/` | Playbooks de deploy com rollout progressivo |
| `monitoring/` | Configuracoes Prometheus, Grafana, Alertmanager |

## Funcionalidades do Painel Web

- **Dashboard** — CVEs totais/criticas, servidores vulneraveis, cobertura da frota, builds recentes
- **CVEs** — Listagem com filtros por severidade e status, link para criacao de patch cumulativo
- **Patches Cumulativos** — Wizard para selecionar N CVEs, definir kernel version, disparar build
- **Detalhe do Patch** — CVEs incluidas, pipeline build/validacao, logs, servidores elegiveis
- **Builds** — Fila serializada (1 build por vez), status em tempo real, retry de falhas
- **Fleet View** — Servidores com dados do agent (kernel, patch ativo, saude), elegibilidade

## Pre-requisitos

- Docker e Docker Compose
- Ubuntu 22.04+ (servidores alvo)
- Kernel 5.4+ com `CONFIG_LIVEPATCH=y`
- VM de validacao acessivel via SSH (opcional, modo mock disponivel)

## Quick Start (Desenvolvimento)

```bash
cd web/

# Configurar variaveis de ambiente
cp .env.example .env
# Editar .env com credenciais da VM de validacao

# Subir todos os servicos
docker compose up -d

# Acessar:
#   Painel Web:  http://localhost:5173
#   API Backend: http://localhost:8008
#   API Docs:    http://localhost:8008/docs
```

## Instalacao do Agent nos Servidores

```bash
# Copiar agent para o servidor e instalar
sudo bash install.sh --server-url http://livepatch-manager:8008

# Ou executar manualmente (dry-run)
python3 livepatch-agent.py --server-url http://livepatch-manager:8008 --dry-run
```

O agent coleta automaticamente: kernel version, patches kpatch ativos, pacotes instalados, uptime, memoria e load. Reporta via `POST /api/v1/agent/report` a cada 5 minutos.

## Stack Tecnica

- **Backend:** Python FastAPI, SQLAlchemy 2.0 (async), Celery + Redis
- **Frontend:** React 18, TypeScript, Vite, TailwindCSS
- **Banco:** PostgreSQL 16
- **Build:** kpatch-build via Docker
- **Validacao:** SSH/SCP para VM remota (4 niveis: smoke, funcional, stress, integridade)
- **Agent:** Python 3 puro (sem dependencias externas), cron

## Licenca

MIT
