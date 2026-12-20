# Pôr o Jovens Talentos em produção

Levantamento feito em 20/12/2026. Preços e limites de serviços mudam: confira as
fontes no fim do documento antes de criar as contas.

**Decisão (20/12/2026): Vercel + Neon, com HTTPS.**

**Resumo da recomendação:** manter o PostgreSQL, usar o **Neon (plano gratuito,
região São Paulo)** como banco e a **Vercel (plano Hobby)** como hospedagem, e fazer
o **backup diário com GitHub Actions num repositório PRIVADO**, enviando a cópia
criptografada para o **Cloudflare R2** e testando a restauração todo mês de forma
automática. Custo: **R$ 0 por mês**. Trocar para SQLite ou planilha dá mais trabalho
e não deixa o backup mais seguro.

---

## 1. O que falta para o deploy (conferido no código)

### Bloqueia o deploy (precisa resolver antes)

| # | O que falta | Onde está | O que fazer |
|---|---|---|---|
| 1 | ~~Backup automático~~ **Pronto** | `ops/backup/workflows/backup.yml` | Backup diário criptografado para o R2, rodando num repositório privado. Falta só configurar (seção 4). Precisa existir **antes** de digitar o primeiro dado real. |
| 2 | ~~Teste de restauração~~ **Pronto** | `ops/backup/workflows/teste-restauracao.yml`, `ops/backup/restaurar-local.sh` | Automático toda segunda-feira, e também à mão. O script local foi testado com o banco de desenvolvimento. |
| 3 | **Variáveis de produção** | `.env.example` | `DATABASE_URL` (endereço do Neon **com pooler**), `BETTER_AUTH_SECRET` (novo, gerado com `openssl rand -base64 32`, nunca o do `.env` local), `BETTER_AUTH_URL` (o endereço público, ex.: `https://jovens-talentos.vercel.app`). |
| 4 | **Migrações** no banco novo | `drizzle/0000_estrutura.sql`, `drizzle/0001_regras_e_views.sql` | Rodar `npm run db:migrate` uma vez apontando para o Neon (endereço **direto**, sem pooler). A 0001 cria a extensão `btree_gist`; o Neon a oferece, mas confira com `select * from pg_available_extensions where name = 'btree_gist'`. |
| 5 | **Primeiro Administrador** | — | Toda conta nova nasce pendente e só um admin aprova; o banco novo não tem nenhum. **O seed NÃO roda em produção** (ele cria contas de teste com `senha123` e 24 alunos fictícios). Decisão: o coordenador se cadastra pelo site e uma vez só, no editor SQL do Neon, roda `update "user" set role = 'admin' where email = '<e-mail dele>';`. A senha é digitada só por ele. |

### Importante, mas dá para resolver logo depois

| # | O que falta | Onde está | O que fazer |
|---|---|---|---|
| 6 | **Importação dos dados reais** (RF21) não existe | `scripts/importar-dados.ts` (a criar) | A planilha real (`../PLANILHA/`, 31 linhas e 38 colunas no Nível 1) tem nomes de menores de idade: o script lê o arquivo de fora do repositório e grava no banco; o arquivo **nunca** entra no Git. Alternativa para hoje: o coordenador cadastra os ~50 alunos pela tela. |
| 7 | ~~Esqueci a senha~~ **Pronto** | `src/components/admin/usuario-acoes.tsx`, `redefinirSenha` em `src/server/actions/escola.ts` | Botão "Redefinir senha" na tela de usuários: o admin digita uma senha nova e a passa para a pessoa. As sessões abertas dela são encerradas, e o histórico registra a troca sem guardar a senha. |
| 8 | ~~Conexão em serverless~~ **Pronto** | `src/server/db/index.ts` | `Pool` com no máximo 5 conexões em produção e fechamento das conexões paradas em 10 s. Na Vercel, a `DATABASE_URL` precisa ser o endereço **com pooler** do Neon (`...-pooler...`). |
| 9 | **Limite de tentativas de login** em memória | `src/server/auth.ts` (`rateLimit`) | Em serverless cada instância tem sua contagem; continua funcionando, só fica mais fraco. Opcional: `rateLimit: { storage: "database", ... }` (exige uma tabela nova via migração). Com poucos usuários, pode ficar para depois. |
| 10 | **Relatórios (PDF e Excel)** | `src/app/api/relatorios/[tipo]/route.ts`, `next.config.ts` | Rodam no runtime Node, que é o padrão da Vercel; o `serverExternalPackages` já está certo. Só testar um download de cada tipo depois do deploy. |

