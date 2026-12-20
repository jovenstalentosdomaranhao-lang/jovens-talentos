# Registro dos testes de restauração

Anote aqui cada teste de restauração **feito à mão** (`ops/backup/restaurar-local.sh`).
Os testes automáticos, feitos todo dia, ficam no histórico do *Actions* do
repositório privado de backup.

Não escreva aqui nomes de alunos nem outros dados do banco: só o resumo.

| Data | Quem fez | Arquivo do backup | Tempo | Resultado | Observações |
|---|---|---|---|---|---|
| 20/12/2026 | Equipe (ensaio) | dump do banco de desenvolvimento, com dados fictícios | < 1 s | OK: 14 tabelas, 3 views, contagens conferidas | Ensaio do script antes da produção; sem criptografia |
| 20/12/2026 | Equipe (ensaio) | dump do Neon (produção, vazio) com `pg_dump` 18 | < 1 s | Estrutura OK; parou em "nenhum administrador", como esperado com o banco vazio | Descobriu as linhas `pg_attver` do Neon; o script agora as tira antes de restaurar |
| 20/12/2026 | Equipe (ensaio) | cópia com senha do banco de desenvolvimento (dados fictícios), gerada com os comandos do `backup.yml` | 2 s | OK: estrutura e contagens conferidas; senha errada recusada | Versão simplificada do backup, só com GitHub |
| 20/12/2026 | GitHub Actions (1ª execução) | `jt-2026-12-20-1611.dump.gpg`, banco de produção ainda vazio | 57 s no total | OK: 14 tabelas, 3 views e regras | Primeira execução real do backup |
| 20/12/2026 | Sérgio, à mão | `jt-2026-12-20-1616.dump.gpg`, baixado do GitHub, banco de produção ainda vazio | 1 s | OK: 14 tabelas, 3 views e regras | Aberto com a senha guardada; primeira restauração manual completa |
