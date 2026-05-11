FROM ubuntu:22.04

LABEL maintainer="Livepatch Team <livepatch@internal>"
LABEL description="Ambiente reprodutível para build de kernel livepatches com kpatch"

ENV DEBIAN_FRONTEND=noninteractive
ENV LANG=C.UTF-8
ENV LC_ALL=C.UTF-8

RUN apt-get update && apt-get install -y --no-install-recommends \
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
    fakeroot \
    gnupg2 \
    lsb-release \
    software-properties-common \
    ca-certificates \
    python3 \
    python3-pip \
    && rm -rf /var/lib/apt/lists/*

RUN git clone --depth 1 https://github.com/dynup/kpatch.git /opt/kpatch \
    && cd /opt/kpatch \
    && make \
    && make install \
    && rm -rf /opt/kpatch/.git

RUN mkdir -p /build/patches /build/artifacts /build/source /build/config

COPY entrypoint.sh /usr/local/bin/entrypoint.sh
RUN chmod +x /usr/local/bin/entrypoint.sh

WORKDIR /build

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
