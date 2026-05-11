#!/usr/bin/env bash
set -euo pipefail

# Publica um pacote .deb no repositório Aptly de livepatch
#
# Uso: ./publish-package.sh <pacote.deb> [--repo nome] [--distribution dist]

REPO_NAME="${APTLY_REPO:-livepatch}"
DISTRIBUTION="${APTLY_DIST:-jammy}"
INCOMING_DIR="/opt/livepatch/apt-repo/incoming"

RED='\033[0;31m'
GREEN='\033[0;32m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }

DEB_FILE=""

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --repo)         REPO_NAME="$2"; shift 2 ;;
            --distribution) DISTRIBUTION="$2"; shift 2 ;;
            -h|--help)
                echo "Uso: $(basename "$0") <pacote.deb> [--repo nome] [--distribution dist]"
                exit 0
                ;;
            *)
                if [[ -z "$DEB_FILE" ]]; then
                    DEB_FILE="$1"
                fi
                shift
                ;;
        esac
    done

    if [[ -z "$DEB_FILE" ]]; then
        if [[ -d "$INCOMING_DIR" ]]; then
            DEB_FILE=$(find "$INCOMING_DIR" -name "*.deb" -print -quit 2>/dev/null)
        fi
    fi

    if [[ -z "$DEB_FILE" ]] || [[ ! -f "$DEB_FILE" ]]; then
        log_error "Pacote .deb não encontrado: ${DEB_FILE:-<nenhum>}"
        log_error "Uso: $(basename "$0") <pacote.deb>"
        exit 1
    fi
}

publish() {
    local pkg_name
    pkg_name=$(dpkg-deb --field "$DEB_FILE" Package 2>/dev/null || basename "$DEB_FILE" .deb)
    local pkg_version
    pkg_version=$(dpkg-deb --field "$DEB_FILE" Version 2>/dev/null || "unknown")

    log_info "Publicando pacote: $pkg_name ($pkg_version)"
    log_info "  Arquivo: $DEB_FILE"
    log_info "  Repo:    $REPO_NAME"
    log_info "  Dist:    $DISTRIBUTION"

    log_info "Adicionando ao repositório..."
    aptly repo add "$REPO_NAME" "$DEB_FILE"

    log_info "Atualizando publicação..."
    if aptly publish list 2>/dev/null | grep -q "$REPO_NAME"; then
        aptly publish update "$DISTRIBUTION" "filesystem:livepatch:"
    else
        log_info "Publicação não encontrada, criando..."
        aptly publish repo \
            -distribution="$DISTRIBUTION" \
            "$REPO_NAME" \
            "filesystem:livepatch:"
    fi

    if [[ "$(realpath "$DEB_FILE")" == "${INCOMING_DIR}"/* ]]; then
        local processed_dir="${INCOMING_DIR}/processed"
        mkdir -p "$processed_dir"
        mv "$DEB_FILE" "$processed_dir/"
        log_info "Pacote movido para: $processed_dir/"
    fi

    log_info "Pacote $pkg_name publicado com sucesso!"
    echo ""
    echo "Nos clientes, execute:"
    echo "  sudo apt update && sudo apt install $pkg_name"
}

main() {
    parse_args "$@"
    publish
}

main "$@"
