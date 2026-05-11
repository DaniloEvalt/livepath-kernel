#!/usr/bin/env bash
set -euo pipefail

RED='\033[0;31m'
GREEN='\033[0;32m'
YELLOW='\033[1;33m'
NC='\033[0m'

log_info()  { echo -e "${GREEN}[INFO]${NC} $(date '+%H:%M:%S') $*"; }
log_warn()  { echo -e "${YELLOW}[WARN]${NC} $(date '+%H:%M:%S') $*"; }
log_error() { echo -e "${RED}[ERROR]${NC} $(date '+%H:%M:%S') $*"; }

CVE_ID="${CVE_ID:-}"
PATCH_FILE="${PATCH_FILE:-}"
KERNEL_VERSION="${KERNEL_VERSION:-}"
KERNEL_SOURCE="${KERNEL_SOURCE:-/build/source}"
KERNEL_CONFIG="${KERNEL_CONFIG:-/build/config/.config}"
SIGN_MODULE="${SIGN_MODULE:-false}"
CREATE_DEB="${CREATE_DEB:-false}"

show_help() {
    cat <<EOF
Uso: docker run kpatch-builder [opções]

Variáveis de ambiente:
    CVE_ID          ID do CVE (obrigatório)
    PATCH_FILE      Caminho do patch dentro do container (obrigatório)
    KERNEL_VERSION  Versão do kernel alvo (obrigatório)
    KERNEL_SOURCE   Caminho do kernel source (default: /build/source)
    KERNEL_CONFIG   Caminho do kernel config (default: /build/config/.config)
    SIGN_MODULE     Assinar módulo (true/false, default: false)
    CREATE_DEB      Criar pacote .deb (true/false, default: false)

Volumes esperados:
    /build/patches  Patches .diff/.patch
    /build/source   Kernel source tree
    /build/config   Kernel config (.config)
    /build/artifacts Saída dos artefatos

Exemplo:
    docker run --rm \\
        -v /usr/src/linux-source-5.15.0:/build/source:ro \\
        -v /boot:/build/config:ro \\
        -v ./patches:/build/patches:ro \\
        -v ./artifacts:/build/artifacts \\
        -e CVE_ID=CVE-2026-1234 \\
        -e PATCH_FILE=/build/patches/fix.patch \\
        -e KERNEL_VERSION=5.15.0-100-generic \\
        -e KERNEL_CONFIG=/build/config/config-5.15.0-100-generic \\
        kpatch-builder
EOF
}

validate_inputs() {
    if [[ -z "$CVE_ID" ]]; then
        log_error "CVE_ID não definido"
        show_help
        exit 1
    fi

    if [[ -z "$PATCH_FILE" ]]; then
        log_error "PATCH_FILE não definido"
        show_help
        exit 1
    fi

    if [[ ! -f "$PATCH_FILE" ]]; then
        if [[ -f "/build/patches/$PATCH_FILE" ]]; then
            PATCH_FILE="/build/patches/$PATCH_FILE"
        else
            log_error "Patch não encontrado: $PATCH_FILE"
            exit 1
        fi
    fi

    if [[ -z "$KERNEL_VERSION" ]]; then
        log_error "KERNEL_VERSION não definido"
        exit 1
    fi

    if [[ ! -d "$KERNEL_SOURCE" ]] || [[ -z "$(ls -A "$KERNEL_SOURCE" 2>/dev/null)" ]]; then
        log_error "Kernel source não encontrado em $KERNEL_SOURCE"
        log_error "Monte o volume: -v /usr/src/linux-source-X.X:/build/source:ro"
        exit 1
    fi
}

build_livepatch() {
    local module_name="livepatch-${CVE_ID}"
    local build_log="/build/artifacts/${module_name}-build.log"

    log_info "========================================="
    log_info " Docker kpatch-build"
    log_info "========================================="
    log_info "  CVE:     $CVE_ID"
    log_info "  Patch:   $PATCH_FILE"
    log_info "  Kernel:  $KERNEL_VERSION"
    log_info "  Source:  $KERNEL_SOURCE"
    log_info "========================================="

    local kpatch_args=(
        -n "$module_name"
        -v "$KERNEL_VERSION"
        -s "$KERNEL_SOURCE"
    )

    if [[ -f "$KERNEL_CONFIG" ]]; then
        kpatch_args+=(-c "$KERNEL_CONFIG")
    fi

    kpatch_args+=("$PATCH_FILE")

    log_info "Executando: kpatch-build ${kpatch_args[*]}"

    if kpatch-build "${kpatch_args[@]}" 2>&1 | tee "$build_log"; then
        local ko_file
        ko_file=$(find /build -name "${module_name}*.ko" -print -quit 2>/dev/null)
        if [[ -z "$ko_file" ]]; then
            ko_file=$(find /tmp -maxdepth 3 -name "${module_name}*.ko" -print -quit 2>/dev/null)
        fi
        if [[ -z "$ko_file" ]]; then
            ko_file=$(find . -maxdepth 2 -name "*.ko" -print -quit 2>/dev/null)
        fi

        if [[ -n "$ko_file" ]]; then
            cp "$ko_file" "/build/artifacts/"
            log_info "Módulo criado: /build/artifacts/$(basename "$ko_file")"
        else
            log_error "Módulo .ko não encontrado após build bem-sucedido"
            exit 1
        fi
    else
        log_error "kpatch-build falhou. Log: $build_log"
        exit 1
    fi
}

