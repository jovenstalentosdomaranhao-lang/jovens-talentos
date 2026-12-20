// Esquema do banco (Drizzle ORM). Segue a modelagem da Entrega 2:
// 10 tabelas do domínio + 4 do Better Auth. As views e a restrição de
// períodos sobrepostos estão na migração SQL drizzle/0001_regras_e_views.sql.
import { sql } from "drizzle-orm";
import {
  bigint, boolean, check, date, index, integer, jsonb, numeric, pgEnum, pgTable,
  primaryKey, smallint, text, timestamp, unique,
} from "drizzle-orm/pg-core";

// ── Tipos ──────────────────────────────────────────────────────────────────
export const situacaoAluno = pgEnum("situacao_aluno", ["ativo", "desligado"]);
export const statusPresenca = pgEnum("status_presenca", ["presente", "falta", "justificada"]);
export const statusResultado = pgEnum("status_resultado", ["fez", "nao_fez", "anulado"]);
export const acaoHistorico = pgEnum("acao_historico", ["criar", "alterar", "anular", "excluir"]);
export const anoEscolar = pgEnum("ano_escolar", ["6ef", "7ef", "8ef", "9ef", "1em", "2em", "3em"]);

const criadoEm = () => timestamp("criado_em", { withTimezone: true }).notNull().defaultNow();

// ── Better Auth (com os campos do plugin admin) ────────────────────────────
export const user = pgTable("user", {
  id: text("id").primaryKey(),
  name: text("name").notNull(),
  email: text("email").notNull().unique(),
  emailVerified: boolean("email_verified").notNull().default(false),
  image: text("image"),
  role: text("role").notNull().default("pendente"),
  banned: boolean("banned").notNull().default(false),
  banReason: text("ban_reason"),
  banExpires: timestamp("ban_expires", { withTimezone: true }),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [check("user_role_check", sql`${t.role} in ('pendente', 'tutor', 'admin')`)]);

export const session = pgTable("session", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  token: text("token").notNull().unique(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  ipAddress: text("ip_address"),
  userAgent: text("user_agent"),
  impersonatedBy: text("impersonated_by"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("session_user_idx").on(t.userId)]);

export const account = pgTable("account", {
  id: text("id").primaryKey(),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "cascade" }),
  accountId: text("account_id").notNull(),
  providerId: text("provider_id").notNull(),
  password: text("password"),
  accessToken: text("access_token"),
  refreshToken: text("refresh_token"),
  idToken: text("id_token"),
  accessTokenExpiresAt: timestamp("access_token_expires_at", { withTimezone: true }),
  refreshTokenExpiresAt: timestamp("refresh_token_expires_at", { withTimezone: true }),
  scope: text("scope"),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [index("account_user_idx").on(t.userId)]);

export const verification = pgTable("verification", {
  id: text("id").primaryKey(),
  identifier: text("identifier").notNull(),
  value: text("value").notNull(),
  expiresAt: timestamp("expires_at", { withTimezone: true }).notNull(),
  createdAt: timestamp("created_at", { withTimezone: true }).notNull().defaultNow(),
  updatedAt: timestamp("updated_at", { withTimezone: true }).notNull().defaultNow(),
});

// ── Cadastro ───────────────────────────────────────────────────────────────
export const nivel = pgTable("nivel", {
  id: smallint("id").primaryKey(),
  nome: text("nome").notNull().unique(),
});

export const disciplina = pgTable("disciplina", {
  id: smallint("id").primaryKey(),
  nome: text("nome").notNull().unique(),
  professor: text("professor"),
});

export const aluno = pgTable("aluno", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  nome: text("nome").notNull(),
  // Pode ficar vazio só em alunos importados de planilha; as telas exigem o ano ao cadastrar e ao editar.
  anoEscolar: anoEscolar("ano_escolar"),
  bolsista: boolean("bolsista").notNull().default(false),
  fundacao: text("fundacao"),
  situacao: situacaoAluno("situacao").notNull().default("ativo"),
  motivoSaida: text("motivo_saida"),
  dataSaida: date("data_saida"),
  criadoEm: criadoEm(),
}, (t) => [
  check("aluno_nome_check", sql`length(trim(${t.nome})) >= 3`),
  check("aluno_saida_coerente", sql`(${t.situacao} = 'ativo' and ${t.motivoSaida} is null and ${t.dataSaida} is null) or (${t.situacao} = 'desligado' and length(trim(${t.motivoSaida})) > 0 and ${t.dataSaida} is not null)`),
  index("aluno_situacao_idx").on(t.situacao),
]);

