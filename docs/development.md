# Guia de Desenvolvimento

Este documento descreve como configurar o ambiente de desenvolvimento local para o Livepatch Kernel Manager v2.0, bem como as diretrizes básicas de contribuição.

## Estrutura do Repositório

O repositório é um monorepo organizando toda a solução:

- `/web/backend/`: Backend da aplicação contendo os diretórios do FastAPI.
- `/web/frontend/`: Aplicação web usando React + Vite + TailwindCSS.
- `/web/agent/`: Código-fonte local do script `livepatch-agent.py` e utilitários de instalação.
- `/scripts/`: Utilitários Shell/Python para monitoramento (feed NVD), build tools e scripts de assinatura criptográfica.
- `/docker/`: Dockerfiles específicos (incluindo o gerador oficial `kpatch-build` base).
- `/ci/`: Configurações de pipeline GitLab CI / GitHub Actions.
- `/ansible/`: Playbooks para automação do deploy da stack inteira.
- `/monitoring/`: Stack padrão (Prometheus, Grafana, Alertmanager) pré-configurada para produção.

## Stack Tecnológica

| Componente | Tecnologia | Observações |
| --- | --- | --- |
| **Backend** | Python 3.12, FastAPI, SQLAlchemy 2.0 | Tudo roda em `async` IO (Asyncpg). |
| **Frontend** | React 18, TypeScript, Vite, TailwindCSS | Código em `web/frontend/src/`. |
| **Background Jobs** | Celery 5.4, Redis 7 | Importante para builds longos de kernel. |
| **Database** | PostgreSQL 16 | Tabelas geradas por migrations do Alembic. |

## Subindo o Ambiente Local (Docker Compose)

O jeito mais fácil de obter um ambiente de trabalho para alterar APIs e testar o frontend é usando o arquivo `docker-compose.yml` pré-configurado na raiz da pasta `web/`.

### Passos

1. **Vá para a pasta web**:
   ```bash
   cd web/
   ```

2. **Copie as variáveis de ambiente**:
   ```bash
   cp .env.example .env
   ```
   > [!TIP]
   > Edite o arquivo `.env` preenchendo as chaves com IPs/Credenciais da sua VM de Validação se desejar testar a compilação completa. Do contrário, para testar só a API e UI, as variáveis padrão devem funcionar.

3. **Suba os containers**:
   ```bash
   docker compose up -d
   ```
   Isso fará o build do Frontend, Backend, Redis, PostgreSQL e Celery Worker.

4. **URLs de Acesso**:
   - Painel Web (Frontend): `http://localhost:5173`
   - Backend API: `http://localhost:8008`
   - Documentação da API: `http://localhost:8008/docs`

## Rodando o Backend em modo Dev Local (Host)

Se você precisa de hot-reload rápido sem reiniciar o Docker:

1. Certifique-se de ter Python 3.12+ e criar um virtualenv:
   ```bash
   cd web/backend
   python3 -m venv .venv
   source .venv/bin/activate
   pip install -r requirements.txt
   ```
2. Inicie o servidor via `uvicorn`:
   ```bash
   uvicorn app.main:app --reload --port 8008
   ```

## Rodando o Frontend em modo Dev Local (Host)

Se o foco é apenas alterar o UI/Tailwind:

1. Assegure-se de ter Node.js v20+:
   ```bash
   cd web/frontend
   npm install
   ```
2. Inicialize o servidor de desenvolvimento:
   ```bash
   npm run dev
   ```

## Boas Práticas

- **Tipagem**: O Backend usa Pydantic, garantindo strict typing. Sempre mantenha anotações de tipo em Python.
- **Commits**: Utilize mensagens convencionais (ex: `feat(api): add new patch endpoint` ou `fix(ui): adjust table layout`).
- **Testes**: Código novo deve ser coberto em `tests/`. Rode o pytest antes do push.
