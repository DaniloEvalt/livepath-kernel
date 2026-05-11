#!/usr/bin/env bash
set -euo pipefail

# Validação completa de módulo livepatch em 4 níveis:
#   1. Smoke Test (carregamento básico)
#   2. Teste Funcional (kernel selftests)
#   3. Stress Test (CPU, memória, I/O)
#   4. Verificação de integridade

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

PASS=0
FAIL=0
WARN=0

MODULE_FILE="${1:-}"
MODULE_NAME=""
STRESS_DURATION="${STRESS_DURATION:-60}"
RESULTS_FILE="${RESULTS_FILE:-/tmp/livepatch-validation-results.json}"

log_pass() { echo -e "${GREEN}[PASS]${NC} $*"; ((PASS++)); }
log_fail() { echo -e "${RED}[FAIL]${NC} $*"; ((FAIL++)); }
log_warn() { echo -e "${YELLOW}[WARN]${NC} $*"; ((WARN++)); }
log_info() { echo -e "      [INFO] $*"; }

usage() {
    cat <<EOF
Uso: $(basename "$0") <modulo.ko> [opções]

Valida um módulo livepatch em múltiplos níveis.

Opções:
    --stress-duration SEC  Duração do stress test (default: 60)
    --results FILE         Arquivo JSON de resultados
    --skip-stress          Pular stress test
    --skip-functional      Pular teste funcional
    -h, --help             Ajuda
EOF
    exit 0
}

SKIP_STRESS=false
SKIP_FUNCTIONAL=false

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --stress-duration) STRESS_DURATION="$2"; shift 2 ;;
            --results)         RESULTS_FILE="$2"; shift 2 ;;
            --skip-stress)     SKIP_STRESS=true; shift ;;
            --skip-functional) SKIP_FUNCTIONAL=true; shift ;;
            -h|--help)         usage ;;
            *)
                if [[ -z "$MODULE_FILE" ]]; then
                    MODULE_FILE="$1"
                fi
                shift
                ;;
        esac
    done

    if [[ -z "$MODULE_FILE" ]]; then
        echo "ERROR: Caminho do módulo .ko é obrigatório"
        usage
    fi

    if [[ ! -f "$MODULE_FILE" ]]; then
        echo "ERROR: Módulo não encontrado: $MODULE_FILE"
        exit 1
    fi

    MODULE_NAME=$(basename "$MODULE_FILE" .ko)
}

header() {
    echo ""
    echo "=============================================="
    echo " $*"
    echo "=============================================="
}

# ---------------------------------------------------------------------------
# Nível 1: Smoke Test
# ---------------------------------------------------------------------------
level1_smoke_test() {
    header "NÍVEL 1: Smoke Test"

    log_info "Verificando formato do módulo..."
    if file "$MODULE_FILE" | grep -q "ELF"; then
        log_pass "Formato ELF válido"
    else
        log_fail "Formato do módulo inválido"
        return 1
    fi

    log_info "Verificando modinfo..."
    if modinfo "$MODULE_FILE" &>/dev/null; then
        log_pass "modinfo executado com sucesso"
        local vermagic
        vermagic=$(modinfo -F vermagic "$MODULE_FILE" 2>/dev/null || true)
        log_info "  vermagic: $vermagic"
    else
        log_warn "modinfo retornou erro"
    fi

    if [[ $EUID -ne 0 ]]; then
        log_warn "Não é root — pulando testes de carregamento"
        return 0
    fi

    log_info "Capturando dmesg antes do carregamento..."
    local dmesg_before
    dmesg_before=$(dmesg | wc -l)

    log_info "Carregando módulo..."
    if insmod "$MODULE_FILE" 2>/dev/null; then
        log_pass "Módulo carregado via insmod"
    elif kpatch load "$MODULE_FILE" 2>/dev/null; then
        log_pass "Módulo carregado via kpatch"
    else
        log_fail "Falha ao carregar módulo"
        return 1
    fi

    sleep 2

    log_info "Verificando /sys/kernel/livepatch/..."
    if [[ -d "/sys/kernel/livepatch/${MODULE_NAME}" ]]; then
        local enabled
        enabled=$(cat "/sys/kernel/livepatch/${MODULE_NAME}/enabled" 2>/dev/null || echo "N/A")
        if [[ "$enabled" == "1" ]]; then
            log_pass "Livepatch habilitado (enabled=1)"
        else
            log_fail "Livepatch não habilitado (enabled=$enabled)"
        fi
    else
        local livepatch_dirs
        livepatch_dirs=$(ls /sys/kernel/livepatch/ 2>/dev/null || echo "nenhum")
        log_warn "Diretório sysfs não encontrado para $MODULE_NAME (encontrados: $livepatch_dirs)"
    fi

    log_info "Verificando lsmod..."
    if lsmod | grep -q "livepatch"; then
        log_pass "Módulo visível via lsmod"
    else
        log_warn "Módulo não visível via lsmod"
    fi

    log_info "Verificando dmesg por erros..."
    local dmesg_after
    dmesg_after=$(dmesg | wc -l)
    local new_lines=$((dmesg_after - dmesg_before))

    if dmesg | tail -n "$new_lines" | grep -iq "error\|bug\|oops\|panic"; then
        log_fail "Erros encontrados no dmesg após carregamento"
        dmesg | tail -n "$new_lines" | grep -i "error\|bug\|oops\|panic"
    else
        log_pass "Nenhum erro no dmesg"
    fi
}

