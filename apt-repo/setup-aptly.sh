#!/usr/bin/env bash
set -euo pipefail

# Configura um repositório APT interno usando Aptly
# para distribuição de pacotes livepatch .deb

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
APTLY_ROOT="/opt/livepatch/apt-repo"
REPO_NAME="livepatch"
DISTRIBUTION="jammy"
COMPONENT="main"
ARCHITECTURES="amd64"
GPG_KEY_NAME="Livepatch APT Repository"
GPG_KEY_EMAIL="livepatch-repo@internal"
SERVE_PORT=8080

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $*"; }

check_root() {
    if [[ $EUID -ne 0 ]]; then
        log_error "Execute como root (sudo)"
        exit 1
    fi
}

install_aptly() {
    if command -v aptly &>/dev/null; then
        log_info "Aptly já instalado: $(aptly version)"
        return
    fi

    log_info "Instalando Aptly..."

    apt-get update -qq
    apt-get install -y gnupg2 wget

    wget -qO - https://www.aptly.info/pubkey.txt | apt-key add -
    echo "deb http://repo.aptly.info/ squeeze main" > /etc/apt/sources.list.d/aptly.list
    apt-get update -qq
    apt-get install -y aptly

    log_info "Aptly instalado: $(aptly version)"
}

configure_aptly() {
    local config_file="/etc/aptly.conf"

    mkdir -p "$APTLY_ROOT"/{db,pool,public,incoming}

    if [[ ! -f "$config_file" ]]; then
        cat > "$config_file" <<EOF
{
    "rootDir": "${APTLY_ROOT}",
    "downloadConcurrency": 4,
    "downloadSpeedLimit": 0,
    "architectures": ["${ARCHITECTURES}"],
    "dependencyFollowSuggests": false,
    "dependencyFollowRecommends": false,
    "dependencyFollowAllVariants": false,
    "dependencyFollowSource": false,
    "dependencyVerboseResolve": false,
    "gpgDisableSign": false,
    "gpgDisableVerify": false,
    "gpgProvider": "gpg2",
    "downloadSourcePackages": false,
    "skipLegacyPool": true,
    "ppaDistributorID": "livepatch",
    "ppaCodename": "",
    "FileSystemPublishEndpoints": {
        "livepatch": {
            "rootDir": "${APTLY_ROOT}/public",
            "linkMethod": "hardlink",
            "verifyMethod": "md5"
        }
    },
    "S3PublishEndpoints": {},
    "SwiftPublishEndpoints": {}
}
EOF
        log_info "Configuração Aptly criada: $config_file"
    fi
}

generate_gpg_key() {
    log_info "Verificando chave GPG para o repositório..."

    if gpg --list-keys "$GPG_KEY_EMAIL" &>/dev/null; then
        log_info "Chave GPG já existe para $GPG_KEY_EMAIL"
        return
    fi

    log_info "Gerando chave GPG para assinatura do repositório..."

    cat > /tmp/gpg-batch <<EOF
%no-protection
Key-Type: RSA
Key-Length: 4096
Subkey-Type: RSA
Subkey-Length: 4096
Name-Real: ${GPG_KEY_NAME}
Name-Email: ${GPG_KEY_EMAIL}
Expire-Date: 0
%commit
EOF

    gpg --batch --gen-key /tmp/gpg-batch
    rm -f /tmp/gpg-batch

    local key_id
    key_id=$(gpg --list-keys --with-colons "$GPG_KEY_EMAIL" | awk -F: '/^pub/{print $5}')

    gpg --export --armor "$GPG_KEY_EMAIL" > "${APTLY_ROOT}/public/livepatch-repo.gpg.key"
    log_info "Chave pública exportada: ${APTLY_ROOT}/public/livepatch-repo.gpg.key"
    log_info "Key ID: $key_id"
}

create_repository() {
    log_info "Criando repositório Aptly: $REPO_NAME"

    if aptly repo list -raw 2>/dev/null | grep -q "^${REPO_NAME}$"; then
        log_info "Repositório '$REPO_NAME' já existe"
        return
    fi

    aptly repo create \
        -comment="Kernel Livepatch Packages" \
        -component="$COMPONENT" \
        -distribution="$DISTRIBUTION" \
        "$REPO_NAME"

    log_info "Repositório '$REPO_NAME' criado"
}

