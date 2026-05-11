#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
PROJECT_ROOT="$(dirname "$SCRIPT_DIR")"
DOCKER_IMAGE="kpatch-builder:latest"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }

CVE_ID=""
PATCH_FILE=""
KERNEL_VERSION=""
KERNEL_SOURCE_DIR=""
SIGN="false"
DEB="false"
OUTPUT_DIR=""

usage() {
    cat <<EOF
Uso: $(basename "$0") [opções]

Build de livepatch via Docker (ambiente isolado e reprodutível).

Opções:
    --cve ID             ID do CVE (obrigatório)
    --patch FILE         Caminho do patch (obrigatório)
    --kernel VERSION     Versão do kernel (default: kernel atual)
    --source DIR         Diretório do kernel source (auto-detectado)
    --output DIR         Diretório de saída (default: ./artifacts)
    --sign               Assinar o módulo
    --deb                Gerar pacote .deb
    --build-image        Apenas construir a imagem Docker
    -h, --help           Ajuda

Exemplo:
    $(basename "$0") --cve CVE-2026-1234 --patch patches/fix.patch --deb
EOF
    exit 0
}

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --cve)          CVE_ID="$2"; shift 2 ;;
            --patch)        PATCH_FILE="$(realpath "$2")"; shift 2 ;;
            --kernel)       KERNEL_VERSION="$2"; shift 2 ;;
            --source)       KERNEL_SOURCE_DIR="$(realpath "$2")"; shift 2 ;;
            --output)       OUTPUT_DIR="$(realpath "$2")"; shift 2 ;;
            --sign)         SIGN="true"; shift ;;
            --deb)          DEB="true"; shift ;;
            --build-image)  build_docker_image; exit 0 ;;
            -h|--help)      usage ;;
            *)              log_error "Opção desconhecida: $1"; exit 1 ;;
        esac
    done

    KERNEL_VERSION="${KERNEL_VERSION:-$(uname -r)}"
    OUTPUT_DIR="${OUTPUT_DIR:-${PROJECT_ROOT}/artifacts}"

    if [[ -z "$CVE_ID" ]] || [[ -z "$PATCH_FILE" ]]; then
        log_error "--cve e --patch são obrigatórios"
        exit 1
    fi

    if [[ -z "$KERNEL_SOURCE_DIR" ]]; then
        local candidates=(
            "/usr/src/linux-source-${KERNEL_VERSION}"
            "/usr/src/linux-source-$(echo "$KERNEL_VERSION" | cut -d'-' -f1)"
        )
        for dir in "${candidates[@]}"; do
            if [[ -d "$dir" ]]; then
                KERNEL_SOURCE_DIR="$dir"
                break
            fi
        done
        if [[ -z "$KERNEL_SOURCE_DIR" ]]; then
            log_error "Kernel source não encontrado. Use --source DIR"
            exit 1
        fi
    fi
}

build_docker_image() {
    log_info "Construindo imagem Docker: $DOCKER_IMAGE"
    docker build -t "$DOCKER_IMAGE" "${PROJECT_ROOT}/docker/"
    log_info "Imagem construída: $DOCKER_IMAGE"
}

ensure_docker_image() {
    if ! docker image inspect "$DOCKER_IMAGE" &>/dev/null; then
        log_info "Imagem Docker não encontrada, construindo..."
        build_docker_image
    fi
}

run_build() {
    mkdir -p "$OUTPUT_DIR"
    local patch_dir
    patch_dir="$(dirname "$PATCH_FILE")"
    local patch_name
    patch_name="$(basename "$PATCH_FILE")"

    local docker_args=(
        docker run --rm
        -v "${KERNEL_SOURCE_DIR}:/build/source:ro"
        -v "/boot:/build/config:ro"
        -v "${patch_dir}:/build/patches:ro"
        -v "${OUTPUT_DIR}:/build/artifacts"
        -e "CVE_ID=${CVE_ID}"
        -e "PATCH_FILE=/build/patches/${patch_name}"
        -e "KERNEL_VERSION=${KERNEL_VERSION}"
        -e "KERNEL_CONFIG=/build/config/config-${KERNEL_VERSION}"
        -e "SIGN_MODULE=${SIGN}"
        -e "CREATE_DEB=${DEB}"
    )

    if [[ "$SIGN" == "true" ]] && [[ -d "${PROJECT_ROOT}/signing/keys" ]]; then
        docker_args+=(-v "${PROJECT_ROOT}/signing/keys:/build/signing:ro")
    fi

    docker_args+=("$DOCKER_IMAGE")

    log_info "Executando build no Docker..."
    "${docker_args[@]}"

    log_info "Artefatos em: $OUTPUT_DIR"
    ls -la "$OUTPUT_DIR"/livepatch-"${CVE_ID}"* 2>/dev/null || true
}

main() {
    parse_args "$@"
    ensure_docker_image
    run_build
}

main "$@"