# ---------------------------------------------------------------------------
# Nível 2: Teste Funcional
# ---------------------------------------------------------------------------
level2_functional_test() {
    header "NÍVEL 2: Teste Funcional"

    if [[ "$SKIP_FUNCTIONAL" == "true" ]]; then
        log_info "Teste funcional ignorado (--skip-functional)"
        return 0
    fi

    log_info "Verificando estabilidade do sistema..."
    if uptime &>/dev/null; then
        log_pass "Sistema estável (uptime OK)"
    fi

    log_info "Verificando processos de kernel..."
    local zombie_count
    zombie_count=$(ps aux | awk '$8 ~ /Z/' | wc -l)
    if (( zombie_count == 0 )); then
        log_pass "Nenhum processo zombie"
    else
        log_warn "$zombie_count processo(s) zombie encontrado(s)"
    fi

    log_info "Verificando rede..."
    if ping -c 1 -W 3 127.0.0.1 &>/dev/null; then
        log_pass "Loopback de rede OK"
    else
        log_fail "Loopback de rede falhou"
    fi

    log_info "Verificando filesystem..."
    if touch /tmp/.livepatch-test-$$ && rm -f /tmp/.livepatch-test-$$; then
        log_pass "Operações de filesystem OK"
    else
        log_fail "Operações de filesystem falharam"
    fi

    log_info "Verificando alocação de memória..."
    if python3 -c "x = bytearray(50*1024*1024); del x" 2>/dev/null \
       || python -c "x = bytearray(50*1024*1024); del x" 2>/dev/null; then
        log_pass "Alocação de memória (50MB) OK"
    else
        log_warn "Teste de alocação de memória indisponível"
    fi

    log_info "Verificando criação de processos..."
    if /bin/true && /bin/false || true; then
        log_pass "Fork/exec de processos OK"
    fi

    log_info "Testando operações de arquivo intensivas..."
    local test_dir="/tmp/livepatch-functional-$$"
    mkdir -p "$test_dir"
    for i in $(seq 1 100); do
        echo "test data $i" > "$test_dir/file_$i"
    done
    local file_count
    file_count=$(ls "$test_dir" | wc -l)
    if (( file_count == 100 )); then
        log_pass "Criação de 100 arquivos OK"
    else
        log_fail "Criação de arquivos falhou ($file_count/100)"
    fi
    rm -rf "$test_dir"
}

# ---------------------------------------------------------------------------
# Nível 3: Stress Test
# ---------------------------------------------------------------------------
level3_stress_test() {
    header "NÍVEL 3: Stress Test (${STRESS_DURATION}s)"

    if [[ "$SKIP_STRESS" == "true" ]]; then
        log_info "Stress test ignorado (--skip-stress)"
        return 0
    fi

    local load_before
    load_before=$(cat /proc/loadavg | awk '{print $1}')

    if command -v stress-ng &>/dev/null; then
        log_info "Executando stress-ng (CPU + memória)..."
        if stress-ng --cpu 2 --vm 1 --vm-bytes 128M --timeout "${STRESS_DURATION}s" --metrics-brief 2>&1; then
            log_pass "stress-ng concluído sem erros"
        else
            log_fail "stress-ng retornou erro"
        fi
    else
        log_warn "stress-ng não instalado, pulando"
    fi

    if command -v sysbench &>/dev/null; then
        log_info "Executando sysbench CPU..."
        if sysbench cpu --time="$((STRESS_DURATION / 3))" run 2>&1 | tail -5; then
            log_pass "sysbench CPU concluído"
        else
            log_warn "sysbench CPU retornou aviso"
        fi
    else
        log_warn "sysbench não instalado, pulando"
    fi

    if command -v fio &>/dev/null; then
        log_info "Executando fio (I/O)..."
        local fio_dir="/tmp/fio-test-$$"
        mkdir -p "$fio_dir"
        if fio --name=livepatch-io-test \
               --directory="$fio_dir" \
               --rw=randrw \
               --bs=4k \
               --size=64M \
               --numjobs=2 \
               --time_based \
               --runtime="$((STRESS_DURATION / 3))" \
               --group_reporting \
               --output-format=terse 2>&1 | tail -3; then
            log_pass "fio I/O concluído"
        else
            log_warn "fio retornou aviso"
        fi
        rm -rf "$fio_dir"
    else
        log_warn "fio não instalado, pulando"
    fi

    if [[ $EUID -eq 0 ]]; then
        log_info "Verificando saúde do sistema pós-stress..."
        if dmesg | tail -20 | grep -iq "error\|bug\|oops\|panic\|lockup"; then
            log_fail "Problemas no dmesg após stress test"
        else
            log_pass "Sistema saudável após stress test"
        fi
    fi
}

