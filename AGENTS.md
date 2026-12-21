# Jovens Talentos

Leia o [`README.md`](README.md) antes de mudar qualquer coisa: ele traz as regras do programa, a produção, o backup e a documentação técnica. Responda em português, em linguagem simples.

- O repositório é público e os alunos são menores de idade: nunca versione nem mostre dados reais, senhas ou endereços de banco.
- Trabalhe no banco local. Não acesse nem altere a produção sem um pedido claro da pessoa, e faça um backup antes.
- Nunca rode `npm run db:seed` em produção.
- Um envio para a `main` publica o site: pergunte antes. Antes de enviar, rode `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.
- Toda query e Server Action confere o papel com `exigirPapel()`. Toda escrita valida com Zod e grava em `historico`, na mesma transação.
- Mudança de tabela é por migração nova; não edite as já aplicadas.

<!-- BEGIN:nextjs-agent-rules -->

## This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` (resolved from this file's directory; in monorepos the `next` package may not be visible from the repo root) before writing any code. Heed deprecation notices.

This block is written and re-added by `next dev` — verify at `node_modules/next/dist/server/lib/generate-agent-files.js`. Removing it from a diff only re-creates the uncommitted change; committing it with your work keeps the tree clean.

<!-- END:nextjs-agent-rules -->

<!-- BEGIN:nextjs-agent-upgrade -->

## Next.js upgrade reminders

Upgrade reminders emitted by this project's installed Next.js CLI during `next dev` or `next build` are part of the `experimental.agentUpgrade` workflow. Follow these reminders' instructions while respecting user instructions declining upgrades.

<!-- END:nextjs-agent-upgrade -->
