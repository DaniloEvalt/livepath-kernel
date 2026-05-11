#!/usr/bin/env bash
set -euo pipefail

# Gera par de chaves (privada + certificado X.509) para assinatura
# de módulos de kernel livepatch.
#
# As chaves geradas são usadas com o script sign-file do kernel
# para assinar módulos .ko antes da distribuição.

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
KEY_DIR="${KEY_OUTPUT_DIR:-${SCRIPT_DIR}/keys}"
KEY_NAME="${KEY_NAME:-livepatch-signing}"
KEY_DAYS="${KEY_DAYS:-3650}"

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }

usage() {
    cat <<EOF
Uso: $(basename "$0") [opções]

Gera chaves de assinatura para módulos kernel livepatch.

Opções:
    --output DIR         Diretório de saída (default: ./keys)
    --name NAME          Nome base das chaves (default: livepatch-signing)
    --days DAYS          Validade do certificado em dias (default: 3650)
    --org ORGANIZATION   Nome da organização para o certificado
    --cn COMMON_NAME     Common Name para o certificado
    -h, --help           Ajuda

Saída:
    <output>/<name>.priv     Chave privada RSA 4096 (PROTEJA COM CUIDADO)
    <output>/<name>.x509     Certificado X.509 (pode ser distribuído)
    <output>/<name>.cnf      Configuração OpenSSL usada
EOF
    exit 0
}

ORGANIZATION="Livepatch Signing Authority"
COMMON_NAME="Livepatch Module Signing Key"

parse_args() {
    while [[ $# -gt 0 ]]; do
        case "$1" in
            --output) KEY_DIR="$2"; shift 2 ;;
            --name)   KEY_NAME="$2"; shift 2 ;;
            --days)   KEY_DAYS="$2"; shift 2 ;;
            --org)    ORGANIZATION="$2"; shift 2 ;;
            --cn)     COMMON_NAME="$2"; shift 2 ;;
            -h|--help) usage ;;
            *)        log_error "Opção desconhecida: $1"; exit 1 ;;
        esac
    done
}

check_dependencies() {
    if ! command -v openssl &>/dev/null; then
        log_error "openssl não encontrado. Instale: sudo apt install openssl"
        exit 1
    fi
}

generate_openssl_config() {
    local config_file="${KEY_DIR}/${KEY_NAME}.cnf"

    cat > "$config_file" <<EOF
[ req ]
default_bits = 4096
distinguished_name = req_distinguished_name
prompt = no
string_mask = utf8only
x509_extensions = myexts

[ req_distinguished_name ]
O = ${ORGANIZATION}
CN = ${COMMON_NAME}
emailAddress = livepatch@internal

[ myexts ]
basicConstraints = critical,CA:FALSE
keyUsage = digitalSignature
subjectKeyIdentifier = hash
authorityKeyIdentifier = keyid
EOF
    log_info "Configuração OpenSSL criada: $config_file"
    echo "$config_file"
}

generate_keys() {
    local priv_key="${KEY_DIR}/${KEY_NAME}.priv"
    local cert="${KEY_DIR}/${KEY_NAME}.x509"
    local config_file

    mkdir -p "$KEY_DIR"

    if [[ -f "$priv_key" ]]; then
        log_warn "Chave privada já existe: $priv_key"
        read -rp "Sobrescrever? [y/N] " answer
        if [[ ! "$answer" =~ ^[Yy]$ ]]; then
            log_info "Operação cancelada"
            exit 0
        fi
        local backup="${priv_key}.bak.$(date +%Y%m%d%H%M%S)"
        cp "$priv_key" "$backup"
        cp "$cert" "${cert}.bak.$(date +%Y%m%d%H%M%S)" 2>/dev/null || true
        log_info "Backup criado: $backup"
    fi

    config_file=$(generate_openssl_config)

    log_info "Gerando chave RSA 4096 bits..."
    openssl req -new -nodes -utf8 -sha256 \
        -days "$KEY_DAYS" \
        -batch -x509 \
        -config "$config_file" \
        -outform PEM \
        -out "$cert" \
        -keyout "$priv_key"

    chmod 400 "$priv_key"
    chmod 444 "$cert"

    log_info "Chaves geradas com sucesso:"
    log_info "  Chave privada:  $priv_key (PROTEJA!)"
    log_info "  Certificado:    $cert"
    log_info "  Validade:       $KEY_DAYS dias"
    echo ""

    log_info "Informações do certificado:"
    openssl x509 -in "$cert" -noout -subject -dates -fingerprint -sha256
    echo ""

    log_warn "IMPORTANTE: A chave privada ($priv_key) deve ser"
    log_warn "armazenada em local seguro (vault, HSM, etc.)."
    log_warn "Nunca commite a chave privada em repositórios de código!"
}

generate_enrollment_script() {
    local enroll_script="${KEY_DIR}/enroll-key.sh"
    local cert="${KEY_DIR}/${KEY_NAME}.x509"

    cat > "$enroll_script" <<ENROLL
#!/usr/bin/env bash
set -euo pipefail

# Inscreve o certificado de assinatura no keyring do kernel
# para que módulos assinados sejam aceitos.
# Execute como root nos servidores que receberão livepatches.

CERT_FILE="\${1:-${cert}}"

if [[ \$EUID -ne 0 ]]; then
    echo "Execute como root"
    exit 1
fi

if [[ ! -f "\$CERT_FILE" ]]; then
    echo "Certificado não encontrado: \$CERT_FILE"
    exit 1
fi

# Método 1: via mokutil (UEFI Secure Boot)
if command -v mokutil &>/dev/null; then
    echo "Inscrevendo via MOK (requer reboot)..."
    mokutil --import "\$CERT_FILE"
    echo "Reboot necessário para completar inscrição MOK"
fi

# Método 2: via keyctl (runtime, não persiste reboot)
if command -v keyctl &>/dev/null; then
    echo "Inscrevendo via keyring do kernel..."
    keyctl padd asymmetric "livepatch-signing" %:.builtin_trusted_keys < "\$CERT_FILE" 2>/dev/null \
        || keyctl padd asymmetric "livepatch-signing" %:.secondary_trusted_keys < "\$CERT_FILE" 2>/dev/null \
        || echo "WARN: Inscrição via keyctl não suportada neste kernel"
fi

# Método 3: copiar para /etc/keys (para kernels que leem deste diretório)
mkdir -p /etc/keys
cp "\$CERT_FILE" /etc/keys/livepatch-signing.x509
echo "Certificado copiado para /etc/keys/"

echo "Inscrição concluída"
ENROLL
    chmod +x "$enroll_script"
    log_info "Script de enrollment criado: $enroll_script"
}

main() {
    parse_args "$@"
    check_dependencies

    echo "=============================================="
    echo " Geração de Chaves de Assinatura"
    echo " para Módulos Kernel Livepatch"
    echo "=============================================="
    echo ""

    generate_keys
    generate_enrollment_script

    echo ""
    echo "Próximos passos:"
    echo "  1. Proteja a chave privada: ${KEY_DIR}/${KEY_NAME}.priv"
    echo "  2. Distribua o certificado para os servidores:"
    echo "     scp ${KEY_DIR}/${KEY_NAME}.x509 user@server:/etc/keys/"
    echo "  3. Inscreva o certificado nos servidores:"
    echo "     ${KEY_DIR}/enroll-key.sh"
    echo "  4. Assine módulos com:"
    echo "     sign-file sha256 ${KEY_DIR}/${KEY_NAME}.priv ${KEY_DIR}/${KEY_NAME}.x509 modulo.ko"
    echo ""
}

main "$@"
