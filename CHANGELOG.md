# Histórico de alterações

## Em desenvolvimento
Registre aqui as próximas mudanças relevantes.

## 2026-12-01 — Ambiente, deploy e operação
- `.env.example` lista as variáveis lidas pelo código, com padrões seguros. `DODO_*_TEST` e `NODE_ENV` ficam como notas do operador: o JavaScript não as lê.
- `ops/scripts/deploy.sh` envia o código por SSH e reinicia `ceo-subs`, sem host, IP ou chave fixos.
- `docs/OPERACAO.md` descreve o deploy manual (script ou `git pull`), o mapeamento dos scripts de backup e disco para `/home/ubuntu/bin/` e a checagem do Nginx legado.
- `package.json` declara Node.js `>=22`. `tools/make-og.py` documenta Python 3 e Pillow.

## 2026-12-01 — Base inicial
- Registro do código e dos arquivos públicos existentes no servidor.
- Inclusão de conteúdo SEO, traduções, configurações e scripts de operação.
- Documentação de instalação, operação e fluxo de versionamento.
- Exclusão de credenciais, dados de usuários, sessões e backups do Git.

Esta entrada documenta a criação do versionamento, não a data de implementação de cada funcionalidade.
