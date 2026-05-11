#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
CONFIG_FILE="/opt/livepatch/config/livepatch.conf"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $(date '+%Y-%m-%d %H:%M:%S') $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $(date '+%Y-%m-%d %H:%M:%S') $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $(date '+%Y-%m-%d %H:%M:%S') $*"; }

CVE_ID=""
PATCH_FILE=""
KERNEL_VERSION=""
OUTPUT_DIR=""
SIGN_MODULE=false
DEB_PACKAGE=false

usage() {
    cat <<EOF
Uso: $(basename "$0") [opções]

Opções:
    --cve ID             ID do CVE (ex: CVE-2026-1234) [obrigatório]
    --patch FILE         Caminho do arquivo .patch/.diff [obrigatório]
    --kernel VERSION     Versão do kernel alvo (default: kernel atual)
    --output DIR         Diretório de saída (default: /opt/livepatch/artifacts)
    --sign               Assinar o módulo após build
    --deb                Gerar pacote .deb
    -h, --help           Mostrar esta ajuda

Exemplos:
    $(basename "$0") --cve CVE-2026-1234 --patch /tmp/fix.patch
    $(basename "$0") --cve CVE-2026-1234 --patch /tmp/fix.patch --sign --deb
    $(basename "$0") --cve CVE-2026-1234 --patch /tmp/fix.patch --kernel 5.15.0-100-generic
EOF
    exit 0
}

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --cve)      CVE_ID="$2"; shift 2 ;;
            --patch)    PATCH_FILE="$2"; shift 2 ;;
            --kernel)   KERNEL_VERSION="$2"; shift 2 ;;
            --output)   OUTPUT_DIR="$2"; shift 2 ;;
            --sign)     SIGN_MODULE=true; shift ;;
            --deb)      DEB_PACKAGE=true; shift ;;
            -h|--help)  usage ;;
            *)          log_error "Opção desconhecida: $1"; usage ;;
        esac
    done

    if [[ -z "$CVE_ID" ]]; then
        log_error "--cve é obrigatório"
        exit 1
    fi
    if [[ -z "$PATCH_FILE" ]]; then
        log_error "--patch é obrigatório"
        exit 1
    fi
    if [[ ! -f "$PATCH_FILE" ]]; then
        log_error "Arquivo de patch não encontrado: $PATCH_FILE"
        exit 1
    fi

    KERNEL_VERSION="${KERNEL_VERSION:-$(uname -r)}"
    OUTPUT_DIR="${OUTPUT_DIR:-/opt/livepatch/artifacts}"
}

load_config() {
    if [[ -f "$CONFIG_FILE" ]]; then
        # shellcheck source=/dev/null
        source "$CONFIG_FILE"
    fi
}

find_kernel_source() {
    local src_dirs=(
        "/usr/src/linux-source-${KERNEL_VERSION}"
        "/usr/src/linux-source-$(echo "$KERNEL_VERSION" | cut -d'-' -f1)"
        "/usr/src/linux-headers-${KERNEL_VERSION}"
    )

    for dir in "${src_dirs[@]}"; do
        if [[ -d "$dir" ]]; then
            echo "$dir"
            return 0
        fi
    done

    local source_tar
    source_tar=$(find /usr/src -maxdepth 1 -name "linux-source-*.tar.*" 2>/dev/null | head -1)
    if [[ -n "$source_tar" ]]; then
        local extract_dir="/usr/src/linux-source-extracted"
        log_info "Extraindo kernel source de $source_tar..."
        mkdir -p "$extract_dir"
        tar -xf "$source_tar" -C "$extract_dir" --strip-components=1
        echo "$extract_dir"
        return 0
    fi

    log_error "Kernel source não encontrado para versão $KERNEL_VERSION"
    log_error "Execute: sudo apt install linux-source"
    return 1
}

