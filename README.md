# Jovens Talentos

Sistema de frequência e simulados do treinamento olímpico **Jovens Talentos do Maranhão** (UFMA Codó). Ele registra a chamada de cada aula e os pontos de cada questão dos simulados, calcula frequência e notas, gera os relatórios e mostra quem está abaixo dos 75% de frequência exigidos pela bolsa.

**Site:** <https://www.xn--jovenstalentosdomaranho-s7b.com.br> (no navegador, dá para digitar `jovenstalentosdomaranhão.com.br`, com o til)

Desenvolvido por Sérgio Guthyerres e Alexandre Martins.

| Quero... | Vá para |
| --- | --- |
| Usar uma IA para entender ou mudar o sistema | [Trabalhar com uma IA](#trabalhar-com-uma-ia) |
| Saber como frequência, notas e alertas são calculados | [Regras do programa](#regras-do-programa) |
| Entender, fazer, baixar ou abrir um backup | [Backup, passo a passo](#backup) |
| Saber onde o site está hospedado e como publicar | [Produção](#produção) |
| Rodar no meu computador | [Como executar](#como-executar) |
| Importar planilhas da coordenação | [Importar planilhas](#importar-planilhas) |
| Ver banco, rotas e diagramas | [Documentação técnica](#documentação-técnica) |

## Trabalhar com uma IA

Abra a pasta do projeto num agente que lê arquivos (Claude Code, Codex, Cursor ou parecido) e comece com um pedido assim:

```text
Leia o README.md e o AGENTS.md antes de qualquer coisa. Depois me explique, em
linguagem simples, como o sistema funciona. Não mude arquivos, não acesse o banco de
produção e não publique nada sem me perguntar.
```

Exemplos de pedidos: "explique como a frequência é calculada e em que arquivo", "adicione o telefone do responsável ao cadastro do aluno, testando só no banco local", "confira se o backup de hoje funcionou".

### Regras para quem mexer no código, pessoa ou IA

1. **Dados de alunos são de menores de idade.** Planilhas, cópias do banco, nomes e prints nunca entram neste repositório, que é público. Também não cole esses dados numa IA sem necessidade.
2. **Senhas e endereços de banco ficam só no `.env`, na Vercel e nos segredos do GitHub.** Nunca no código, no README ou numa conversa.
3. **Teste no banco local** (Docker), que tem dados fictícios. O `.env` deve apontar para `localhost`.
4. **Nunca rode `npm run db:seed` em produção:** ele cria contas de teste e alunos inventados.
5. **Antes de mudar algo no banco de produção,** rode um [backup](#backup) e confira se ele terminou bem.
6. **Um envio para a `main` publica o site.** Antes, rode `npm run typecheck`, `npm run lint`, `npm test` e `npm run build`.
7. **Mudança de tabela é sempre por migração:** altere `src/server/db/schema.ts` e rode `npm run db:generate`. Não edite uma migração que já foi aplicada. Views e regras especiais ficam em SQL, em `drizzle/`.
8. **Toda leitura e escrita nova confere o papel** com `exigirPapel()`. Toda escrita também valida com Zod e grava em `historico`, na mesma transação.
9. **Aluno não é apagado:** é desligado, com motivo e data.
10. **O Next.js 16 mudou em relação a versões antigas.** Consulte `node_modules/next/dist/docs/` antes de escrever código, como pede o [`AGENTS.md`](AGENTS.md).

### Onde mexer

| Para mudar | Arquivo |
| --- | --- |
| Quem pode fazer o quê | `src/lib/permissoes.ts` |
| Meta de 75% e cálculo da nota | `src/lib/calculos.ts` **e** as views em `drizzle/` (o cálculo existe nos dois) |
| Campos e mensagens dos formulários | `src/lib/validations/` e o formulário em `src/components/` |
| O que cada botão grava | `src/server/actions/escola.ts` |
| O que cada tela mostra | `src/server/queries/` e a página em `src/app/(app)/` |
| PDFs e planilhas gerados | `src/server/relatorios/` e `src/app/api/relatorios/[tipo]/route.ts` |
| Logo e cores | `src/assets/`, `src/components/marca.tsx` e `src/app/globals.css` |

## Regras do programa

| Regra | Como o sistema faz |
| --- | --- |
| Níveis | Nível 1: 6º e 7º ano. Nível 2: 8º e 9º. Nível 3: Ensino Médio. O aluno fica em um nível por vez, e o sistema guarda o período em cada um. |
| Disciplinas | Geometria, Teoria dos Números, Combinatória e Álgebra |
| Frequência | Presenças ÷ aulas com chamada em que o aluno foi registrado. **Falta justificada não conta como presença.** |
| Meta | Abaixo de 75% gera alerta. Exatos 75% não geram. |
| Quem entra na chamada | Alunos ativos que estavam no nível na data da aula. Quem não for marcado é salvo com falta. |
| Nota do simulado | 4 questões, uma por disciplina, de 0 a 10. Total ÷ 4, com uma casa (27 pontos = 6,8). |
| Faltou ao simulado | Fica com nota zero e entra na média |
| Alertas do Início | Frequência abaixo de 75% e 2 simulados seguidos sem fazer |
| Bolsa | O aluno é bolsista (com a fundação, como FAPEMA) ou voluntário |

## Produção

| O quê | Onde fica |
| --- | --- |
| Site | Vercel, em São Paulo (`gru1`, definido no `vercel.json`), com HTTPS automático |
| Banco | Neon, PostgreSQL 18, em São Paulo |
| Código que publica o site | `jovens-talentos`, na conta do GitHub do projeto (`jovenstalentosdomaranhao-lang`) |
| Cópias do banco | `jovens-talentos-backup`, repositório **privado** na mesma conta |
| Domínio | Registro.br. Precisa ser renovado: vencido, o site sai do ar. |

O repositório em `SergioGuthyerres/jovens-talentos` é uma cópia do código e não publica o site.

### Publicar uma mudança

1. Teste no computador e rode as verificações da regra 6.
2. Se houver migração nova, faça um backup e aplique-a no Neon **antes** de publicar, pelo endereço **direto** (sem `-pooler`). Com ele em `DATABASE_URL_UNPOOLED`, no arquivo `.env.neon`:
   ```bash
   set -a; . ./.env.neon; set +a; DATABASE_URL="$DATABASE_URL_UNPOOLED" npm run db:migrate
   ```
   O `.env.neon` não vem no repositório. Os endereços estão no painel do Neon, em *Connect*.
3. Envie para a `main` do repositório do projeto. A Vercel publica sozinha.
4. Abra o site e confira. Se algo quebrou, volte à versão anterior no painel da Vercel, em *Deployments*. Isso volta o código, não o banco.

### Variáveis na Vercel (só em *Production*)

| Variável | Valor |
| --- | --- |
| `DATABASE_URL` | Endereço do Neon **com** `-pooler` |
| `BETTER_AUTH_SECRET` | Segredo do login. Se for trocado, todos precisam entrar de novo. |
| `BETTER_AUTH_URL` | Endereço exato do site, com `https://` e `www`, sem barra no fim. **Se estiver errado, ninguém entra.** |

Mudou uma variável? Faça um *Redeploy*: antes disso ela não vale. As decisões de hospedagem e os custos estão em [`docs/deploy.md`](docs/deploy.md).

## Backup

### Como funciona

Todo dia, por volta das **3h**, sem ninguém precisar fazer nada, o GitHub Actions do repositório **privado** [`jovens-talentos-backup`](https://github.com/jovenstalentosdomaranhao-lang/jovens-talentos-backup):

```mermaid
flowchart LR
  A[(Banco no Neon)] --> B["1 · Copia<br/>o banco inteiro"]
  B --> C["2 · Protege<br/>com senha"]
  C --> D["3 · Salva em<br/>backups/ANO/MÊS"]
  D --> E["4 · Restaura num<br/>banco vazio de teste"]
  E --> F{"5 · Está tudo lá?"}
  F -->|sim| G[Execução verde]
  F -->|não| H[Execução vermelha<br/>e e-mail do GitHub]
```

A conferência do passo 5 olha as tabelas, as regras do banco e se há um administrador ativo. Também acusa erro se a cópia tiver menos da metade do tamanho da anterior.

Três coisas para guardar:

- **Sem a senha do backup, nenhuma cópia abre.** Ela não está neste repositório nem pode ser recuperada. Guarde-a em dois lugares seguros e não a troque sem necessidade: cada cópia só abre com a senha do dia em que foi feita.
- **Perda máxima:** o que foi lançado desde a última cópia, até cerca de um dia.
- **Todas as cópias ficam na conta do GitHub.** Se ela for apagada, elas vão junto. Uma vez por mês, vale baixar uma cópia para um pen drive ou HD.

### Conferir se o backup de hoje funcionou

1. Entre no GitHub com a **conta do projeto** (com outra conta, a página dá erro 404).
2. Abra [*Actions → Backup diário*](https://github.com/jovenstalentosdomaranhao-lang/jovens-talentos-backup/actions/workflows/backup.yml).
3. A execução mais recente deve estar **verde** e ter a data de hoje. Clique nela para ver quantos alunos, aulas e presenças foram copiados.

Se estiver vermelha, clique nela e veja em qual passo parou. Os avisos por e-mail são ligados em [*Settings → Notifications → Actions*](https://github.com/settings/notifications).

### Fazer um backup agora

Faça antes de qualquer mudança grande, como importar planilhas ou alterar o banco.

1. Abra [*Actions → Backup diário*](https://github.com/jovenstalentosdomaranhao-lang/jovens-talentos-backup/actions/workflows/backup.yml) com a conta do projeto.
2. Clique em **Run workflow** e confirme no botão verde.
3. Espere cerca de 1 minuto e recarregue a página. Só siga em frente com a execução verde.

### Baixar uma cópia

1. Abra a pasta [`backups`](https://github.com/jovenstalentosdomaranhao-lang/jovens-talentos-backup/tree/main/backups) e escolha o ano e o mês.
2. O nome traz a data e a hora de Fortaleza: `jt-2026-12-20-2352.dump.gpg` foi feita em 20/12/2026, às 23h52.
3. Clique no arquivo e depois no botão de download (**Download raw file**).

O arquivo está protegido: não abre no Excel nem com dois cliques. O próximo passo mostra como ver o conteúdo.

### Abrir uma cópia e ver os dados

Isto roda só no seu computador e **não mexe no site**. Você precisa do projeto já preparado ([Como executar](#como-executar)), do Docker aberto e da senha do backup. No Windows, use o terminal do WSL.

1. Na pasta do projeto, rode o comando com o caminho do arquivo que você baixou, e digite a senha quando ele pedir (ela não aparece na tela):
   ```bash
   MANTER=1 ops/backup/restaurar-local.sh ~/Downloads/jt-2026-12-20-2352.dump.gpg
   ```
   No fim, deve aparecer **"Restauração OK"** com as contagens.
2. Abra o sistema usando essa cópia:
   ```bash
   DATABASE_URL=postgresql://postgres:teste@localhost:5434/postgres npm run dev
   ```
3. Entre em <http://localhost:3000> com o e-mail e a senha que você usava no site **na data da cópia**. Tudo o que você mudar ali fica só na cópia.
4. Ao terminar, aperte Ctrl+C e apague a cópia aberta e o arquivo baixado, porque os dados são reais:
   ```bash
   docker rm -f jt-restauro
   rm ~/Downloads/jt-2026-12-20-2352.dump.gpg
   ```

Para só **testar** se a cópia abre, rode o comando do passo 1 sem o `MANTER=1`: ele confere e apaga tudo sozinho. Vale fazer isso de vez em quando e anotar em [`docs/restauracoes.md`](docs/restauracoes.md).

### Recuperar dados perdidos

| O que aconteceu | O que fazer |
| --- | --- |
| Alguém errou uma chamada, uma nota ou um cadastro | Não precisa de backup: veja o valor antigo em *Histórico* e corrija pela tela |
| Sumiram alguns dados | Abra uma cópia de antes do problema (acima), confira os valores e lance de novo no site |
| O banco inteiro foi perdido ou estragado | Siga [Se precisar restaurar de verdade](ops/backup/README.md#se-precisar-restaurar-de-verdade), que cria um banco novo **sem apagar o antigo** |

Na dúvida, não apague nada: faça um backup do estado atual e peça ajuda antes de restaurar. A configuração do zero e os detalhes técnicos estão em [`ops/backup/README.md`](ops/backup/README.md).

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS 4, shadcn/ui (Base UI), ícones Lucide, toasts com Sonner |
| Formulários | React Hook Form + Zod (o mesmo esquema valida no navegador e no servidor) |
| Autenticação | Better Auth (e-mail e senha, plugin `admin` para papéis e bloqueio) |
| Banco | PostgreSQL (18 em produção, 17 no Docker local) + Drizzle ORM, com migrações em `drizzle/` |
| Relatórios | @react-pdf/renderer (PDF) e ExcelJS (planilha .xlsx), gerados num Route Handler |
| Testes | Vitest (regras de cálculo, datas, permissões e validações) |

## Como executar

Pré-requisitos: Node.js 20 ou mais novo e Docker (ou outro PostgreSQL).

```bash
npm install
cp .env.example .env          # preencha BETTER_AUTH_SECRET e SEED_ADMIN_PASSWORD
npm run db:up                 # sobe o PostgreSQL local (docker compose)
npm run db:migrate            # cria as 14 tabelas e as 3 views
npm run db:seed               # cria os usuários de teste e dados FICTÍCIOS de exemplo
npm run dev                   # http://localhost:3000
```

Para gerar o segredo: `openssl rand -base64 32`.

### Usuários criados pelo seed

Todos usam a senha definida em `SEED_ADMIN_PASSWORD` no `.env`.

| E-mail | Papel | O que vê |
| --- | --- | --- |
| `admin@jovenstalentos.local` | Administrador | Tudo, inclusive Usuários e Novo aluno |
| `tutor@jovenstalentos.local` | Tutor | Chamada, notas, alunos e relatórios |
| `pendente@jovenstalentos.local` | Pendente | Só a tela de espera, até o administrador aprovar |

Os alunos, aulas e notas do seed são inventados. Dados reais de alunos (menores de idade) não vão para o repositório.

### Outros comandos

| Comando | O que faz |
| --- | --- |
| `npm run build` | Build de produção |
| `npm run lint` / `npm run typecheck` | ESLint e checagem de tipos |
| `npm test` | Testes das regras com Vitest |
| `npm run db:generate` | Gera uma migração depois de mudar `schema.ts` |
| `npm run db:studio` | Abre o Drizzle Studio para ver o banco |
| `npm run db:importar` / `npm run db:frequencia` | Importa alunos e frequência ([Importar planilhas](#importar-planilhas)) |

## Estrutura

```
src/
├─ app/
│  ├─ (auth)/            login, cadastro, aguardando-aprovacao (layout com painel escuro)
│  ├─ (app)/             área logada (layout com menu no topo)
│  │  ├─ page.tsx        Início: aulas de hoje, notas pendentes, quem precisa de atenção
│  │  ├─ chamada/        aulas: criar, editar, excluir; [id] = fazer ou corrigir a chamada
│  │  ├─ notas/          simulados: criar, editar, excluir; [id] = lançar as notas
│  │  ├─ alunos/         lista, busca, filtros e ficha; novo e [id]/editar (só admin)
│  │  ├─ relatorios/     turma, período e download dos arquivos
│  │  └─ admin/          usuarios (aprovar, papel, desativar, redefinir senha) e historico (só admin)
│  └─ api/
│     ├─ auth/[...all]/  Route Handler do Better Auth
│     └─ relatorios/[tipo]/ Route Handler dos PDFs e planilhas
├─ components/           ui/ (shadcn), layout/, auth/, chamada/, notas/, alunos/, admin/
├─ server/
│  ├─ auth.ts            configuração do Better Auth
│  ├─ sessao.ts          obterUsuario, exigirUsuario, exigirPapel
│  ├─ db/                schema.ts (Drizzle) e conexão
│  ├─ queries/           leituras (só servidor)
│  ├─ actions/           Server Actions de escrita
│  └─ relatorios/        montagem dos PDFs e das planilhas
├─ assets/               logo do programa
├─ lib/                  validations/ (Zod), permissoes.ts, calculos.ts, datas.ts
└─ proxy.ts              redireciona para /login quem não tem cookie de sessão
drizzle/                 migrações SQL (estrutura, regras e views)
scripts/                 seed.ts (dados de exemplo) e importadores de planilha
ops/backup/              backup diário, teste de restauração e guia
docs/                    decisões de hospedagem e registro de restaurações
tests/                   testes com Vitest
```

## Como os dados circulam

- **Leitura:** as páginas são Server Components. Elas chamam funções de `server/queries`, que conferem o papel do usuário e leem o banco. Frequência e médias vêm de views SQL (`v_frequencia_aluno`, `v_desempenho_aluno`, `v_alertas`).
- **Escrita:** formulários e grades são Client Components que chamam Server Actions em `server/actions`. Cada ação confere o papel, valida com Zod, grava numa transação junto com o registro em `historico` e chama `revalidatePath`.
- **Arquivos:** os relatórios saem de `/api/relatorios/[tipo]` (Route Handler), que usa as mesmas consultas e a mesma verificação de papel das páginas. Sem sessão o pedido volta para `/login`; conta sem permissão recebe 403.
- **Client Components** só onde há estado ou evento: formulários, grade de chamada (marcações e colar o print), grade de notas (nota calculada enquanto se digita), filtros de alunos e o item ativo do menu.

## Autenticação e permissões

1. Qualquer pessoa cria conta em `/cadastro`. O plugin `admin` cria a conta com o papel `pendente`.
2. A conta pendente só vê `/aguardando-aprovacao`.
3. O administrador aprova em `/admin/usuarios` como `tutor` ou `admin`. Desativar encerra as sessões abertas. Se alguém esquecer a senha, o administrador define uma nova em "Redefinir senha" (também encerra as sessões).

Três camadas: o `proxy.ts` confere se existe cookie; o layout `(app)` lê a sessão e barra a conta pendente; `exigirPapel()` em cada query e Server Action é a verificação que vale. A tabela de permissões fica em `src/lib/permissoes.ts`.

## Funcionalidades

| Módulo | O que faz | Quem |
| --- | --- | --- |
| Acesso | Cadastro, login, logout, conta pendente, aprovação com papel, desativação e redefinição de senha | Todos / Admin |
| Chamada | Criar, editar e excluir aula (só sem chamada); marcar P ou F de todos numa tela; corrigir | Tutor e Admin |
| Notas | Criar, editar e excluir simulado (só sem notas); lançar as 4 questões com a nota calculada na hora | Tutor e Admin (corrigir: Admin) |
| Alunos | Listar, buscar e filtrar; ficha com frequência, média e áreas; cadastrar, editar, mudar de nível, desligar e reativar | Ver: todos · Alterar: Admin |
| Início | Aulas do dia, simulados sem notas, alunos abaixo de 75% ou sem fazer simulados | Tutor e Admin |
| Relatórios | Listas de frequência em PDF (uma página por aula, no modelo da UFMA), resumo da turma e notas em planilha, boletim individual em PDF, com filtro de turma e período | Tutor e Admin |
| Histórico | Quem criou, alterou ou excluiu o quê, quando, com o valor anterior | Admin |

## Importar planilhas

Os dois comandos leem o arquivo de fora do repositório, não mostram nomes na tela e **só conferem**: para gravar, repita com `--gravar`. Tudo é gravado de uma vez ou nada é, no nome do administrador informado em `--admin`.

```bash
npm run db:importar -- "/caminho/alunos.xlsx" --inicio 2026-09-21 --admin email@do-admin
npm run db:frequencia -- "/caminho/frequencia-nivel-1.csv" --ano 2026 --admin email@do-admin
```

| Comando | Formato esperado |
| --- | --- |
| `db:importar` (alunos) | `.xlsx` com uma aba: nome na coluna B e "VOLUNTÁRIO" ou a fundação na C, com linhas "NÍVEL 1", "NÍVEL 2" e "NÍVEL 3" separando os grupos |
| `db:frequencia` (um nível por arquivo) | `.csv` com nome na coluna B, vínculo na C e uma coluna por data (dd/mm). `P` = presente, `FJ` = falta justificada, vazio = falta |

- **Recusa duplicados:** alunos que já existem, ou aulas do nível já criadas nas mesmas datas.
- **Ano escolar:** entra vazio e precisa ser preenchido em *Alunos → Editar*.
- **Data sem nenhuma marcação** é tratada como dia sem aula.
- **Datas erradas na planilha:** `--ignorar 27/10,31/11` deixa de fora; `--corrigir 04/12=05/12` troca.
- **Disciplina de cada aula:** sai do quadro de horários abaixo, que está no código (`scripts/importar-frequencia.ts`). Se o horário mudar, atualize lá.

| | Segunda | Terça | Quarta | Quinta | Sábado |
| --- | --- | --- | --- | --- | --- |
| Nível 1 | Geometria | Teoria dos Números | Álgebra | | Combinatória |
| Nível 2 | Álgebra | Geometria | Teoria dos Números | | Combinatória |
| Nível 3 | Teoria dos Números | Álgebra | Geometria | Combinatória | |

Os comandos usam o banco do `.env`, que deve ser o local. Ensaie nele primeiro. Para produção, faça um backup e use o endereço direto do Neon, como em [Publicar uma mudança](#publicar-uma-mudança).

## Limites conhecidos

- **Falta justificada só entra pela importação.** A tela de chamada tem apenas presente e falta. **Salvar de novo uma chamada com falta justificada a transforma em falta comum**, a menos que o aluno seja marcado como presente.
- **Aula com chamada não é excluída pela tela**, nem simulado com notas. A chamada e as notas podem ser corrigidas.
- **Não há envio de e-mail.** Quem esquece a senha pede a um administrador, em *Usuários → Redefinir senha*. Um administrador não redefine a própria: mantenha pelo menos dois.
- **Nome do professor** não tem tela: fica na coluna `disciplina.professor` do banco.
- **Limite de tentativas de login** é contado em cada instância do servidor, então é mais fraco do que um limite único.

---

# Documentação técnica

Esta parte descreve como o sistema foi construído, com os diagramas que o GitHub desenha a partir do código Mermaid. Os nomes de tabelas, rotas e funções são os do código.

## 1. Arquitetura

Uma única aplicação Next.js. O navegador nunca acessa o banco: as leituras passam por Server Components e as escritas por Server Actions, e os arquivos saem de um Route Handler.

```mermaid
flowchart LR
  subgraph N[Navegador]
    P[Páginas HTML]
    C[Client Components<br/>formulários, grades, diálogos]
    D[Downloads<br/>PDF e .xlsx]
  end
  subgraph S[Servidor Next.js]
    X[proxy.ts<br/>tem cookie?]
    L["Layout (app)<br/>exigirUsuario()"]
    SC[Server Components<br/>páginas]
    Q[server/queries<br/>exigirPapel]
    A[server/actions<br/>exigirPapel + Zod]
    R["/api/relatorios/[tipo]<br/>Route Handler"]
    BA["/api/auth/[...all]<br/>Better Auth"]
  end
  subgraph B[PostgreSQL]
    T[(Tabelas do domínio<br/>e historico)]
    V[(Views<br/>v_frequencia_aluno<br/>v_desempenho_aluno<br/>v_alertas)]
    U[(user, session,<br/>account, verification)]
  end
  P -->|pede a página| X --> L --> SC --> Q -->|SELECT| V
  Q --> T
  C -->|chama| A -->|transação| T
  D -->|GET| R --> Q
  C -->|login e cadastro| A --> BA --> U
```

| Camada | Arquivos | Responsabilidade |
| --- | --- | --- |
| Rotas e páginas | `src/app/(auth)`, `src/app/(app)` | Montar a tela no servidor com os dados prontos |
| Componentes de cliente | `src/components/**` com `"use client"` | Estado e eventos: formulários, grades, filtros, diálogos |
| Leitura | `src/server/queries/escola.ts`, `relatorios.ts` | Consultas SQL; cada uma começa com `exigirPapel()` |
| Escrita | `src/server/actions/escola.ts`, `auth.ts` | Server Actions: papel, Zod, transação, histórico, `revalidatePath` |
| Arquivos | `src/app/api/relatorios/[tipo]/route.ts`, `src/server/relatorios/` | PDF com @react-pdf/renderer e planilha com ExcelJS |
| Sessão | `src/server/auth.ts`, `src/server/sessao.ts`, `src/proxy.ts` | Better Auth, leitura da sessão e verificação de papel |
| Regras | `src/lib/permissoes.ts`, `calculos.ts`, `validations/` | Tabela de permissões, nota, frequência e esquemas Zod |
| Banco | `src/server/db/schema.ts`, `drizzle/*.sql` | Esquema Drizzle, migrações, restrições e views |

## 2. Casos de uso

O Administrador pode tudo o que o Tutor pode. A conta pendente só vê a tela de espera.

```mermaid
flowchart LR
  V([Visitante])
  P([Conta pendente])
  T([Tutor])
  A([Administrador])

  subgraph Sistema Jovens Talentos
    UC1(Criar conta)
    UC2(Entrar e sair)
    UC3(Aguardar aprovação)
    UC4(Ver o início e os alertas)
    UC5(Criar, editar e excluir aula)
    UC6(Fazer e corrigir a chamada)
    UC7(Criar, editar e excluir simulado)
    UC8(Lançar notas)
    UC9(Consultar alunos e ficha)
    UC10(Baixar relatórios e boletim)
    UC11(Cadastrar e editar aluno)
    UC12(Mudar o nível do aluno)
    UC13(Desligar e reativar aluno)
    UC14(Corrigir notas já lançadas)
    UC15(Aprovar ou recusar conta)
    UC16(Desativar e reativar usuário)
    UC17(Consultar o histórico)
    UC18(Redefinir senha de usuário)
  end

  V --- UC1
  V --- UC2
  P --- UC3
  T --- UC2 & UC4 & UC5 & UC6 & UC7 & UC8 & UC9 & UC10
  A --- UC11 & UC12 & UC13 & UC14 & UC15 & UC16 & UC17 & UC18
  A -. herda tudo do .-> T
```

| Caso de uso | Ator | Tela | Função no servidor |
| --- | --- | --- | --- |
| Criar conta | Visitante | `/cadastro` | `cadastrar` |
| Entrar e sair | Todos | `/login`, menu | `entrar`, `sair` |
| Aprovar ou recusar conta | Admin | `/admin/usuarios` | `definirPapel`, `recusarConta` |
| Desativar e reativar usuário | Admin | `/admin/usuarios` | `alternarBloqueio` |
| Redefinir senha de usuário | Admin | `/admin/usuarios` | `redefinirSenha` |
| Criar, editar e excluir aula | Tutor | `/chamada` | `criarAula`, `editarAula`, `excluirAula` |
| Fazer e corrigir a chamada | Tutor | `/chamada/[id]` | `salvarChamada` |
| Criar, editar e excluir simulado | Tutor | `/notas` | `criarSimulado`, `editarSimulado`, `excluirSimulado` |
| Lançar e corrigir notas | Tutor (corrigir: Admin) | `/notas/[id]` | `salvarNotas` |
| Cadastrar e editar aluno | Admin | `/alunos/novo`, `/alunos/[id]/editar` | `criarAluno`, `editarAluno` |
| Mudar nível, desligar, reativar | Admin | `/alunos` (ficha) | `mudarNivel`, `desligarAluno`, `reativarAluno` |
| Ver início e alertas | Tutor | `/` | `aulasDoDia`, `simuladosSemNotas`, `alertas` |
| Baixar relatórios | Tutor | `/relatorios`, ficha | `GET /api/relatorios/[tipo]` |
| Consultar histórico | Admin | `/admin/historico` | `listarHistorico` |

## 3. Modelo entidade-relacionamento

São 14 tabelas: 10 do domínio e 4 do Better Auth. Para o desenho não ficar poluído, as chaves de autoria `aula.criado_por`, `presenca.registrado_por` e `simulado.criado_por` aparecem como FK nas tabelas, mas sem linha até `user`: as três apontam para `user.id`, como `historico.user_id`.

```mermaid
erDiagram
  ALUNO ||--o{ MATRICULA_NIVEL : "fica em"
  NIVEL ||--o{ MATRICULA_NIVEL : "recebe"
  NIVEL ||--o{ AULA : "tem"
  DISCIPLINA ||--o{ AULA : "é de"
  AULA ||--o{ PRESENCA : "registra"
  ALUNO ||--o{ PRESENCA : "recebe"
  NIVEL ||--o{ SIMULADO : "faz"
  SIMULADO ||--o{ RESULTADO : "tem"
  ALUNO ||--o{ RESULTADO : "obtém"
  RESULTADO ||--o{ PONTUACAO_QUESTAO : "detalha"
  DISCIPLINA ||--o{ PONTUACAO_QUESTAO : "é a questão de"
  USER ||--o{ SESSION : "abre"
  USER ||--o{ ACCOUNT : "tem credencial"
  USER ||--o{ HISTORICO : "faz"

  ALUNO {
    integer id PK
    text nome
    enum ano_escolar "6ef a 3em, vazio se importado"
    boolean bolsista
    text fundacao "opcional"
    enum situacao "ativo ou desligado"
    text motivo_saida "obrigatório se desligado"
    date data_saida "obrigatório se desligado"
    timestamptz criado_em
  }
  MATRICULA_NIVEL {
    integer id PK
    integer aluno_id FK
    smallint nivel_id FK
    date inicio
    date fim "vazio = nível atual"
  }
  NIVEL {
    smallint id PK
    text nome UK
  }
  DISCIPLINA {
    smallint id PK
    text nome UK
    text professor
  }
  AULA {
    integer id PK
    smallint nivel_id FK
    smallint disciplina_id FK
    date data "único com nível e disciplina"
    text criado_por FK
  }
  PRESENCA {
    integer aula_id PK, FK
    integer aluno_id PK, FK
    enum status "presente, falta, justificada"
    text motivo "obrigatório se justificada"
    text registrado_por FK
  }
  SIMULADO {
    integer id PK
    smallint nivel_id FK
    date data "único com o nível"
    text criado_por FK
  }
  RESULTADO {
    integer id PK
    integer simulado_id FK
    integer aluno_id FK
    enum status "fez, nao_fez, anulado"
  }
  PONTUACAO_QUESTAO {
    integer resultado_id PK, FK
    smallint disciplina_id PK, FK
    numeric pontos "0 a 10"
  }
  HISTORICO {
    bigint id PK
    text tabela
    text registro_id
    enum acao "criar, alterar, anular, excluir"
    jsonb antes
    jsonb depois
    text user_id FK
    timestamptz criado_em
  }
  USER {
    text id PK
    text name
    text email UK
    text role "pendente, tutor, admin"
    boolean banned
  }
  SESSION {
    text id PK
    text user_id FK
    text token UK
    timestamptz expires_at
  }
  ACCOUNT {
    text id PK
    text user_id FK
    text provider_id
    text password "hash"
  }
  VERIFICATION {
    text id PK
    text identifier
    text value
    timestamptz expires_at
  }
```

### Regras garantidas pelo banco

| Regra | Como | Onde |
| --- | --- | --- |
| Um nível por vez | `exclude using gist (aluno_id with =, daterange(inicio, fim) with &&)` | `matricula_nivel` |
| Desligado tem motivo e data | `check aluno_saida_coerente` | `aluno` |
| Uma aula por nível, disciplina e dia | `unique (nivel_id, disciplina_id, data)` | `aula` |
| Um simulado por nível e dia | `unique (nivel_id, data)` | `simulado` |
| Pontos de 0 a 10 | `check pontuacao_intervalo` | `pontuacao_questao` |
| Falta justificada exige motivo | `check presenca_motivo_obrigatorio` | `presenca` |
| Papel válido | `check user_role_check` | `user` |
| Nada some sem querer | `on delete restrict` nas chaves do domínio; excluir aula ou simulado com lançamentos é recusado | todas |

### Views de cálculo

| View | Uma linha por | Usada em |
| --- | --- | --- |
| `v_frequencia_aluno` | aluno e aula, com `presente` = 1 ou 0 | Frequência na ficha, alertas, resumo da turma |
| `v_desempenho_aluno` | aluno e simulado, com total (0 a 40), nota (total ÷ 4) e pontos por área | Média, ficha, notas e boletim |
| `v_alertas` | alerta de aluno ativo | Início e filtro "Precisa de atenção" |

`v_alertas` calcula dois alertas: frequência abaixo de 75% e 2 simulados seguidos sem fazer. Outros dois foram planejados e ainda não existem: "semana perdida" e "queda do nível numa área".

## 4. Autenticação

### Estados de uma conta

```mermaid
stateDiagram-v2
  [*] --> Pendente: cria conta em /cadastro
  Pendente --> Tutor: Admin aprova como tutor
  Pendente --> Administrador: Admin aprova como admin
  Pendente --> [*]: Admin recusa (conta apagada)
  Tutor --> Desativado: Admin desativa (sessões encerradas)
  Administrador --> Desativado: outro Admin desativa
  Desativado --> Tutor: Admin reativa
  Desativado --> Administrador: Admin reativa
```

O primeiro Administrador nunca vem da tela: no computador ele é criado pelo `npm run db:seed`; em produção, a pessoa se cadastrou e foi promovida uma vez por SQL, no painel do Neon. O papel é gravado no servidor: o formulário de cadastro não envia papel, e o plugin `admin` do Better Auth cria a conta com `defaultRole: "pendente"`.

### Login e proteção de uma página

```mermaid
sequenceDiagram
  actor U as Usuário
  participant F as LoginForm (cliente)
  participant SA as entrar() (Server Action)
  participant BA as Better Auth
  participant DB as PostgreSQL
  participant PX as proxy.ts
  participant LY as Layout (app)

  U->>F: e-mail e senha
  F->>F: valida com entrarSchema (Zod)
  F->>SA: entrar(dados)
  SA->>SA: valida de novo com Zod
  SA->>BA: signInEmail
  BA->>DB: confere o hash da senha e cria a sessão
  BA-->>SA: cookie de sessão (nextCookies)
  SA-->>U: redirect("/")
  U->>PX: GET /
  PX->>PX: tem cookie de sessão?
  PX->>LY: segue
  LY->>BA: getSession(headers)
  BA->>DB: busca sessão e usuário
  alt papel pendente
    LY-->>U: redirect /aguardando-aprovacao
  else tutor ou admin
    LY-->>U: página do início
  end
```

### Três camadas de proteção

| Camada | Arquivo | O que confere | Basta sozinha? |
| --- | --- | --- | --- |
| Proxy | `src/proxy.ts` | Se existe cookie de sessão; sem ele, manda para `/login` | Não: um cookie apagado no banco ainda passa |
| Layout | `src/app/(app)/layout.tsx` | Lê a sessão no banco; conta pendente vai para a tela de espera | Não: não protege ações nem arquivos |
| `exigirPapel()` | `src/server/sessao.ts` | Sessão válida e papel permitido em `src/lib/permissoes.ts` | Sim: está em toda query, Server Action e no Route Handler |

## 5. Como uma gravação acontece

Exemplo da chamada. As outras Server Actions seguem o mesmo roteiro.

```mermaid
sequenceDiagram
  actor T as Tutor
  participant G as ChamadaGrade (cliente)
  participant SA as salvarChamada()
  participant DB as PostgreSQL

  T->>G: marca P ou F e clica em Salvar chamada
  G->>G: botão mostra "Salvando…"
  G->>SA: salvarChamada({ aulaId, marcacoes })
  SA->>SA: exigirPapel("fazerChamada")
  SA->>SA: chamadaSchema.safeParse (Zod)
  SA->>DB: busca os alunos ativos do nível na data da aula
  SA->>DB: BEGIN
  SA->>DB: upsert em presenca (sem marcação = falta)
  SA->>DB: insert em historico (antes e depois)
  SA->>DB: COMMIT
  SA->>SA: revalidatePath("/chamada", "/", "/alunos")
  SA-->>G: { ok: true, mensagem }
  G-->>T: toast "Chamada salva: 7 presentes e 1 falta."
```

Se algo falha, a transação é desfeita e a ação devolve `{ ok: false, erro }`, que vira um toast de erro. Erros de campo voltam em `campos` e aparecem embaixo do campo, com o mesmo texto do esquema Zod.

## 6. Ciclo de vida do aluno

```mermaid
stateDiagram-v2
  [*] --> Ativo: Admin cadastra (abre período no nível)
  Ativo --> Ativo: muda de nível (fecha o período e abre outro)
  Ativo --> Desligado: Admin desliga (motivo e data, fecha o período)
  Desligado --> Ativo: Admin reativa (novo período no último nível)
```

Nenhum aluno é apagado. Presenças e notas antigas continuam ligadas ao nível em que foram feitas, porque `aula` e `simulado` guardam o próprio nível.

## 7. Mapa de rotas

```mermaid
flowchart TB
  subgraph pub["(auth): sem área de trabalho"]
    login["/login"]
    cad["/cadastro"]
    esp["/aguardando-aprovacao"]
  end
  subgraph app["(app): layout com menu no topo"]
    ini["/ Início"]
    cha["/chamada"] --> chaid["/chamada/[id]"]
    not["/notas"] --> notid["/notas/[id]"]
    alu["/alunos"] --> nov["/alunos/novo *"]
    alu --> edi["/alunos/[id]/editar *"]
    rel["/relatorios"]
    usu["/admin/usuarios *"]
    his["/admin/historico *"]
  end
  subgraph api["Route Handlers"]
    auth["/api/auth/[...all]"]
    arq["/api/relatorios/[tipo]"]
  end
  login -->|tutor ou admin| ini
  login -->|pendente| esp
  cad --> esp
  ini --> cha & not & alu & rel
  ini -->|só Admin| usu & his
  rel -->|baixar arquivos| arq
```

`*` só Administrador. O Tutor que digita o endereço recebe a tela "Só o Administrador acessa esta página", decidida no servidor. As telas de login e cadastro não chamam `/api/auth` pelo navegador: elas usam as Server Actions `entrar` e `cadastrar`, que chamam o Better Auth no servidor. A rota `/api/auth/[...all]` fica disponível para o cliente do Better Auth.

## 8. Server Components e Client Components

| Tipo | Componentes | Por quê |
| --- | --- | --- |
| Server | Todas as `page.tsx` e `layout.tsx`, `MenuTopo`, `EstadoVazio`, `Cabecalho` | Buscam dados no servidor e mandam HTML pronto, sem JavaScript extra |
| Client | `LoginForm`, `CadastroForm`, `AlunoForm`, `NovaAulaForm`, `NovoSimuladoForm` | React Hook Form com validação enquanto se digita |
| Client | `ChamadaGrade` | Estado das marcações e evento de colar o print do Meet |
| Client | `NotasGrade` | Nota calculada a cada tecla |
| Client | `FiltrosAlunos`, `NavLink` | Leem e mudam a URL (`useSearchParams`, `usePathname`) |
| Client | `AcoesAula`, `AcoesSimulado`, `AcoesAluno`, `ConfirmarExclusao`, `AprovarConta`, `BloqueioConta` | Diálogos que abrem e fecham |

Os componentes de cliente ficam nas folhas da árvore. Eles recebem os dados prontos por props e escrevem chamando Server Actions.

## 9. Testes

| Tipo | Ferramenta | O que cobre |
| --- | --- | --- |
| Unidade | Vitest (`npm test`, 18 testes) | Nota (27/40 = 6,8), meta de 75%, fuso de Fortaleza, tabela de permissões e esquemas Zod |
| Banco restaurado | `ops/backup/verificar.sql`, todo dia | Tabelas, views, regra de níveis sobrepostos, níveis, disciplinas e administrador ativo |
| Ponta a ponta | Playwright, durante o desenvolvimento (os testes não estão no repositório) | Login e cadastro, chamada, notas, CRUD, relatórios, permissões de Tutor e de conta pendente, celular a 390 px |
