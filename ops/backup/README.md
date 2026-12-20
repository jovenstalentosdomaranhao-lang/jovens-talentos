# Backup do banco de produção

O backup copia o banco do Neon **todo dia às 3h**, criptografa a cópia e a guarda no
Cloudflare R2, que é de outra empresa. **Toda segunda-feira**, outro processo restaura
a cópia mais recente num banco vazio e confere se está tudo lá. Se algo falhar, o
GitHub manda e-mail para o dono do repositório.

| Arquivo | Para que serve |
|---|---|
| `workflows/backup.yml` | Backup diário: `pg_dump` → confere → criptografa → R2 |
| `workflows/teste-restauracao.yml` | Teste semanal: baixa do R2 → restaura → confere. Também acusa se o backup diário parou |
| `verificar.sql` | O que o teste confere: 14 tabelas, 3 views, regras do banco, níveis, disciplinas e um admin ativo |
| `restaurar-local.sh` | O mesmo teste, à mão, no seu computador |

## Por que num repositório separado e PRIVADO

Os workflows **não** rodam neste repositório (`jovens-talentos`), que é público, por
dois motivos:
- em repositório público, os logs do Actions ficam visíveis para qualquer pessoa;
- em repositório público, o GitHub desliga os agendamentos depois de 60 dias sem
  commits, e o backup pararia em silêncio nas férias.

Em repositório privado nenhum dos dois acontece. O plano gratuito dá 2.000 minutos
por mês, e o backup com o teste gasta uns 40.

## Configuração (uma vez só)

### 1. Chaves de criptografia (no seu computador)
```bash
brew install age            # no Linux: sudo apt install age
age-keygen -o chave-backup.txt
```
O comando mostra a **chave pública** (`age1...`). O arquivo `chave-backup.txt` é a
**chave privada**. Guarde-a em dois lugares fora da nuvem, por exemplo um pen drive
com o coordenador e o gerenciador de senhas de vocês. **Sem ela, nenhum backup abre.**
Nunca a coloque neste repositório.

### 2. Cloudflare R2
1. Crie o bucket `jovens-talentos-backup`, que é privado por padrão.
2. Em *Manage API tokens*, crie um token **Object Read & Write** só para esse bucket.
   Anote o *Access Key ID*, o *Secret Access Key* e o endpoint
   (`https://<id-da-conta>.r2.cloudflarestorage.com`).
3. **Recomendado:** em *Settings → Bucket lock rules*, crie uma regra para o prefixo
   `backups/` com retenção de 365 dias. Assim nem quem tiver o token consegue apagar
   um backup antes de um ano.

### 3. Repositório privado no GitHub
1. Crie `jovens-talentos-backup` como **Private**.
2. Copie para ele:
   - `workflows/backup.yml` → `.github/workflows/backup.yml`
   - `workflows/teste-restauracao.yml` → `.github/workflows/teste-restauracao.yml`
   - `verificar.sql` → `verificar.sql`, na raiz
3. Em *Settings → Secrets and variables → Actions*, crie:

| Segredo | Valor |
|---|---|
| `NEON_DIRECT_URL` | Endereço **direto** do Neon, sem `-pooler` (o `pg_dump` não funciona pelo pooler) |
| `R2_ENDPOINT` | `https://<id-da-conta>.r2.cloudflarestorage.com` |
| `R2_BUCKET` | `jovens-talentos-backup` |
| `R2_ACCESS_KEY_ID` | Do token do R2 |
| `R2_SECRET_ACCESS_KEY` | Do token do R2 |
| `AGE_PUBLIC_KEY` | A chave pública `age1...` |
| `AGE_PRIVATE_KEY` | O conteúdo inteiro de `chave-backup.txt` (só o teste de restauração usa) |

> A chave privada no GitHub não aumenta o risco: o mesmo repositório já guarda o
> endereço do banco, que dá acesso direto aos dados. O que importa é o repositório
> ser privado e só vocês e o coordenador terem acesso.

4. Em *Actions*, rode **Backup diário** à mão (*Run workflow*) e confira se o arquivo
   apareceu no R2 em `backups/AAAA/MM/`. Depois, rode **Teste de restauração** à mão.

### 4. Avisos por e-mail
Em <https://github.com/settings/notifications>, deixe ligado *Actions → Notify me
for failed workflows only*. Se o backup ou o teste falhar, chega um e-mail.

## Teste de restauração à mão (para a apresentação)

Baixe um arquivo `.dump.age` do painel do R2 e rode, com o Docker aberto:
```bash
ops/backup/restaurar-local.sh ~/Downloads/jt-2026-12-21-0300.dump.age chave-backup.txt
```
O script sobe um Postgres vazio, restaura, mostra as contagens e **apaga tudo no
fim**, porque os dados são reais. Anote o teste em `docs/restauracoes.md`.

## Se precisar restaurar de verdade

1. Crie um banco novo, no Neon ou em outro Postgres 18.
2. Descriptografe e restaure:
   ```bash
   age -d -i chave-backup.txt -o jt.dump jt-AAAA-MM-DD-HHMM.dump.age
   pg_restore --no-owner --no-privileges -f - jt.dump \
     | sed -E '/SET \(pg_attver=[0-9]+\);$/d' \
     | psql "<endereço direto do banco novo>" -q -v ON_ERROR_STOP=1 --single-transaction
   rm jt.dump
   ```
   O `sed` tira as linhas `SET (pg_attver=...)`, uma opção interna das colunas que só o
   Neon entende. Sem isso, a restauração para em qualquer Postgres que não seja o Neon.
   Essas linhas não têm dados.
3. Troque a `DATABASE_URL` na Vercel pelo endereço **com pooler** do banco novo e
   faça um novo deploy.
4. Troque o `NEON_DIRECT_URL` do repositório de backup pelo endereço direto novo.

## Cuidados
- **Versão:** os workflows usam `postgres:18`. Se o banco do Neon mudar de versão
  principal (19, por exemplo), troque a imagem nos dois workflows.
- **Guardar tudo:** cada backup tem poucos KB ou MB. Não apague nenhum. No fim de cada
  semestre, o coordenador baixa uma cópia para um lugar dele, como terceira cópia.
