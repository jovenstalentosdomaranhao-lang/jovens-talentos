# Jovens Talentos

Sistema de frequência e simulados do treinamento olímpico **Jovens Talentos do Maranhão** (UFMA Codó). Ele registra a chamada de cada aula e os pontos de cada questão dos simulados, e mostra quem está abaixo dos 75% de frequência exigidos pela bolsa.

Projeto da disciplina Desenvolvimento Front-End com Next.js (IFMA, Campus Timon).
**Dupla:** Sérgio Guthyerres e Alexandre Martins.

## Tecnologias

| Camada | Tecnologia |
| --- | --- |
| Framework | Next.js 16 (App Router), React 19, TypeScript |
| Interface | Tailwind CSS 4, shadcn/ui (Base UI), ícones Lucide, toasts com Sonner |
| Formulários | React Hook Form + Zod (o mesmo esquema valida no navegador e no servidor) |
| Autenticação | Better Auth (e-mail e senha, plugin `admin` para papéis e bloqueio) |
| Banco | PostgreSQL 17 + Drizzle ORM (migrações versionadas em `drizzle/`) |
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
├─ lib/                  validations/ (Zod), permissoes.ts, calculos.ts, datas.ts
└─ proxy.ts              redireciona para /login quem não tem cookie de sessão
drizzle/                 migrações SQL (estrutura, regras e views)
scripts/seed.ts          dados de exemplo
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

### CRUD exigido pelo trabalho

| Entidade | Cadastrar | Listar | Editar | Excluir |
| --- | --- | --- | --- | --- |
| Aluno | `/alunos/novo` | `/alunos` | `/alunos/[id]/editar` e mudar de nível | Desligar, com motivo e data. Nada é apagado, e o aluno pode ser reativado |
| Aula | `/chamada` | `/chamada` | Diálogo na lista | Exclusão real, só sem chamada lançada |
| Simulado | `/notas` | `/notas` | Diálogo na lista | Exclusão real, só sem notas lançadas |

## Entrega 4: como cada item foi atendido

| Item do enunciado | Onde está |
| --- | --- |
| Aplicação web funcional | Todas as telas leem e gravam no PostgreSQL |
| Interface responsiva | Menu no topo rola de lado no celular; tabelas rolam dentro do cartão; chamada com botões de 40 px |
| Autenticação com Better Auth | `src/server/auth.ts`, `/api/auth/[...all]`, telas de login e cadastro |
| Proteção de páginas e funcionalidades | `proxy.ts`, layout `(app)` e `exigirPapel()` em cada query, Server Action e Route Handler |
| Server e Client Components | Páginas e cartões no servidor; formulários, grades, diálogos e filtros com `"use client"` |
| Integração com PostgreSQL | Drizzle ORM, 14 tabelas, restrições `check`, `unique`, `exclude` e 3 views |
| Operações CRUD | Tabela acima |
| Validação dos formulários | Zod no navegador (React Hook Form) e de novo na Server Action, com erro embaixo do campo |
| Feedback de carregamento, sucesso e erro | `loading.tsx` com Skeleton, botões "Salvando…", toasts do Sonner, `error.tsx` e estados vazios |

## Decisões em relação à Entrega 2

- **Rotas:** seguem o protótipo de telas mais recente (Início, Chamada, Notas, Alunos, Relatórios). `/aulas/[id]/chamada` virou `/chamada/[id]`, e `/simulados/[id]/resultados` virou `/notas/[id]`.
- **Faltou no simulado:** o protótipo novo diz que o aluno "fica com nota zero". A view `v_desempenho_aluno` já conta assim. Na Entrega 2 ele ficava fora da média; falta confirmar com o cliente.
- **`cacheComponents` desligado:** com essa opção, toda leitura de sessão precisa ficar atrás de `<Suspense>`. Sem ela, as páginas que leem a sessão e o banco são renderizadas a cada requisição, o que deixa a autenticação mais simples de seguir.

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
    enum ano_escolar "6ef a 3em"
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

`v_alertas` calcula dois alertas: frequência abaixo de 75% e 2 simulados seguidos sem fazer. Os alertas de "semana perdida" e de "queda do nível numa área", previstos na Entrega 2, ainda não foram implementados.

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

O primeiro Administrador vem do `npm run db:seed`, nunca da tela. O papel é gravado no servidor: o formulário de cadastro não envia papel, e o plugin `admin` do Better Auth cria a conta com `defaultRole: "pendente"`.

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
| Banco | Script SQL da Entrega 2 | Restrições e views: níveis sobrepostos, aula repetida, pontos fora de 0 a 10, exclusão com lançamentos |
| Ponta a ponta | Playwright, durante o desenvolvimento | Login e cadastro, chamada, notas, CRUD, relatórios, permissões de Tutor e de conta pendente, celular a 390 px |