publish_repository() {
    log_info "Publicando repositório..."

    if aptly publish list 2>/dev/null | grep -q "$REPO_NAME"; then
        log_info "Repositório já publicado, atualizando..."
        aptly publish update "$DISTRIBUTION" "filesystem:livepatch:" || true
        return
    fi

    aptly publish repo \
        -distribution="$DISTRIBUTION" \
        -component="$COMPONENT" \
        -architectures="$ARCHITECTURES" \
        "$REPO_NAME" \
        "filesystem:livepatch:"

    log_info "Repositório publicado em: ${APTLY_ROOT}/public"
}

create_systemd_service() {
    local service_file="/etc/systemd/system/aptly-serve.service"

    if [[ -f "$service_file" ]]; then
        log_info "Serviço systemd já existe"
        return
    fi

    cat > "$service_file" <<EOF
[Unit]
Description=Aptly Repository Server (Livepatch)
After=network.target

[Service]
Type=simple
User=root
ExecStart=/usr/bin/aptly serve -listen=:${SERVE_PORT} -no-lock
WorkingDirectory=${APTLY_ROOT}
Restart=always
RestartSec=5

[Install]
WantedBy=multi-user.target
EOF

    systemctl daemon-reload
    systemctl enable aptly-serve
    systemctl start aptly-serve

    log_info "Serviço aptly-serve habilitado na porta $SERVE_PORT"
}

create_nginx_config() {
    local nginx_conf="/etc/nginx/sites-available/livepatch-repo"

    if [[ ! -f "$nginx_conf" ]]; then
        cat > "$nginx_conf" <<EOF
# Nginx reverse proxy para repositório Aptly de livepatch
# Habilite com: ln -s /etc/nginx/sites-available/livepatch-repo /etc/nginx/sites-enabled/

server {
    listen 80;
    server_name repo.livepatch.internal;

    root ${APTLY_ROOT}/public;
    autoindex on;

    location / {
        try_files \$uri \$uri/ =404;
    }

    location /api/ {
        proxy_pass http://127.0.0.1:${SERVE_PORT}/api/;
    }

    access_log /var/log/nginx/livepatch-repo.access.log;
    error_log /var/log/nginx/livepatch-repo.error.log;
}
EOF
        log_info "Config Nginx criada: $nginx_conf"
        log_info "Habilite com: ln -s $nginx_conf /etc/nginx/sites-enabled/"
    fi
}

print_client_instructions() {
    echo ""
    echo "=============================================="
    echo " Repositório APT configurado"
    echo "=============================================="
    echo ""
    echo "  URL:  http://<server>:${SERVE_PORT}/"
    echo "  Repo: $REPO_NAME"
    echo "  Dist: $DISTRIBUTION"
    echo ""
    echo "  Para adicionar nos clientes:"
    echo ""
    echo "    # Importar chave GPG"
    echo "    wget -qO - http://<server>:${SERVE_PORT}/livepatch-repo.gpg.key | sudo apt-key add -"
    echo ""
    echo "    # Adicionar repositório"
    echo "    echo 'deb http://<server>:${SERVE_PORT}/ ${DISTRIBUTION} ${COMPONENT}' | \\"
    echo "        sudo tee /etc/apt/sources.list.d/livepatch.list"
    echo ""
    echo "    # Atualizar e instalar"
    echo "    sudo apt update"
    echo "    sudo apt install livepatch-cve-2026-xxxx"
    echo ""
}

main() {
    echo "=============================================="
    echo " Setup do Repositório APT (Aptly)"
    echo " para pacotes Kernel Livepatch"
    echo "=============================================="
    echo ""

    check_root
    install_aptly
    configure_aptly
    generate_gpg_key
    create_repository
    publish_repository
    create_systemd_service
    create_nginx_config
    print_client_instructions
}

main "$@"