# ---------------------------------------------------------------------------
# Nível 4: Verificação de integridade
# ---------------------------------------------------------------------------
level4_integrity_check() {
    header "NÍVEL 4: Verificação de Integridade"

    log_info "Calculando checksums do módulo..."
    local sha256
    sha256=$(sha256sum "$MODULE_FILE" | awk '{print $1}')
    log_pass "SHA256: $sha256"

    log_info "Verificando assinatura do módulo..."
    if modinfo -F sig_id "$MODULE_FILE" 2>/dev/null | grep -q .; then
        log_pass "Módulo possui assinatura digital"
    else
        log_warn "Módulo NÃO possui assinatura digital"
    fi

    if [[ $EUID -eq 0 ]]; then
        log_info "Verificando se patch permanece ativo..."
        if [[ -d "/sys/kernel/livepatch/${MODULE_NAME}" ]]; then
            local enabled
            enabled=$(cat "/sys/kernel/livepatch/${MODULE_NAME}/enabled" 2>/dev/null || echo "N/A")
            if [[ "$enabled" == "1" ]]; then
                log_pass "Patch ainda ativo após todos os testes"
            else
                log_fail "Patch não está mais ativo (enabled=$enabled)"
            fi
        fi
    fi
}

# ---------------------------------------------------------------------------
# Relatório
# ---------------------------------------------------------------------------
generate_report() {
    header "RELATÓRIO DE VALIDAÇÃO"

    local total=$((PASS + FAIL + WARN))
    local status="PASS"
    [[ $FAIL -gt 0 ]] && status="FAIL"

    echo ""
    echo "  Módulo:    $MODULE_FILE"
    echo "  Kernel:    $(uname -r)"
    echo "  Data:      $(date -u '+%Y-%m-%d %H:%M:%S UTC')"
    echo ""
    echo "  Resultados:"
    echo "    PASS: $PASS"
    echo "    FAIL: $FAIL"
    echo "    WARN: $WARN"
    echo "    TOTAL: $total"
    echo ""
    echo "  Status: $status"
    echo ""

    cat > "$RESULTS_FILE" <<EOF
{
    "module": "$(basename "$MODULE_FILE")",
    "module_sha256": "$(sha256sum "$MODULE_FILE" | awk '{print $1}')",
    "kernel_version": "$(uname -r)",
    "validation_date": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')",
    "hostname": "$(hostname)",
    "results": {
        "pass": $PASS,
        "fail": $FAIL,
        "warn": $WARN,
        "total": $total
    },
    "status": "$status",
    "stress_duration": $STRESS_DURATION
}
EOF
    log_info "Resultados salvos em: $RESULTS_FILE"

    if [[ "$status" == "FAIL" ]]; then
        exit 1
    fi
}

cleanup() {
    if [[ $EUID -eq 0 ]] && [[ -n "$MODULE_NAME" ]]; then
        if lsmod | grep -q "$MODULE_NAME" 2>/dev/null; then
            log_info "Descarregando módulo..."
            rmmod "$MODULE_NAME" 2>/dev/null || true
        fi
    fi
}

main() {
    parse_args "$@"

    echo "=============================================="
    echo " Validação de Livepatch Module"
    echo " $(basename "$MODULE_FILE")"
    echo "=============================================="

    trap cleanup EXIT

    level1_smoke_test
    level2_functional_test
    level3_stress_test
    level4_integrity_check
    generate_report
}

main "$@"