export const matriculaNivel = pgTable("matricula_nivel", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  alunoId: integer("aluno_id").notNull().references(() => aluno.id, { onDelete: "restrict" }),
  nivelId: smallint("nivel_id").notNull().references(() => nivel.id, { onDelete: "restrict" }),
  inicio: date("inicio").notNull(),
  fim: date("fim"),
}, (t) => [check("matricula_periodo_valido", sql`${t.fim} is null or ${t.fim} >= ${t.inicio}`)]);

// ── Frequência ─────────────────────────────────────────────────────────────
export const aula = pgTable("aula", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  nivelId: smallint("nivel_id").notNull().references(() => nivel.id, { onDelete: "restrict" }),
  disciplinaId: smallint("disciplina_id").notNull().references(() => disciplina.id, { onDelete: "restrict" }),
  data: date("data").notNull(),
  criadoPor: text("criado_por").notNull().references(() => user.id, { onDelete: "restrict" }),
  criadoEm: criadoEm(),
}, (t) => [unique("aula_unica").on(t.nivelId, t.disciplinaId, t.data), index("aula_data_idx").on(t.data)]);

export const presenca = pgTable("presenca", {
  aulaId: integer("aula_id").notNull().references(() => aula.id, { onDelete: "restrict" }),
  alunoId: integer("aluno_id").notNull().references(() => aluno.id, { onDelete: "restrict" }),
  status: statusPresenca("status").notNull(),
  motivo: text("motivo"),
  registradoPor: text("registrado_por").notNull().references(() => user.id, { onDelete: "restrict" }),
  registradoEm: timestamp("registrado_em", { withTimezone: true }).notNull().defaultNow(),
}, (t) => [
  primaryKey({ columns: [t.aulaId, t.alunoId] }),
  check("presenca_motivo_obrigatorio", sql`${t.status} <> 'justificada' or length(trim(${t.motivo})) > 0`),
  index("presenca_aluno_idx").on(t.alunoId),
]);

// ── Simulados ──────────────────────────────────────────────────────────────
export const simulado = pgTable("simulado", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  nivelId: smallint("nivel_id").notNull().references(() => nivel.id, { onDelete: "restrict" }),
  data: date("data").notNull(),
  criadoPor: text("criado_por").notNull().references(() => user.id, { onDelete: "restrict" }),
  criadoEm: criadoEm(),
}, (t) => [unique("simulado_unico").on(t.nivelId, t.data)]);

export const resultado = pgTable("resultado", {
  id: integer("id").primaryKey().generatedAlwaysAsIdentity(),
  simuladoId: integer("simulado_id").notNull().references(() => simulado.id, { onDelete: "restrict" }),
  alunoId: integer("aluno_id").notNull().references(() => aluno.id, { onDelete: "restrict" }),
  status: statusResultado("status").notNull(),
}, (t) => [unique("resultado_unico").on(t.simuladoId, t.alunoId), index("resultado_aluno_idx").on(t.alunoId)]);

export const pontuacaoQuestao = pgTable("pontuacao_questao", {
  resultadoId: integer("resultado_id").notNull().references(() => resultado.id, { onDelete: "restrict" }),
  disciplinaId: smallint("disciplina_id").notNull().references(() => disciplina.id, { onDelete: "restrict" }),
  pontos: numeric("pontos", { precision: 4, scale: 2, mode: "number" }).notNull(),
}, (t) => [
  primaryKey({ columns: [t.resultadoId, t.disciplinaId] }),
  check("pontuacao_intervalo", sql`${t.pontos} between 0 and 10`),
]);

// ── Histórico ──────────────────────────────────────────────────────────────
export const historico = pgTable("historico", {
  id: bigint("id", { mode: "number" }).primaryKey().generatedAlwaysAsIdentity(),
  tabela: text("tabela").notNull(),
  registroId: text("registro_id").notNull(),
  acao: acaoHistorico("acao").notNull(),
  antes: jsonb("antes"),
  depois: jsonb("depois"),
  userId: text("user_id").notNull().references(() => user.id, { onDelete: "restrict" }),
  criadoEm: criadoEm(),
}, (t) => [index("historico_registro_idx").on(t.tabela, t.registroId)]);
