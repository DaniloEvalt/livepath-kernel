#!/usr/bin/env bash
set -euo pipefail

# Assina um módulo de kernel livepatch com as chaves da organização.
# Requer que as chaves tenham sido geradas via generate-signing-keys.sh

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEY_DIR="${KEY_DIR:-${SCRIPT_DIR}/keys}"
KEY_NAME="${KEY_NAME:-livepatch-signing}"
PRIV_KEY="${KEY_DIR}/${KEY_NAME}.priv"
CERT="${KEY_DIR}/${KEY_NAME}.x509"
HASH_ALGO="sha256"

usage() {
    cat <<EOF
Uso: $(basename "$0") <modulo.ko> [opções]

Assina um módulo de kernel .ko com as chaves de livepatch.

Opções:
    --key-dir DIR        Diretório das chaves (default: ./keys)
    --key-name NAME      Nome base das chaves (default: livepatch-signing)
    --verify             Apenas verificar assinatura existente
    -h, --help           Ajuda
EOF
    exit 0
}

MODULE_FILE=""
VERIFY_ONLY=false

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --key-dir)   KEY_DIR="$2"; PRIV_KEY="${KEY_DIR}/${KEY_NAME}.priv"; CERT="${KEY_DIR}/${KEY_NAME}.x509"; shift 2 ;;
            --key-name)  KEY_NAME="$2"; PRIV_KEY="${KEY_DIR}/${KEY_NAME}.priv"; CERT="${KEY_DIR}/${KEY_NAME}.x509"; shift 2 ;;
            --verify)    VERIFY_ONLY=true; shift ;;
            -h|--help)   usage ;;
            *)
                if [[ -z "$MODULE_FILE" ]]; then
                    MODULE_FILE="$1"
                fi
                shift
                ;;
        esac
    done

    if [[ -z "$MODULE_FILE" ]]; then
        echo "ERROR: Caminho do módulo .ko obrigatório"
        usage
    fi
}

find_sign_file() {
    local candidates=(
        "/usr/src/linux-headers-$(uname -r)/scripts/sign-file"
    )

    for candidate in /usr/src/linux-headers-*/scripts/sign-file; do
        candidates+=("$candidate")
    done

    for sf in "${candidates[@]}"; do
        if [[ -x "$sf" ]]; then
            echo "$sf"
            return 0
        fi
    done

    if command -v sign-file &>/dev/null; then
        command -v sign-file
        return 0
    fi

    return 1
}

sign_module() {
    if [[ ! -f "$PRIV_KEY" ]]; then
        echo "ERROR: Chave privada não encontrada: $PRIV_KEY"
        echo "Execute generate-signing-keys.sh primeiro."
        exit 1
    fi

    if [[ ! -f "$CERT" ]]; then
        echo "ERROR: Certificado não encontrado: $CERT"
        exit 1
    fi

    if [[ ! -f "$MODULE_FILE" ]]; then
        echo "ERROR: Módulo não encontrado: $MODULE_FILE"
        exit 1
    fi

    local sign_file_bin
    sign_file_bin=$(find_sign_file) || {
        echo "ERROR: sign-file não encontrado."
        echo "Instale: sudo apt install linux-headers-\$(uname -r)"
        exit 1
    }

    echo "Assinando módulo..."
    echo "  Módulo:   $MODULE_FILE"
    echo "  Chave:    $PRIV_KEY"
    echo "  Cert:     $CERT"
    echo "  Hash:     $HASH_ALGO"
    echo "  Tool:     $sign_file_bin"

    "$sign_file_bin" "$HASH_ALGO" "$PRIV_KEY" "$CERT" "$MODULE_FILE"

    echo ""
    echo "Módulo assinado com sucesso."

    verify_signature
}

verify_signature() {
    echo ""
    echo "Verificando assinatura..."

    local sig_info
    sig_info=$(modinfo -F sig_id "$MODULE_FILE" 2>/dev/null || echo "")

    if [[ -n "$sig_info" ]]; then
        echo "  sig_id:    $sig_info"
        echo "  sig_key:   $(modinfo -F sig_key "$MODULE_FILE" 2>/dev/null || echo 'N/A')"
        echo "  sig_hashalgo: $(modinfo -F sig_hashalgo "$MODULE_FILE" 2>/dev/null || echo 'N/A')"
        echo "  Assinatura: PRESENTE"
    else
        echo "  Assinatura: AUSENTE"
    fi
}

main() {
    parse_args "$@"

    if [[ "$VERIFY_ONLY" == "true" ]]; then
        verify_signature
    else
        sign_module
    fi
}

main "$@"
