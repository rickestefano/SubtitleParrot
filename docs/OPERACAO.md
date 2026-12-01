# Operação

## Instância observada
- Projeto: `/home/ubuntu/ceo/subs`
- Serviço: `ceo-subs.service`, executado como ubuntu.
- Escuta local: `127.0.0.1:8790`.
- Nginx: `/etc/nginx/conf.d/subtitleparrot.conf`.
- Dados: SQLite e chave de sessão em `data/`.
- Ambiente: `.env`, carregado pelo systemd.
- HTTPS: certificados geridos pelo Let's Encrypt, fora deste repositório.

## Configurações versionadas
`ops/` contém cópias das configurações observadas, não arquivos aplicados automaticamente.
Depois de alterar uma configuração em produção, atualize também sua cópia no repositório.

O crontab observado (`ops/crontab-ubuntu.txt`) não chama `ops/scripts/`. Ele chama cópias em `/home/ubuntu/bin/`:
- `ops/scripts/backup-subs.sh` → `/home/ubuntu/bin/backup-subs.sh` (diário, 03:30, log em `/home/ubuntu/backup-subs.log`)
- `ops/scripts/disk-check.sh` → `/home/ubuntu/bin/disk-check.sh` (a cada 30 minutos; registra o uso do disco e marca ALERT a partir de 90%)

Depois de revisar um script neste repositório, copie-o para `/home/ubuntu/bin/` no servidor. Essa cópia não é automática.

## Diagnóstico
```bash
systemctl status ceo-subs
journalctl -u ceo-subs -n 100 --no-pager
curl --fail http://127.0.0.1:8790/api/health
```

## Implantação
Não há CI/CD nem deploy automático. Publique à mão, pelo script ou por `git pull` no servidor.
Revise e teste as alterações antes. Faça backup dos dados e da configuração local.
No servidor, confira `git status` antes de sincronizar; não descarte mudanças locais.
O `.env`, o diretório `data/` e os certificados ficam fora do pacote e fora do Git.

As variáveis novas de `.env.example` têm padrão no código. `GEMINI_API_KEY` continua obrigatória. Altere o `.env` do servidor só quando quiser um valor diferente do padrão.

### Pela máquina de desenvolvimento
`ops/scripts/deploy.sh` empacota a aplicação sem `.env`, outros arquivos `.env.*`, `.git`, `data`, `backups`, `ops`, `docs`, `node_modules` nem chaves (`*.pem`, `*.key`, `*.p12`, `*.pfx` e nomes `id_rsa`, `id_ed25519`, `id_ecdsa`, `id_dsa`). Envia o pacote por SSH, executa `sudo systemctl restart ceo-subs`, espera dois segundos e confere `systemctl is-active ceo-subs`.

O script não contém host, IP nem caminho de chave. Tudo vem do ambiente:
- `DEPLOY_HOST` (obrigatória): hostname ou endereço SSH.
- `DEPLOY_USER`: padrão `ubuntu`.
- `DEPLOY_DIR`: padrão `/home/ubuntu/ceo/subs`.
- `DEPLOY_SSH_KEY`: opcional; caminho da chave privada. Sem ela, o SSH usa a chave padrão do ambiente.

Porta ou identidade padrão ficam no `~/.ssh/config`. O script só acrescenta `-i` quando `DEPLOY_SSH_KEY` está definido.

```bash
export DEPLOY_HOST=seu.servidor.exemplo
# export DEPLOY_USER=ubuntu
# export DEPLOY_DIR=/home/ubuntu/ceo/subs
# export DEPLOY_SSH_KEY="$HOME/.ssh/id_ed25519"
ops/scripts/deploy.sh
```

O usuário SSH precisa rodar `sudo systemctl restart ceo-subs` sem prompt. A chave de host do servidor precisa já constar em `known_hosts`: o script usa `BatchMode` e não pergunta senha nem confirmação.

O script não atualiza `.git` no servidor. Se o diretório remoto for um clone, o `git status` fica diferente do commit até um `git pull`. Para manter o clone alinhado, use o procedimento abaixo.

No servidor, depois do script:
```bash
curl --fail http://127.0.0.1:8790/api/health
```

### No próprio servidor
```bash
cd /home/ubuntu/ceo/subs
git status
git pull
sudo systemctl restart ceo-subs
sleep 2
systemctl is-active ceo-subs
curl --fail http://127.0.0.1:8790/api/health
```

`git pull` atualiza o código versionado, inclusive `ops/` e `docs/`. Não substitui `.env` nem `data/`.
Os scripts do crontab só mudam de fato depois da cópia para `/home/ubuntu/bin/`.

Para alterar Nginx, valide com `sudo nginx -t` antes de recarregar.
Alterações em units exigem `sudo systemctl daemon-reload`.
Não execute automaticamente arquivos de `ops/` em outra máquina: revise caminhos e domínios.

## Nginx legado
A vhost em uso está em `/etc/nginx/conf.d/subtitleparrot.conf` (cópia em `ops/nginx/subtitleparrot.conf`).
Pode restar `/etc/nginx/conf.d/ceo-subs.conf`, redirect 301 antigo para um hostname `sslip.io`.

Confira no servidor:
```bash
test -f /etc/nginx/conf.d/ceo-subs.conf && echo 'ceo-subs.conf presente' || echo 'ceo-subs.conf ausente'
sudo nginx -T | grep -n sslip.io || echo 'nenhum sslip.io carregado'
```
Se o arquivo existir e o `sslip.io` ainda aparecer na configuração carregada, grave uma cópia sem segredo e sem endereço IP em `ops/nginx/` e registre no próximo commit. Não remova o arquivo do servidor sem confirmar que o site público não depende dele.

## Backups
O crontab chama `/home/ubuntu/bin/backup-subs.sh`, cópia de `ops/scripts/backup-subs.sh`, diariamente às 03:30 no fuso do servidor.
Guarda arquivos em `/home/ubuntu/backups/auto`, mantendo os 7 mais recentes.
Inclui código, .env, dados e configurações; produz também um snapshot consistente do SQLite.
Os arquivos de backup contêm segredos e devem permanecer privados.
O script está documentado como encontrado; esta preparação não executou uma restauração nem validou os backups.
Para restaurar, faça cópia do estado atual, pare o serviço e restaure código, configuração e dados de forma coerente.
Revise o script antes de escolher entre o banco bruto e o snapshot SQLite da cópia.
Não confunda Git com backup: banco, .env, sessões e certificados ficam fora do versionamento.

## Credenciais do Git
O servidor usa uma chave SSH dedicada ao repositório, guardada fora da pasta do projeto.
Essa chave permite fetch e push somente neste repositório e pode ser revogada nas configurações do GitHub.
