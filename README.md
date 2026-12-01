# SubtitleParrot

Aplicação web de legendagem e tradução com IA, publicada em https://subtitleparrot.com.

## Estrutura
- `server.js`: servidor HTTP e APIs.
- `config.js`: marca, limites, modelos e planos.
- `lib/`: contas, SQLite, cobrança, email, Gemini, legendas e páginas.
- `public/`: JavaScript, CSS, imagens, fontes e vídeo de demonstração.
- `i18n/`: textos em português, inglês e espanhol.
- `content/seo/`: conteúdo das páginas de busca.
- `tools/`: ferramentas de identidade visual. `make-og.py` precisa de Python 3 e Pillow.
- `ops/`: cópias das configurações e scripts usados no servidor.
- `docs/`: operação e fluxo de alterações.

## Desenvolvimento local
Requer Node.js 22 ou superior (`engines` em `package.json`) com suporte a `node:sqlite`. A versão observada no servidor é 22.22.1.
O package.json atual não declara dependências npm externas.

```bash
cp .env.example .env
# Preencha as credenciais necessárias; use serviços de teste.
node --env-file=.env server.js
```

O servidor escuta em 127.0.0.1:8790 por padrão. Acesse http://127.0.0.1:8790.
O SQLite e a chave de sessão são criados em `data/` (ou `DATA_DIR`).
Não use a pasta de dados de produção em desenvolvimento.

## Integrações
- Gemini: transcrição e tradução.
- Dodo Payments: checkout, assinaturas e webhooks.
- Resend: emails.
- GA4: identificação de medição opcional.

As chaves ficam no ambiente. `.env.example` lista cada variável lida pelo processo, com padrões de desenvolvimento e sem segredos. `DODO_*_TEST` e `NODE_ENV` estão à parte: o código não as lê.
Veja [operação](docs/OPERACAO.md), [contribuição](CONTRIBUTING.md) e [alterações](CHANGELOG.md).

## Histórico
O primeiro commit registra a versão encontrada no servidor em 2026-12-01.
Não reconstrói commits ou datas das alterações anteriores realizadas pelo Grokbot.
