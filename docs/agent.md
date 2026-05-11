# Inteção e Instalação do Agent (`livepatch-agent`)

O **Livepatch Agent** é o componente responsável por coletar a telemetria do sistema operacional alvo e transmitir o estado de vulnerabilidades e correções em tempo real para o Backend do Livepatch Manager.

Sua arquitetura foi desenhada para ser o mais leve e menos intrusiva possível.

## Características

- **Zero Dependências Externas**: O agent foi escrito usando apenas a biblioteca padrão (Standard Library) do Python 3. Não há necessidade de instalar pip, venvs ou bibliotecas como `requests`.
- **Stateless**: O agent não mantém banco de dados próprio ou estado armazenado em disco. O estado verdadeiro está no Kernel/Sysfs e no dpkg.

## O Que é Coletado?

A cada execução (tipicamente a cada 5 minutos), o agent extrai as seguintes informações:

1. **Host e IP**: Nome da máquina (`hostname`) e o IP primário configurado.
2. **Versão do Kernel Atual**: Ex.: `6.8.0-101-generic`.
3. **Kernels Instalados no Disco**: O agent parseia a saída de `dpkg -l` e procura pelo pacote instalado, garantindo que o manager possa preparar builds antecipados.
4. **Módulos do Kpatch**: 
   - Procura em `/sys/kernel/livepatch` pelos patches que estão com status ativo (enabled = 1).
   - Extrai o `sha256` do módulo lendo o binário físico em `/var/lib/kpatch` ou `/lib/modules`.
   - Analisa a saída do `dmesg` e o próprio nome do arquivo `.ko` buscando pelo padrão `CVE-XXXX-XXXX` para listar as CVEs contidas naquele patch.
5. **Saúde do Servidor**: Envia o Load Average, Uptime e Memória Disponível (`MemAvailable` no `/proc/meminfo`).

## Instalação no Servidor

O modo mais rápido de distribuir o agent para a frota é através do script empacotado `install.sh`. 

### Comando de Instalação Rápida

```bash
# Baixe e instale em uma única linha apontando para a URL do Backend
curl -s http://livepatch-manager:8008/static/install.sh | sudo bash -s -- --server-url http://livepatch-manager:8008
```

Ou, de forma manual, caso já tenha o script `install.sh` copiado para o servidor:
```bash
sudo bash install.sh --server-url http://livepatch-manager:8008
```

O script irá:
1. Validar que o interpretador Python 3 está presente.
2. Baixar o `livepatch-agent.py` original se não estiver no diretório local.
3. Criar o diretório de destino `/opt/livepatch-agent`.
4. Configurar um arquivo de crontab em `/etc/cron.d/livepatch-agent` executando a cada 5 minutos.

## Uso Manual / Troubleshoot

Se houver problemas no report, você pode executar o agent localmente com o modo `dry-run`, que irá apenas imprimir na tela o pacote JSON em vez de enviar via HTTP POST:

```bash
python3 /opt/livepatch-agent/livepatch-agent.py --server-url http://livepatch-manager:8008 --dry-run
```

Exemplo da saída:
```json
{
  "hostname": "worker-node-01",
  "ip": "10.0.50.21",
  "kernel_version": "5.15.0-101-generic",
  "agent_version": "1.0.0",
  "installed_kernels": [
    "5.15.0-98",
    "5.15.0-101"
  ],
  "active_livepatch_module": "cumulative-5.15.0-101-2024-03",
  "active_livepatch_sha256": "e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855",
  "active_livepatch_cves": [
    "CVE-2023-1234",
    "CVE-2024-5678"
  ],
  "uptime_seconds": 124800,
  "memory_available_mb": 4096,
  "load_average": 1.15
}
```