find_kernel_config() {
    local config_paths=(
        "/boot/config-${KERNEL_VERSION}"
        "/proc/config.gz"
    )

    for cfg in "${config_paths[@]}"; do
        if [[ -f "$cfg" ]]; then
            echo "$cfg"
            return 0
        fi
    done

    log_error "Kernel config não encontrado para $KERNEL_VERSION"
    return 1
}

build_livepatch() {
    local kernel_src config_file module_name build_log

    kernel_src=$(find_kernel_source)
    config_file=$(find_kernel_config)
    module_name="livepatch-${CVE_ID}"
    build_log="${OUTPUT_DIR}/${module_name}-build.log"

    mkdir -p "$OUTPUT_DIR"

    log_info "========================================="
    log_info " Building livepatch module"
    log_info "========================================="
    log_info "  CVE:           $CVE_ID"
    log_info "  Patch:         $PATCH_FILE"
    log_info "  Kernel:        $KERNEL_VERSION"
    log_info "  Kernel Source: $kernel_src"
    log_info "  Config:        $config_file"
    log_info "  Output:        $OUTPUT_DIR"
    log_info "========================================="

    log_info "Executando kpatch-build..."

    if kpatch-build \
        -s "$kernel_src" \
        -c "$config_file" \
        -v "$KERNEL_VERSION" \
        -n "$module_name" \
        "$PATCH_FILE" \
        2>&1 | tee "$build_log"; then

        local ko_file
        ko_file=$(find . -maxdepth 1 -name "${module_name}*.ko" -print -quit)
        if [[ -z "$ko_file" ]]; then
            ko_file=$(find /tmp -maxdepth 2 -name "${module_name}*.ko" -print -quit 2>/dev/null)
        fi

        if [[ -n "$ko_file" ]]; then
            mv "$ko_file" "${OUTPUT_DIR}/"
            log_info "Módulo criado: ${OUTPUT_DIR}/$(basename "$ko_file")"
        else
            log_error "Módulo .ko não encontrado após build"
            exit 1
        fi
    else
        log_error "kpatch-build falhou. Verifique o log: $build_log"
        exit 1
    fi
}

sign_module() {
    if [[ "$SIGN_MODULE" != "true" ]]; then
        return
    fi

    local signing_key="${SIGNING_KEY_PRIV:-/opt/livepatch/signing/livepatch-signing.priv}"
    local signing_cert="${SIGNING_KEY_CERT:-/opt/livepatch/signing/livepatch-signing.x509}"
    local sign_tool="/usr/src/linux-headers-${KERNEL_VERSION}/scripts/sign-file"

    if [[ ! -f "$signing_key" ]] || [[ ! -f "$signing_cert" ]]; then
        log_warn "Chaves de assinatura não encontradas. Execute scripts/generate-signing-keys.sh primeiro."
        return
    fi

    if [[ ! -x "$sign_tool" ]]; then
        sign_tool=$(find /usr/src -name "sign-file" -type f 2>/dev/null | head -1)
        if [[ -z "$sign_tool" ]]; then
            log_warn "sign-file não encontrado. Módulo não será assinado."
            return
        fi
    fi

    local ko_file
    ko_file=$(find "${OUTPUT_DIR}" -name "livepatch-${CVE_ID}*.ko" -print -quit)

    if [[ -n "$ko_file" ]]; then
        log_info "Assinando módulo: $ko_file"
        "$sign_tool" sha256 "$signing_key" "$signing_cert" "$ko_file"
        log_info "Módulo assinado com sucesso"
    fi
}