### Não precisa mexer
- O fuso horário já é tratado no código (`src/lib/datas.ts` usa `America/Fortaleza`), então o servidor em UTC não muda as datas.
- O `.gitignore` já ignora `.env*`. A planilha real fica fora do repositório (`../PLANILHA/`).
- Cookies seguros (HTTPS) o Better Auth liga sozinho quando o `BETTER_AUTH_URL` começa com `https://`.

---

## 2. Comparação das alternativas

| | **(a) Postgres gratuito + Vercel** (recomendada) | **(a') Postgres gratuito + Netlify** | **(b1) SQLite num VPS** (Hetzner) | **(b2) SQLite num volume** (Fly.io / Railway) | **(b3) Turso** (SQLite hospedado) | **(c) Planilha CSV/Excel** |
|---|---|---|---|---|---|---|
| **Custo por mês** | R$ 0 (Neon Free + Vercel Hobby + R2 Free) | R$ 0 (Netlify Free: 300 créditos/mês) | ~€ 4–6 (≈ R$ 25–40) | Fly: a partir de ~US$ 2,19 + volume; Railway: US$ 5 | R$ 0 (Free: 5 GB, 100 bancos) | R$ 0 |
| **Esforço para hoje** | Baixo: o código já é Postgres | Baixo, mas o adaptador de Next.js da Netlify pode atrasar em relação ao Next 16.5 | Alto: reescrever o banco **e** administrar um servidor Linux (atualizações, HTTPS, firewall) | Alto: reescrever o banco + Docker + volume | Alto: reescrever o banco | Inviável: reescrever o sistema inteiro |
| **Backup** | `pg_dump` diário para o R2 (fora do provedor) + restauração pontual do próprio Neon (algumas horas) | Igual à (a) | Litestream copia o arquivo para o R2 a cada segundo; ou cópia diária do arquivo | Igual à b1 | Restauração de 1 dia no Free; backup externo precisa de script próprio | Cópia do arquivo; sem histórico de quem mudou o quê |
| **Restauração** | `pg_restore` num banco vazio (testada todo mês) | Igual | `litestream restore` | Igual | Exportar/importar manual | Copiar o arquivo de volta |
| **Riscos** | Neon Free: 1 GB por projeto (o sistema usa poucos MB). Vercel Hobby é para uso não comercial (projeto de extensão, sem fins lucrativos: atende). | Se passar dos créditos, **o site fica suspenso até o fim do mês** | Você vira o administrador do servidor; se o disco quebrar sem backup, perde tudo | Volume fica preso a uma máquina; preço muda (Fly subiu em out/2026) | Turso está passando para a Supabase: futuro dos planos incerto | Dois tutores gravando ao mesmo tempo corrompem/perdem dados; sem regras (75%, sobreposição de níveis); sem login seguro |
| **Escalar depois** | Trocar Free → plano pago no mesmo provedor, **sem mudar código**; ou levar o dump para qualquer Postgres (Supabase, RDS, VPS) | Igual | Migrar de SQLite para Postgres é reescrever de novo | Igual b1 | Igual b1 | Recomeçar do zero |

**Por que não Supabase?** O plano gratuito **pausa o projeto após uma semana sem uso**
(nas férias o sistema ficaria parado) e **não tem backup automático**. O Neon também
"dorme" quando ninguém usa, mas acorda sozinho na primeira requisição, em menos de
um segundo.

**Por que Vercel e não Netlify (que já hospeda o site antigo)?** As duas são
gratuitas. A Vercel é a empresa que faz o Next.js, então a versão 16.5 funciona sem
adaptador; e na Netlify o plano gratuito suspende o site pelo resto do mês se os
créditos acabarem. O site antigo pode continuar na Netlify e só ganhar um link para o
sistema. Se preferirem tudo num lugar só, a Netlify também serve: o resto do plano
não muda.

---

## 3. Quanto custaria trocar o PostgreSQL por SQLite

O Drizzle e o Better Auth aceitam SQLite, mas o código usa muitos recursos que só o
Postgres tem. Contagem feita no repositório:

| Recurso do Postgres | Quantos | Onde | Equivalente no SQLite |
|---|---|---|---|
| `pgEnum` (tipos enumerados) | 5 | `schema.ts` | `text` + `check (... in (...))` |
| `jsonb` | 2 colunas | `historico.antes`, `historico.depois` | `text` com JSON (o `->>` existe no SQLite 3.38+) |
| `numeric(4,2)` | 1 | `pontuacao_questao.pontos` | `real` (cuidado com arredondamento das notas) |
| `generatedAlwaysAsIdentity` | 6 | todas as tabelas com id numérico | `integer primary key autoincrement` |
| `timestamp with time zone` / `date` / `boolean` | 15 / 5 / 3 | `schema.ts` | `text` ou `integer`; **toda** comparação de data muda |
| `exclude using gist` + `daterange` + `btree_gist` | 1 | `0001_regras_e_views.sql` (aluno em dois níveis ao mesmo tempo) | Não existe. Precisa de *trigger* escrito à mão |
| Casts `::date`, `::int`, `::text`, `::float` | 65 | views, consultas, actions, seed | `cast(... as ...)` um por um |
| `left join lateral` | 2 | `listarAlunos`, `detalheAluno` | Não existe. Reescrever como subconsulta |
| `array[...]` | 2 | `simuladoParaNotas`, `boletim` | Não existe. Reescrever (`json_array` ou 4 colunas) |
| `to_char` e `at time zone` | 5 e 1 | `listarHistorico` | Não existe. Formatar no TypeScript |
| `greatest(...)`, `now()`, `data + 30` | 1, 11, 1 | actions e consultas | `max(...)`, `current_timestamp`, `date(..., '+30 days')` |
| `FILTER (WHERE ...)` | 5 | views e `listarAulas` | Existe no SQLite (3.30+): sem mudança |
| Consultas em SQL puro (`db.execute(...).rows`) | 22 consultas + 6 chamadas diretas | `queries/escola.ts`, `queries/relatorios.ts`, `actions/escola.ts`, `seed.ts` | Trocar por `db.all(...)` e revisar cada SQL |
| Transações | 16 | `actions/escola.ts` | Com `better-sqlite3` a transação é **síncrona**: os 16 blocos `async` mudam. Com libSQL/Turso continuam assíncronas |
| `onConflictDoUpdate` com `excluded.status` | 1 | `salvarChamada` | Funciona no SQLite: sem mudança |
| Migrações | 2 | `drizzle/` | Gerar de novo do zero |

**Estimativa:** 3 a 5 dias de trabalho, mais o reteste de todas as regras de cálculo
(frequência, 75%, alertas, notas), que hoje estão certas e testadas. O ganho seria
nenhum em custo (o Neon já é gratuito) e nenhum em backup (o `pg_dump` é tão simples
quanto copiar o arquivo SQLite). E o SQLite pede um disco que não some, o que obriga a
pagar um servidor ou volume, ou usar o Turso, que é um banco hospedado do mesmo jeito.

**Conclusão:** não vale a troca. Para "escalar com pouca configuração", o Postgres é a
melhor escolha: crescer é só mudar de plano ou levar o dump para outro provedor, sem
mexer no código.

A **planilha** (opção c) não atende: não tem login seguro, não impede dois tutores de
sobrescreverem a chamada um do outro, não garante as regras (75%, níveis, notas de 0 a
10) e não tem o histórico de quem alterou o quê, que o sistema já faz. Ela continua
útil como **saída** (os relatórios em Excel já existem), não como banco.

---

## 4. Backup (prioridade número 1)

### Regras
1. **Fora do provedor.** O Neon tem restauração pontual de algumas horas, mas se a
   conta for bloqueada ou apagada, ela vai junto. Por isso a cópia diária vai para o
   Cloudflare R2, outra empresa.
2. **Num repositório PRIVADO.** Duas razões:
   - no repositório público, os *artifacts* e os logs do GitHub Actions podem ser vistos
     por qualquer pessoa: um dump ali vazaria dados de menores;
   - no repositório público, o GitHub **desliga sozinho** os agendamentos depois de 60
     dias sem commits. O backup pararia em silêncio nas férias. Em repositório privado
     essa regra não vale.
   
   Criar `jovens-talentos-backup` (privado), só com o workflow. O plano gratuito dá
   2.000 minutos por mês em repositório privado; o backup usa ~1 minuto por dia.
3. **Criptografado.** O dump é criptografado com `age` **antes** de sair do
   GitHub. A chave privada fica com o coordenador e com vocês dois, fora da nuvem
   (pen drive + gerenciador de senhas). Sem ela, o backup não abre.
4. **Guardar tudo.** O banco tem poucos MB: um dump por dia durante anos não chega
   perto dos 10 GB gratuitos do R2. Não apagar nenhum. No fim de cada semestre, o
   coordenador baixa uma cópia para um lugar dele (Google Drive da UFMA, por exemplo),
   que serve de terceira cópia para depois de 2027.
5. **Mesma versão do Postgres.** O `pg_dump` precisa ser da versão 18, igual ao banco
   (o projeto do Neon foi criado com o Postgres 18). Os workflows usam a imagem Docker
   `postgres:18` por isso.
6. **Restaurar fora do Neon.** O dump do Neon traz linhas `SET (pg_attver=...)`, uma
   opção interna das colunas que só o Neon entende. O teste de restauração e o script
   local tiram essas linhas antes de restaurar (elas não têm dados). Testado em
   20/12/2026 com o banco real do Neon.

### Como funciona

O passo a passo completo da configuração está em [`ops/backup/README.md`](../ops/backup/README.md).

```
Todo dia às 3h (GitHub Actions, repositório privado)
  └─ pg_dump (postgres:18)  ← endereço DIRETO do Neon (sem pooler)
  └─ confere se o arquivo abre e tem as tabelas principais
  └─ criptografa com age
  └─ envia para o R2: backups/2026/12/jt-2026-12-21-0300.dump.age

Toda segunda-feira às 6h
  └─ baixa o backup mais recente (e falha se ele tiver mais de 2 dias: o diário parou?)
  └─ descriptografa e restaura num Postgres 18 vazio
  └─ roda ops/backup/verificar.sql: 14 tabelas, 3 views, regra dos níveis,
     3 níveis, 4 disciplinas e um administrador ativo

Se qualquer um falhar, o GitHub manda e-mail.
```

O teste à mão, para mostrar na apresentação (precisa do Docker aberto):

```bash
ops/backup/restaurar-local.sh ~/Downloads/jt-2026-12-21-0300.dump.age chave-backup.txt
```

Ele sobe um Postgres vazio, restaura, mostra as contagens e apaga tudo no fim.
Anotar cada teste em [`docs/restauracoes.md`](restauracoes.md).

---

## 5. Domínio

Decisão: comprar um **`.com.br` no [Registro.br](https://registro.br)** (R$ 40 por ano).

- Registrar no **CPF do coordenador**, com um e-mail que ele leia, para o projeto não
  perder o domínio quando vocês se formarem.
- Pagar vários anos de uma vez, ou ligar a renovação automática. Domínio vencido sai
  do ar e outra pessoa pode registrá-lo.
- Ligar à Vercel: em *Settings → Domains → Add*, digitar o domínio. A Vercel mostra
  os registros DNS (normalmente um `A` para o domínio e um `CNAME` para o `www`), que
  vocês criam na área de DNS do Registro.br. A propagação leva de minutos a horas, e o
  HTTPS é gerado sozinho.
- Depois, mudar o `BETTER_AUTH_URL` na Vercel para `https://<domínio>` e fazer um novo
  deploy. **Sem isso, o login não funciona no domínio novo.**

---

## 6. Plano para hoje, passo a passo

Os passos marcados **(vocês)** são de criar conta e colar credenciais: só vocês fazem.

1. ~~**(código)** Conexão do banco para a Vercel, backup, teste de restauração e
   botão "Redefinir senha".~~ **Pronto.**
2. **(vocês)** Comprar o **domínio** no Registro.br (seção 5). Pode ser feito em
   paralelo: o resto não depende dele.
3. ~~**Neon:** projeto na região São Paulo, ligado ao repositório.~~ **Pronto
   (20/12/2026).** Projeto `orange-mouse-50637075` ("jtm", na conta do projeto), região
   `aws-sa-east-1`, Postgres 18, branch `production`. O `neon init` criou o `neon.ts`
   (com `auth: false`: o Neon Auth fica desligado, quem cuida do login é o Better Auth)
   e o `.neon` (ignorado pelo Git). As credenciais ficam em **`.env.neon`**, também
   ignorado pelo Git: `DATABASE_URL` é o endereço **com pooler** (vai para a Vercel) e
   `DATABASE_URL_UNPOOLED` é o **direto** (migrações e backup). O `.env` continua
   apontando para o Docker, para o seed e o `npm run dev` nunca mexerem na produção.
   Console: <https://console.neon.tech/app/projects/orange-mouse-50637075/>
4. ~~**Migrações** no Neon.~~ **Pronto (20/12/2026):** 14 tabelas, 3 views, 3 níveis,
   4 disciplinas e a regra de níveis sobrepostos. Nenhum usuário, nenhum aluno. Para
   migrações futuras (com o endereço direto):
   ```bash
   set -a; . ./.env.neon; set +a; DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run db:migrate
   ```
   **Nunca rodar o seed** no banco de produção.
5. **(vocês)** Configurar o **backup** seguindo [`ops/backup/README.md`](../ops/backup/README.md):
   chaves `age`, bucket no R2, repositório privado e segredos. Rodar o backup e o teste
   de restauração à mão uma vez e conferir o arquivo no R2.
6. **(vocês)** Fazer o **teste de restauração à mão** (`ops/backup/restaurar-local.sh`)
   e anotar em `docs/restauracoes.md`.
7. **(vocês)** Criar conta na **Vercel**, importar o repositório do GitHub e colar as
   variáveis: `DATABASE_URL` (com pooler), `BETTER_AUTH_SECRET` (novo),
   `BETTER_AUTH_URL` (o endereço que a Vercel der, com `https://`). Deploy.
   - Marcar as variáveis **só no ambiente "Production"**. Assim as versões de teste
     (*preview*) que a Vercel cria a cada branch não mexem no banco real.
   - Em *Settings → Functions*, escolher a região **São Paulo (`gru1`)**, a mesma do
     Neon. Na região padrão (EUA), cada consulta atravessaria o continente.
   - **HTTPS:** a Vercel gera e renova o certificado sozinha, no `.vercel.app` e em
     domínio próprio. O Better Auth liga os cookies seguros porque o `BETTER_AUTH_URL`
     começa com `https://`. A ligação com o Neon já é criptografada (`sslmode=require`
     no endereço). Não há nada para configurar à mão.
8. **(vocês)** Ligar o **domínio** à Vercel e trocar o `BETTER_AUTH_URL` (seção 5).
9. **(coordenador)** Criar o **primeiro administrador**: ele abre o site, clica em
   "Criar conta" e cadastra o e-mail e uma senha forte (a conta nasce pendente). Em
   seguida, no painel do Neon (*SQL Editor*), roda uma vez:
   ```sql
   update "user" set role = 'admin' where email = 'email-do-coordenador@...';
   ```
   Conferir que apareceu `UPDATE 1`. Ele sai e entra de novo, já como administrador.
   Daqui em diante, os tutores se cadastram pelo site e ele aprova pela tela de usuários.
10. **Conferir em produção:** login do admin; criar uma conta de tutor e aprovar;
    redefinir a senha dela; cadastrar um aluno; criar uma aula e fazer a chamada;
    baixar um PDF e um Excel; ver o histórico.
11. **Só depois que o backup do passo 5 existir:** cadastrar os alunos reais (à mão ou
    pelo importador, quando existir).
12. **Pôr no site antigo** (Netlify) um link "Sistema de frequência" para o endereço novo.

---

## Fontes (consultadas em 20/12/2026)

- Neon, plano gratuito e limites: <https://neon.com/docs/introduction/plans>, <https://neon.com/faqs/free-plan-limits-and-quotas>, <https://neon.com/guides/neon-vs-supabase-free-plan>
- Neon, região São Paulo: <https://neon.com/docs/changelog/2025-02-28>, <https://neon.com/docs/introduction/regions>
- Supabase, pausa de projetos gratuitos: <https://supabase.com/docs/guides/platform/free-project-pausing>
- Vercel, plano Hobby: <https://vercel.com/docs/plans/hobby>, <https://vercel.com/docs/functions/limitations>
- Netlify, plano gratuito por créditos: <https://docs.netlify.com/manage/billing/billing-for-credit-based-plans/credit-based-pricing-plans/>
- Cloudflare R2, preços: <https://developers.cloudflare.com/r2/pricing/>
- Turso, preços: <https://turso.tech/pricing>
- Fly.io, preços 2026: <https://fly.io/pricing-update/>
- Railway, planos: <https://docs.railway.com/pricing/plans>
- Hetzner Cloud: <https://www.hetzner.com/cloud/cost-optimized>
- Litestream: <https://litestream.io/getting-started/>
- GitHub Actions, agendamentos desligados após 60 dias em repositório público: <https://docs.github.com/en/actions/how-tos/manage-workflow-runs/disable-and-enable-workflows>
