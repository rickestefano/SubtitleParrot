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

## Diagnóstico
```bash
systemctl status ceo-subs
journalctl -u ceo-subs -n 100 --no-pager
curl --fail http://127.0.0.1:8790/api/health
```

## Atualização
Revise e teste as alterações antes de aplicá-las. Faça backup dos dados e da configuração local.
No servidor, confira `git status` antes de sincronizar; não descarte mudanças locais.
Depois de atualizar o código e revisar variáveis:
```bash
sudo systemctl restart ceo-subs
curl --fail http://127.0.0.1:8790/api/health
```
Para alterar Nginx, valide com `sudo nginx -t` antes de recarregar.
Alterações em units exigem `sudo systemctl daemon-reload`.
Não execute automaticamente arquivos de `ops/` em outra máquina: revise caminhos e domínios.

## Backups
O script existente `ops/scripts/backup-subs.sh` roda diariamente às 03:30 no fuso do servidor, segundo o crontab observado.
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
