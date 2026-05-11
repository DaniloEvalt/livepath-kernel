#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
LOG_FILE="/var/log/kpatch-setup.log"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*" | tee -a "$LOG_FILE"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*" | tee -a "$LOG_FILE"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*" | tee -a "$LOG_FILE"; }

check_root() {
    if [[ $EUID -ne 0 ]]; then
        log_error "Este script deve ser executado como root (sudo)"
        exit 1
    fi
}

check_ubuntu() {
    if ! grep -q "Ubuntu" /etc/os-release 2>/dev/null; then
        log_error "Este script é compatível apenas com Ubuntu"
        exit 1
    fi
    local version
    version=$(grep VERSION_ID /etc/os-release | cut -d'"' -f2)
    log_info "Ubuntu $version detectado"
}

check_kernel_livepatch_support() {
    local kernel_version
    kernel_version=$(uname -r)
    log_info "Kernel atual: $kernel_version"

    local config_file="/boot/config-${kernel_version}"
    if [[ ! -f "$config_file" ]]; then
        log_warn "Arquivo de config do kernel não encontrado: $config_file"
        log_warn "Tentando via /proc/config.gz..."
        if [[ -f /proc/config.gz ]]; then
            config_file="/proc/config.gz"
        else
            log_error "Não foi possível verificar configuração do kernel"
            exit 1
        fi
    fi

    local check_config
    if [[ "$config_file" == *.gz ]]; then
        check_config="zgrep"
    else
        check_config="grep"
    fi

    local required_configs=(
        "CONFIG_LIVEPATCH"
        "CONFIG_KALLSYMS_ALL"
        "CONFIG_MODULES"
        "CONFIG_MODULE_SIG"
    )

    local all_ok=true
    for cfg in "${required_configs[@]}"; do
        if $check_config -q "${cfg}=y" "$config_file" 2>/dev/null; then
            log_info "  ✓ ${cfg}=y"
        else
            log_warn "  ✗ ${cfg} não habilitado ou não encontrado"
            all_ok=false
        fi
    done

    if [[ "$all_ok" == "false" ]]; then
        log_warn "Algumas configurações de kernel podem estar ausentes."
        log_warn "O livepatch pode não funcionar corretamente neste kernel."
        read -rp "Deseja continuar mesmo assim? [y/N] " answer
        if [[ ! "$answer" =~ ^[Yy]$ ]]; then
            exit 1
        fi
    fi
}

check_disk_space() {
    local required_gb=20
    local available_gb
    available_gb=$(df -BG /usr/src | awk 'NR==2 {print $4}' | tr -d 'G')

    if (( available_gb < required_gb )); then
        log_error "Espaço em disco insuficiente: ${available_gb}GB disponível, ${required_gb}GB necessário"
        exit 1
    fi
    log_info "Espaço em disco OK: ${available_gb}GB disponível"
}

install_build_dependencies() {
    log_info "Atualizando lista de pacotes..."
    apt-get update -qq

    log_info "Instalando dependências de build..."
    apt-get install -y --no-install-recommends \
        build-essential \
        devscripts \
        ccache \
        gawk \
        libelf-dev \
        libssl-dev \
        libncurses-dev \
        bison \
        flex \
        bc \
        dwarves \
        pkg-config \
        zstd \
        cpio \
        kmod \
        rsync \
        wget \
        curl \
        git \
        dpkg-dev \
        fakeroot

    log_info "Dependências de build instaladas"
}

install_kpatch() {
    if command -v kpatch &>/dev/null; then
        log_info "kpatch já está instalado: $(kpatch --version 2>/dev/null || echo 'versão desconhecida')"
        return
    fi

    log_info "Tentando instalar kpatch via apt..."
    if apt-get install -y kpatch kpatch-build 2>/dev/null; then
        log_info "kpatch instalado via apt"
        return
    fi

    log_warn "kpatch não disponível via apt, compilando do source..."
    install_kpatch_from_source
}

install_kpatch_from_source() {
    local kpatch_dir="/opt/kpatch"
    local kpatch_repo="https://github.com/dynup/kpatch.git"

    if [[ -d "$kpatch_dir" ]]; then
        log_info "Atualizando kpatch em $kpatch_dir..."
        cd "$kpatch_dir"
        git pull --ff-only
    else
        log_info "Clonando kpatch de $kpatch_repo..."
        git clone "$kpatch_repo" "$kpatch_dir"
        cd "$kpatch_dir"
    fi

    log_info "Compilando kpatch..."
    make clean || true
    make
    make install

    log_info "kpatch instalado do source em /usr/local/bin/"
    kpatch version 2>/dev/null || true
}