maybe_sign_module() {
    if [[ "$SIGN_MODULE" != "true" ]]; then
        return
    fi

    local priv_key="/build/signing/livepatch-signing.priv"
    local cert="/build/signing/livepatch-signing.x509"
    local sign_file

    sign_file=$(find /usr/src -name "sign-file" -type f 2>/dev/null | head -1)
    if [[ -z "$sign_file" ]]; then
        sign_file=$(find /build/source -name "sign-file" -type f 2>/dev/null | head -1)
    fi

    if [[ -z "$sign_file" ]] || [[ ! -f "$priv_key" ]] || [[ ! -f "$cert" ]]; then
        log_warn "Assinatura não disponível (faltam chaves ou sign-file)"
        return
    fi

    local ko_file
    ko_file=$(find /build/artifacts -name "livepatch-${CVE_ID}*.ko" -print -quit)
    if [[ -n "$ko_file" ]]; then
        log_info "Assinando módulo: $(basename "$ko_file")"
        "$sign_file" sha256 "$priv_key" "$cert" "$ko_file"
        log_info "Módulo assinado"
    fi
}

maybe_create_deb() {
    if [[ "$CREATE_DEB" != "true" ]]; then
        return
    fi

    local ko_file
    ko_file=$(find /build/artifacts -name "livepatch-${CVE_ID}*.ko" -print -quit)

    if [[ -z "$ko_file" ]]; then
        log_warn "Módulo .ko não encontrado para empacotamento"
        return
    fi

    local pkg_name="livepatch-${CVE_ID,,}"
    local pkg_version="1.0.0-$(date +%Y%m%d%H%M%S)"
    local arch
    arch=$(dpkg --print-architecture)
    local pkg_dir="/tmp/deb-build/${pkg_name}_${pkg_version}"

    mkdir -p "${pkg_dir}/DEBIAN"
    mkdir -p "${pkg_dir}/lib/modules/${KERNEL_VERSION}/livepatch"
    mkdir -p "${pkg_dir}/usr/share/doc/${pkg_name}"

    cp "$ko_file" "${pkg_dir}/lib/modules/${KERNEL_VERSION}/livepatch/"

    cat > "${pkg_dir}/DEBIAN/control" <<EOF
Package: ${pkg_name}
Version: ${pkg_version}
Section: kernel
Priority: important
Architecture: ${arch}
Depends: kpatch
Maintainer: Livepatch Team <livepatch@internal>
Description: Kernel livepatch for ${CVE_ID}
 Livepatch module for kernel ${KERNEL_VERSION}.
EOF

    cat > "${pkg_dir}/DEBIAN/postinst" <<'POSTINST'
#!/bin/bash
set -e
KERNEL_VERSION=$(uname -r)
MODULE=$(find "/lib/modules/${KERNEL_VERSION}/livepatch" -name "livepatch-*.ko" -print -quit 2>/dev/null)
if [[ -n "$MODULE" ]]; then
    kpatch load "$MODULE" || true
fi
exit 0
POSTINST
    chmod 755 "${pkg_dir}/DEBIAN/postinst"

    cat > "${pkg_dir}/DEBIAN/prerm" <<'PRERM'
#!/bin/bash
set -e
KERNEL_VERSION=$(uname -r)
MODULE=$(find "/lib/modules/${KERNEL_VERSION}/livepatch" -name "livepatch-*.ko" -print -quit 2>/dev/null)
if [[ -n "$MODULE" ]]; then
    kpatch unload "$(basename "$MODULE" .ko)" 2>/dev/null || true
fi
exit 0
PRERM
    chmod 755 "${pkg_dir}/DEBIAN/prerm"

    dpkg-deb --build "$pkg_dir" "/build/artifacts/${pkg_name}_${pkg_version}_${arch}.deb"
    log_info "Pacote .deb criado: ${pkg_name}_${pkg_version}_${arch}.deb"
    rm -rf /tmp/deb-build
}

generate_metadata() {
    local ko_file
    ko_file=$(find /build/artifacts -name "livepatch-${CVE_ID}*.ko" -print -quit)

    cat > "/build/artifacts/livepatch-${CVE_ID}-metadata.json" <<EOF
{
    "cve_id": "${CVE_ID}",
    "kernel_version": "${KERNEL_VERSION}",
    "build_date": "$(date -u '+%Y-%m-%dT%H:%M:%SZ')",
    "module_file": "$(basename "$ko_file" 2>/dev/null || echo 'N/A')",
    "module_sha256": "$(sha256sum "$ko_file" 2>/dev/null | awk '{print $1}' || echo 'N/A')",
    "signed": ${SIGN_MODULE},
    "deb_package": ${CREATE_DEB},
    "builder_image": "kpatch-builder",
    "kpatch_version": "$(kpatch version 2>/dev/null || echo 'unknown')"
}
EOF
    log_info "Metadata gerada: livepatch-${CVE_ID}-metadata.json"
}

main() {
    if [[ "${1:-}" == "--help" ]] || [[ "${1:-}" == "-h" ]]; then
        show_help
        exit 0
    fi

    validate_inputs
    build_livepatch
    maybe_sign_module
    maybe_create_deb
    generate_metadata

    log_info "========================================="
    log_info " Build finalizado com sucesso"
    log_info "========================================="
    ls -la /build/artifacts/livepatch-"${CVE_ID}"* 2>/dev/null || true
}

main "$@"