create_deb_package() {
    if [[ "$DEB_PACKAGE" != "true" ]]; then
        return
    fi

    local ko_file module_name pkg_name pkg_version pkg_dir
    ko_file=$(find "${OUTPUT_DIR}" -name "livepatch-${CVE_ID}*.ko" -print -quit)

    if [[ -z "$ko_file" ]]; then
        log_error "Módulo .ko não encontrado para empacotamento"
        return
    fi

    module_name=$(basename "$ko_file" .ko)
    pkg_name="livepatch-${CVE_ID,,}"
    pkg_version="1.0.0-$(date +%Y%m%d%H%M%S)"
    pkg_dir="${OUTPUT_DIR}/deb-build/${pkg_name}_${pkg_version}"

    log_info "Criando pacote .deb: ${pkg_name}_${pkg_version}"

    mkdir -p "${pkg_dir}/DEBIAN"
    mkdir -p "${pkg_dir}/lib/modules/${KERNEL_VERSION}/livepatch"
    mkdir -p "${pkg_dir}/usr/share/doc/${pkg_name}"

    cp "$ko_file" "${pkg_dir}/lib/modules/${KERNEL_VERSION}/livepatch/"

    cat > "${pkg_dir}/DEBIAN/control" <<EOF
Package: ${pkg_name}
Version: ${pkg_version}
Section: kernel
Priority: important
Architecture: $(dpkg --print-architecture)
Depends: kpatch
Maintainer: Livepatch Team <livepatch@internal>
Description: Kernel livepatch for ${CVE_ID}
 Livepatch module that fixes ${CVE_ID} for kernel ${KERNEL_VERSION}.
 Applied via kpatch without requiring a reboot.
EOF

    cat > "${pkg_dir}/DEBIAN/postinst" <<'POSTINST'
#!/bin/bash
set -e

KERNEL_VERSION=$(uname -r)
MODULE_DIR="/lib/modules/${KERNEL_VERSION}/livepatch"
MODULE=$(find "$MODULE_DIR" -name "livepatch-*.ko" -print -quit 2>/dev/null)

if [[ -n "$MODULE" ]]; then
    echo "Carregando livepatch module: $(basename "$MODULE")"
    kpatch load "$MODULE" || true
fi

exit 0
POSTINST
    chmod 755 "${pkg_dir}/DEBIAN/postinst"

    cat > "${pkg_dir}/DEBIAN/prerm" <<'PRERM'
#!/bin/bash
set -e

KERNEL_VERSION=$(uname -r)
MODULE_DIR="/lib/modules/${KERNEL_VERSION}/livepatch"
MODULE=$(find "$MODULE_DIR" -name "livepatch-*.ko" -print -quit 2>/dev/null)

if [[ -n "$MODULE" ]]; then
    MODULE_NAME=$(basename "$MODULE" .ko)
    echo "Descarregando livepatch module: $MODULE_NAME"
    kpatch unload "$MODULE_NAME" 2>/dev/null || true
fi

exit 0
PRERM
    chmod 755 "${pkg_dir}/DEBIAN/prerm"

    cat > "${pkg_dir}/usr/share/doc/${pkg_name}/changelog" <<EOF
${pkg_name} (${pkg_version}) livepatch; urgency=high

  * Livepatch para ${CVE_ID}
  * Kernel alvo: ${KERNEL_VERSION}
  * Build: $(date -u '+%Y-%m-%d %H:%M:%S UTC')

 -- Livepatch Team <livepatch@internal>  $(date -R)
EOF

    dpkg-deb --build "$pkg_dir" "${OUTPUT_DIR}/${pkg_name}_${pkg_version}_$(dpkg --print-architecture).deb"
    log_info "Pacote criado: ${OUTPUT_DIR}/${pkg_name}_${pkg_version}_$(dpkg --print-architecture).deb"

    rm -rf "${OUTPUT_DIR}/deb-build"
}

main() {
    parse_args "$@"
    load_config
    build_livepatch
    sign_module
    create_deb_package

    echo ""
    log_info "========================================="
    log_info " Build concluído com sucesso"
    log_info "========================================="
    log_info "Artefatos em: $OUTPUT_DIR"
    ls -la "${OUTPUT_DIR}"/livepatch-"${CVE_ID}"* 2>/dev/null || true
    echo ""
}

main "$@"