install_kernel_source() {
    local kernel_version
    kernel_version=$(uname -r)

    log_info "Instalando kernel source e debug symbols para $kernel_version..."

    apt-get install -y \
        "linux-source" \
        "linux-headers-${kernel_version}" \
        2>/dev/null || log_warn "Alguns pacotes de kernel source podem não estar disponíveis"

    local dbg_pkg="linux-image-unsigned-${kernel_version}-dbgsym"
    if ! dpkg -l "$dbg_pkg" &>/dev/null; then
        log_info "Habilitando repositório ddebs para debug symbols..."
        local codename
        codename=$(lsb_release -cs)

        if [[ ! -f /etc/apt/sources.list.d/ddebs.list ]]; then
            cat > /etc/apt/sources.list.d/ddebs.list <<EOF
deb http://ddebs.ubuntu.com ${codename} main restricted universe multiverse
deb http://ddebs.ubuntu.com ${codename}-updates main restricted universe multiverse
EOF
            apt-key adv --keyserver keyserver.ubuntu.com --recv-keys C8CAB6595FDFF622 2>/dev/null || true
            apt-get update -qq
        fi

        apt-get install -y "$dbg_pkg" 2>/dev/null \
            || log_warn "Debug symbols ($dbg_pkg) não disponíveis. O kpatch-build pode precisar deles."
    fi

    local source_archive
    source_archive=$(find /usr/src -maxdepth 1 -name "linux-source-*.tar.*" 2>/dev/null | head -1)
    if [[ -n "$source_archive" ]]; then
        local extract_dir="/usr/src/linux-source-${kernel_version}"
        if [[ ! -d "$extract_dir" ]]; then
            log_info "Extraindo kernel source de $source_archive..."
            mkdir -p "$extract_dir"
            tar -xf "$source_archive" -C /usr/src/ --strip-components=0
        fi
        log_info "Kernel source disponível em $extract_dir"
    fi
}

setup_working_directories() {
    local dirs=(
        "/opt/livepatch/patches"
        "/opt/livepatch/artifacts"
        "/opt/livepatch/logs"
        "/opt/livepatch/config"
    )

    for dir in "${dirs[@]}"; do
        mkdir -p "$dir"
        log_info "Diretório criado: $dir"
    done

    if [[ ! -f /opt/livepatch/config/livepatch.conf ]]; then
        cat > /opt/livepatch/config/livepatch.conf <<'CONF'
# Configuração do ambiente livepatch
KPATCH_BUILD_DIR="/opt/livepatch/build"
PATCHES_DIR="/opt/livepatch/patches"
ARTIFACTS_DIR="/opt/livepatch/artifacts"
LOGS_DIR="/opt/livepatch/logs"

# Repositório APT
APT_REPO_DIR="/opt/livepatch/apt-repo"
APT_REPO_DISTRIBUTION="livepatch"
APT_REPO_COMPONENT="main"

# Signing
SIGNING_KEY_DIR="/opt/livepatch/signing"
SIGNING_KEY_PRIV="${SIGNING_KEY_DIR}/livepatch-signing.priv"
SIGNING_KEY_CERT="${SIGNING_KEY_DIR}/livepatch-signing.x509"

# Build
MAX_PARALLEL_BUILDS=2
BUILD_TIMEOUT=3600
CONF
        log_info "Arquivo de configuração criado em /opt/livepatch/config/livepatch.conf"
    fi
}

print_summary() {
    echo ""
    echo "=============================================="
    echo " Setup do ambiente kpatch concluído"
    echo "=============================================="
    echo ""
    echo "  Kernel:       $(uname -r)"
    echo "  kpatch:       $(command -v kpatch 2>/dev/null || echo 'não encontrado')"
    echo "  kpatch-build: $(command -v kpatch-build 2>/dev/null || echo 'não encontrado')"
    echo "  Config:       /opt/livepatch/config/livepatch.conf"
    echo "  Patches:      /opt/livepatch/patches/"
    echo "  Artefatos:    /opt/livepatch/artifacts/"
    echo ""
    echo "  Próximos passos:"
    echo "    1. Coloque patches (.diff/.patch) em /opt/livepatch/patches/"
    echo "    2. Execute: ./scripts/build-livepatch.sh --cve CVE-XXXX --patch <patch>"
    echo "    3. Ou use Docker: docker build -t kpatch-builder docker/"
    echo ""
}

main() {
    echo "=============================================="
    echo " Setup do ambiente kpatch para Ubuntu"
    echo "=============================================="
    echo ""

    check_root
    check_ubuntu
    check_disk_space
    check_kernel_livepatch_support
    install_build_dependencies
    install_kpatch
    install_kernel_source
    setup_working_directories
    print_summary
}

main "$@"
