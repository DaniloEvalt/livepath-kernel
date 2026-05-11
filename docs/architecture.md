# Arquitetura do Sistema: Livepatch Kernel Manager

O **Livepatch Kernel Manager v2.0** é um sistema projetado para facilitar o gerenciamento de livepatches cumulativos de kernels Linux em uma infraestrutura de grande escala (3000+ servidores). 

## Visão Geral da Arquitetura

O sistema é dividido em cinco componentes principais que interagem entre si para fornecer um pipeline contínuo de monitoramento, construção e aplicação de livepatches.

```mermaid
flowchart TD
    subgraph Frontend
        Web[Painel Web - React + Vite]
    end

    subgraph Backend
        API[API - FastAPI :8008]
        Celery1[Celery Worker: Builds]
        Celery2[Celery Worker: Default]
    end

    subgraph Data
        DB[(PostgreSQL 16)]
        Cache[(Redis 7)]
    end

    subgraph Infrastructure
        Agent[Agent Cron 5min\n3000+ Servidores]
        Builder[Container de kpatch-build]
        Validation[VM de Validação]
    end

    Web <-->|REST API + WebSocket| API
    API -->|Grava/Lê| DB
    API -->|Enfileira Jobs| Cache
    Cache -->|Consome Jobs| Celery1
    Cache -->|Consome Jobs| Celery2
    
    Agent -->|HTTP POST\nInventário| API
    
    Celery1 -->|Inicia Build| Builder
    Celery1 -->|Testa .ko| Validation
```

## 1. Backend Central (API)
Construído utilizando Python e o framework **FastAPI**, ele lida com:
- **Recepção de telemetria**: Endpoints de alta concorrência que processam dados reportados pelos Agents (kernel atual, módulos de livepatch ativos).
- **Matching Engine**: Um motor que cruza os dados do inventário com as vulnerabilidades (CVEs) conhecidas, calculando quais servidores são elegíveis ou já estão protegidos.
- **Gerenciamento de Fila**: Utilizando o Redis como broker, orquestra tarefas assíncronas enviadas aos workers do Celery.

## 2. Painel Web
Uma SPA (Single Page Application) feita com **React 18** e **Vite**, projetada com **TailwindCSS**. 
Permite visualizar a cobertura de segurança da frota de servidores, detalhar CVEs, e fornece uma interface de Wizard para selecionar um conjunto de vulnerabilidades e criar um "Patch Cumulativo". Também conta com WebSockets para mostrar progresso do build em tempo real.

## 3. Worker de Build e Validação
Utiliza o **Celery** consumindo tarefas do Redis.
Devido ao alto consumo de recursos pelo compilador do Kernel, a fila de `builds` é parametrizada com `concurrency=1` para garantir que apenas um build rode por vez, evitando esgotamento de CPU/RAM no host.

### O Processo de Build (`kpatch-build`)
A abordagem do projeto usa **Patches Cumulativos** ("Atomic Replace").
O utilitário `kpatch` oficial do Linux não permite empilhamento seguro indefinido de patches, por isso, cada novo `.ko` substitui completamente o anterior.
O Manager chama o comando combinando todas as correções necessárias:
```bash
kpatch-build -n "cumulative-6.8.0-101-2024-03" cve1.patch cve2.patch cve3.patch
```

### Validação em 4 Níveis
Após um módulo `.ko` ser compilado, o sistema executa um pipeline automatizado de validação utilizando SSH contra uma VM separada:
1. **Smoke**: `insmod` do módulo para checar se ele carrega.
2. **Funcional**: Verificação se as funções foram interceptadas via `/sys/kernel/livepatch`.
3. **Stress**: Aplicação de carga para garantir que a transição de funções no Kernel não causa Kernel Panic.
4. **Integridade**: Remoção (`rmmod`) limpa e verificação de dmesg.

## 4. Agent Local
Um script Python 3 nativo leve, sem dependências externas, que é instalado via `install.sh`. 
Executado a cada 5 minutos via `cron`, ele analisa a versão do Kernel, os hashes (`sha256`) dos módulos de livepatch presentes em `/var/lib/kpatch` e envia o pacote de payload no formato JSON para o Backend.

## 5. Armazenamento e Estado
- **PostgreSQL 16**: Usado via SQLAlchemy (async) para armazenamento de metadados: servidores, CVEs cadastradas, metadados de pacotes, links entre CVEs e Patches, além do log de auditoria.
- **Redis 7**: Usado como broker do Celery e cache volátil para estado da interface (limite de requests e sessões WebSocket ativas).
