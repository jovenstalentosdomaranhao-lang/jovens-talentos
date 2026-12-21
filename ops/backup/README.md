# Backup do banco de produção

Todo dia, por volta das 3h, o GitHub copia o banco do Neon, protege a cópia com uma
senha e a salva num **repositório privado**. Logo depois, abre o arquivo salvo,
restaura num banco vazio e confere se está tudo lá. Se algo falhar, chega um e-mail.

**Para o dia a dia** (conferir, fazer, baixar e abrir uma cópia), siga o
[passo a passo do README principal](../../README.md#backup). Este guia é para configurar do
zero e para restaurar de verdade. O backup já está configurado e funcionando.

| Arquivo | Para que serve |
|---|---|
| `backup.yml` | O backup diário com o teste de restauração |
| `verificar.sql` | O que o teste confere: 14 tabelas, 3 views, regras, níveis, disciplinas e um admin ativo |
| `restaurar-local.sh` | O mesmo teste, à mão, no seu computador |

## Configuração (uma vez só, uns 10 minutos)

1. No GitHub, crie o repositório **`jovens-talentos-backup`**, marcado como
   **Private**. Nunca o torne público: as cópias têm dados de menores de idade. O
   backup se recusa a rodar em repositório público.
2. Copie dois arquivos para ele:
   - `backup.yml` → `.github/workflows/backup.yml`
   - `verificar.sql` → `verificar.sql` (na raiz)
3. Crie a senha do backup e guarde-a no gerenciador de senhas **e** com o coordenador.
   **Sem ela, nenhuma cópia abre.**
   ```bash
   openssl rand -hex 16
   ```
4. Em *Settings → Secrets and variables → Actions*, crie dois segredos:

   | Segredo | Valor |
   |---|---|
   | `NEON_DIRECT_URL` | O `DATABASE_URL_UNPOOLED` do arquivo `.env.neon` (endereço direto) |
   | `BACKUP_SENHA` | A senha do passo 3 |

5. Em *Actions → Backup diário*, clique em **Run workflow**. No fim, o arquivo aparece
   na pasta `backups/` e o resumo mostra as contagens.
6. Em <https://github.com/settings/notifications>, deixe ligados os avisos do *Actions*
   por e-mail.

Não troque a senha sem necessidade: cada cópia só abre com a senha que valia no dia.

## Teste de restauração à mão

Baixe um arquivo da pasta `backups/` e rode, com o Docker aberto:
```bash
ops/backup/restaurar-local.sh ~/Downloads/jt-2026-12-21-0300.dump.gpg
```
Ele pede a senha, restaura num banco vazio, mostra as contagens e apaga tudo no fim.
Anote o teste em `docs/restauracoes.md`.

## Se precisar restaurar de verdade

1. Crie um banco **novo e vazio** no Neon, com Postgres 18. Não apague o antigo ainda.
2. Restaure a cópia numa base local e deixe-a aberta:
   ```bash
   MANTER=1 ops/backup/restaurar-local.sh ~/Downloads/jt-AAAA-MM-DD-HHMM.dump.gpg
   ```
3. Confira os dados e mande-os para o banco novo, pelo endereço **direto**:
   ```bash
   docker exec jt-restauro pg_dump -U postgres --no-owner --no-privileges postgres | docker exec -i jt-restauro psql "<endereço direto do banco novo>" -q -v ON_ERROR_STOP=1 --single-transaction
   ```
4. Na Vercel, troque a `DATABASE_URL` pelo endereço **com pooler** do banco novo e faça
   um novo deploy. No repositório de backup, troque o `NEON_DIRECT_URL`.
5. Apague a base local: `docker rm -f jt-restauro`.

## Limites
- **Tudo fica na conta do GitHub.** Se o repositório ou a conta forem apagados, as
  cópias vão junto. Foi uma escolha da equipe, pela simplicidade.
- **Perda máxima:** o que foi lançado desde a última cópia, ou seja, até um dia.
- **Versão:** se o Neon passar para o Postgres 19, troque `postgres:18` no `backup.yml`
  e no `restaurar-local.sh`.
