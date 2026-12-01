#!/bin/bash
# Envia o código da aplicação por SSH e reinicia ceo-subs.
# Não envia .env, .env.*, .git, data, backups, ops, docs, node_modules
# nem material de chave (*.pem, *.key, *.p12, *.pfx, id_rsa, id_ed25519, id_ecdsa, id_dsa).
# Não há host, IP nem caminho de chave neste arquivo: tudo vem do ambiente.
#
#   DEPLOY_HOST     obrigatório. Hostname ou endereço SSH.
#   DEPLOY_USER     padrão: ubuntu
#   DEPLOY_DIR      padrão: /home/ubuntu/ceo/subs
#   DEPLOY_SSH_KEY  opcional. Caminho da chave privada (-i).
#
# Porta, usuário padrão ou chave do agente entram pelo ~/.ssh/config.
# O usuário remoto precisa de sudo sem prompt para: systemctl restart ceo-subs
set -euo pipefail

if [[ -z "${DEPLOY_HOST:-}" ]]; then
  echo "ops/scripts/deploy.sh: defina DEPLOY_HOST (hostname ou endereço SSH)." >&2
  exit 1
fi

DEPLOY_USER="${DEPLOY_USER:-ubuntu}"
DEPLOY_DIR="${DEPLOY_DIR:-/home/ubuntu/ceo/subs}"

if [[ ! "$DEPLOY_HOST" =~ ^[A-Za-z0-9]([A-Za-z0-9.-]*[A-Za-z0-9])?$ ]]; then
  echo "ops/scripts/deploy.sh: DEPLOY_HOST inválido." >&2
  exit 1
fi
if [[ ! "$DEPLOY_USER" =~ ^[A-Za-z_][A-Za-z0-9_-]*$ ]]; then
  echo "ops/scripts/deploy.sh: DEPLOY_USER inválido." >&2
  exit 1
fi
if [[ "$DEPLOY_DIR" == "/" || ! "$DEPLOY_DIR" =~ ^/[A-Za-z0-9._/-]+$ || "$DEPLOY_DIR" == *".."* ]]; then
  echo "ops/scripts/deploy.sh: DEPLOY_DIR precisa ser um caminho absoluto simples." >&2
  exit 1
fi

command -v tar >/dev/null && command -v ssh >/dev/null || {
  echo "ops/scripts/deploy.sh: tar e ssh precisam estar no PATH." >&2
  exit 1
}

ROOT="$(cd "$(dirname "${BASH_SOURCE[0]}")/../.." && pwd)"

ssh_cmd=(ssh -o BatchMode=yes -o ConnectTimeout=20)
if [[ -n "${DEPLOY_SSH_KEY:-}" ]]; then
  if [[ ! -f "$DEPLOY_SSH_KEY" ]]; then
    echo "ops/scripts/deploy.sh: DEPLOY_SSH_KEY não é um arquivo." >&2
    exit 1
  fi
  ssh_cmd+=(-i "$DEPLOY_SSH_KEY" -o IdentitiesOnly=yes)
fi

target="${DEPLOY_USER}@${DEPLOY_HOST}"
remote_dir="$(printf '%q' "$DEPLOY_DIR")"

echo "Enviando ${ROOT} para ${target}:${DEPLOY_DIR}"

# Empacota a árvore do repositório e extrai no diretório remoto.
# Arquivos já existentes no servidor e ausentes do pacote
# (dados, ambiente, ops, docs) não são apagados.
tar -C "$ROOT" -czf - \
  --exclude='.env' \
  --exclude='.env.*' \
  --exclude='.git' \
  --exclude='data' \
  --exclude='backups' \
  --exclude='ops' \
  --exclude='docs' \
  --exclude='node_modules' \
  --exclude='*.pem' \
  --exclude='*.key' \
  --exclude='*.p12' \
  --exclude='*.pfx' \
  --exclude='id_rsa' \
  --exclude='id_ed25519' \
  --exclude='id_ecdsa' \
  --exclude='id_dsa' \
  . \
  | "${ssh_cmd[@]}" "$target" "mkdir -p ${remote_dir} && tar -xzf - -C ${remote_dir}"

"${ssh_cmd[@]}" "$target" "sudo systemctl restart ceo-subs && sleep 2 && systemctl is-active ceo-subs"
