# Como registrar alterações

1. Confira `git status` e sincronize a branch antes de começar.
2. Crie uma branch: `git switch -c feat/nome-da-alteracao`.
3. Faça a mudança e execute as verificações apropriadas.
4. Atualize README, documentação e CHANGELOG quando necessário.
5. Revise `git diff` e confirme que não há credenciais ou dados pessoais.
6. Adicione somente os arquivos desejados, faça commit com mensagem descritiva e envie a branch.
7. Abra um pull request antes de integrar à main.

Não coloque credenciais em código, commits ou issues. Use `.env.example` para documentar novas variáveis.
O Git não registra arquivos automaticamente: cada alteração precisa de commit e push.
Este repositório não configura implantação automática.

## Verificação básica
```bash
find . -type f -name '*.js' -not -path './node_modules/*' -not -path './.git/*' -exec node --check {} \;
```
A checagem de sintaxe não substitui testes funcionais de transcrição, pagamento e autenticação.
