"use server";

import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { revalidatePath } from "next/cache";
import { auth } from "../auth";
import { db } from "../db";
import { account, aluno, aula, matriculaNivel, pontuacaoQuestao, presenca, resultado, session, simulado, user } from "../db/schema";
import { registrar } from "../historico";
import { errosDeCampo, type Resultado } from "../resultado";
import { exigirPapel, SemPermissao } from "../sessao";
import { hojeISO } from "@/lib/datas";
import { plural } from "@/lib/calculos";
import {
  alunoEdicaoSchema, alunoSchema, aulaSchema, chamadaSchema, desligarSchema, mudarNivelSchema, notasSchema, simuladoSchema,
  type AlunoDados, type AlunoEdicaoDados, type AulaDados, type DesligarDados, type MudarNivelDados, type NotasDados, type SimuladoDados,
} from "@/lib/validations/escola";
import { redefinirSenhaSchema, type RedefinirSenhaDados } from "@/lib/validations/auth";

// Cada Server Action: 1) confere papel  2) valida com Zod  3) grava numa transação
// junto com o histórico  4) revalida as páginas afetadas.
async function protegida<T>(fn: () => Promise<T>): Promise<T | Resultado> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof SemPermissao) return { ok: false, erro: e.message };
    const msg = String((e as { cause?: { constraint?: string } }).cause?.constraint ?? "");
    if (msg === "aula_unica") return { ok: false, erro: "Este nível já tem aula desta disciplina nesta data.", campos: { data: "Já existe aula desta disciplina nesta data." } };
    const codigo = (e as { cause?: { code?: string } }).cause?.code;
    if (codigo === "23503") return { ok: false, erro: "Não dá para excluir: já existem lançamentos ligados a este registro." };
    if (msg === "matricula_sem_sobreposicao") return { ok: false, erro: "A data conflita com o período atual do aluno.", campos: { data: "Use uma data depois do início no nível atual." } };
    if (msg === "simulado_unico") return { ok: false, erro: "Este nível já tem simulado nesta data.", campos: { data: "Já existe simulado nesta data." } };
    console.error(e);
    return { ok: false, erro: "Não foi possível salvar. Tente de novo." };
  }
}

export async function criarAluno(dados: AlunoDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarAlunos");
    const v = alunoSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const { nivelId, fundacao, ...resto } = v.data;
    const id = await db.transaction(async (tx) => {
      const [novo] = await tx.insert(aluno).values({ ...resto, fundacao: resto.bolsista ? fundacao || null : null }).returning();
      await tx.insert(matriculaNivel).values({ alunoId: novo.id, nivelId, inicio: hojeISO() });
      await registrar(tx, { tabela: "aluno", registroId: novo.id, acao: "criar", depois: { ...novo, nivelId }, userId: u.id });
      return novo.id;
    });
    revalidatePath("/alunos");
    return { ok: true as const, mensagem: "Aluno cadastrado.", id };
  });
}

export async function criarAula(dados: AulaDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("fazerChamada");
    const v = aulaSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const id = await db.transaction(async (tx) => {
      const [nova] = await tx.insert(aula).values({ ...v.data, criadoPor: u.id }).returning();
      await registrar(tx, { tabela: "aula", registroId: nova.id, acao: "criar", depois: nova, userId: u.id });
      return nova.id;
    });
    revalidatePath("/chamada");
    return { ok: true as const, mensagem: "Aula criada.", id };
  });
}

export async function salvarChamada(dados: { aulaId: number; marcacoes: Record<string, "presente" | "falta"> }): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("fazerChamada");
    const v = chamadaSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const [a] = await db.select().from(aula).where(eq(aula.id, v.data.aulaId));
    if (!a) return { ok: false as const, erro: "Aula não encontrada." };
    // Só alunos ativos do nível na data da aula entram na chamada.
    const doNivel = await db.select({ id: aluno.id }).from(matriculaNivel)
      .innerJoin(aluno, eq(aluno.id, matriculaNivel.alunoId))
      .where(and(eq(matriculaNivel.nivelId, a.nivelId), sql`${matriculaNivel.inicio} <= ${a.data}`,
        sql`(${matriculaNivel.fim} is null or ${matriculaNivel.fim} > ${a.data})`, eq(aluno.situacao, "ativo")));
    const linhas = doNivel.map(({ id }) => ({
      aulaId: a.id, alunoId: id, status: v.data.marcacoes[String(id)] ?? ("falta" as const), registradoPor: u.id,
    }));
    await db.transaction(async (tx) => {
      const antes = await tx.select().from(presenca).where(eq(presenca.aulaId, a.id));
      await tx.insert(presenca).values(linhas).onConflictDoUpdate({
        target: [presenca.aulaId, presenca.alunoId],
        set: { status: sql`excluded.status`, registradoPor: u.id, registradoEm: sql`now()` },
      });
      await registrar(tx, { tabela: "presenca", registroId: a.id, acao: antes.length ? "alterar" : "criar",
        antes: antes.length ? antes.map((p) => [p.alunoId, p.status]) : null, depois: linhas.map((p) => [p.alunoId, p.status]), userId: u.id });
    });
    revalidatePath("/chamada"); revalidatePath("/"); revalidatePath("/alunos");
    const presentes = linhas.filter((l) => l.status === "presente").length;
    return { ok: true as const, mensagem: `Chamada salva: ${plural(presentes, "presente", "presentes")} e ${plural(linhas.length - presentes, "falta", "faltas")}.` };
  });
}

export async function criarSimulado(dados: SimuladoDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("lancarNotas");
    const v = simuladoSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const id = await db.transaction(async (tx) => {
      const [novo] = await tx.insert(simulado).values({ ...v.data, criadoPor: u.id }).returning();
      await registrar(tx, { tabela: "simulado", registroId: novo.id, acao: "criar", depois: novo, userId: u.id });
      return novo.id;
    });
    revalidatePath("/notas");
    return { ok: true as const, mensagem: "Simulado criado.", id };
  });
}

export async function salvarNotas(dados: NotasDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("lancarNotas");
    const v = notasSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const { simuladoId, linhas } = v.data;
    await db.transaction(async (tx) => {
      const existentes = await tx.select().from(resultado)
        .where(and(eq(resultado.simuladoId, simuladoId), inArray(resultado.alunoId, linhas.map((l) => l.alunoId))));
      // Regra RF13: resultado já lançado só o Administrador corrige.
      if (existentes.length && u.papel !== "admin") throw new SemPermissao();
      for (const l of linhas) {
        const atual = existentes.find((r) => r.alunoId === l.alunoId);
        const status = l.faltou ? ("nao_fez" as const) : ("fez" as const);
        const [r] = atual
          ? await tx.update(resultado).set({ status }).where(eq(resultado.id, atual.id)).returning()
          : await tx.insert(resultado).values({ simuladoId, alunoId: l.alunoId, status }).returning();
        await tx.delete(pontuacaoQuestao).where(eq(pontuacaoQuestao.resultadoId, r.id));
        if (l.pontos) await tx.insert(pontuacaoQuestao).values(l.pontos.map((p, i) => ({ resultadoId: r.id, disciplinaId: i + 1, pontos: p })));
        await registrar(tx, { tabela: "resultado", registroId: r.id, acao: atual ? "alterar" : "criar",
          antes: atual ?? null, depois: { status, pontos: l.pontos }, userId: u.id });
      }
    });
    revalidatePath("/notas"); revalidatePath("/"); revalidatePath("/alunos");
    return { ok: true as const, mensagem: `Notas salvas para ${plural(linhas.length, "aluno", "alunos")}.` };
  });
}

export async function definirPapel(userId: string, papel: "tutor" | "admin"): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarUsuarios");
    await db.transaction(async (tx) => {
      const [antes] = await tx.select({ role: user.role }).from(user).where(eq(user.id, userId));
      await tx.update(user).set({ role: papel, updatedAt: new Date() }).where(eq(user.id, userId));
      await registrar(tx, { tabela: "user", registroId: userId, acao: "alterar", antes, depois: { role: papel }, userId: u.id });
    });
    revalidatePath("/admin/usuarios");
    return { ok: true as const, mensagem: papel === "admin" ? "Conta aprovada como Administrador." : "Conta aprovada como Tutor." };
  });
}

export async function alternarBloqueio(userId: string, bloquear: boolean): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarUsuarios");
    if (userId === u.id) return { ok: false as const, erro: "Você não pode desativar a sua própria conta." };
    await db.transaction(async (tx) => {
      await tx.update(user).set({ banned: bloquear, banReason: bloquear ? "Desativado pelo administrador" : null, updatedAt: new Date() }).where(eq(user.id, userId));
      if (bloquear) await tx.delete(session).where(eq(session.userId, userId)); // encerra as sessões abertas
      await registrar(tx, { tabela: "user", registroId: userId, acao: "alterar", depois: { banned: bloquear }, userId: u.id });
    });
    revalidatePath("/admin/usuarios");
    return { ok: true as const, mensagem: bloquear ? "Usuário desativado. As sessões abertas foram encerradas." : "Usuário reativado." };
  });
}

// Senha esquecida: o administrador define uma senha nova e passa para a pessoa.
// As sessões abertas da conta são encerradas. O histórico registra só o fato, nunca a senha.
export async function redefinirSenha(userId: string, dados: RedefinirSenhaDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarUsuarios");
    if (userId === u.id) return { ok: false as const, erro: "Use outra conta de administrador para redefinir a sua própria senha." };
    const v = redefinirSenhaSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const [alvo] = await db.select({ name: user.name, role: user.role }).from(user).where(eq(user.id, userId));
    if (!alvo) return { ok: false as const, erro: "Conta não encontrada." };
    if (alvo.role === "pendente") return { ok: false as const, erro: "Aprove ou recuse a conta pendente antes de mexer na senha." };
    const hash = await (await auth.$context).password.hash(v.data.senha); // mesmo formato que o Better Auth usa no login
    const trocou = await db.transaction(async (tx) => {
      const linhas = await tx.update(account).set({ password: hash, updatedAt: new Date() })
        .where(and(eq(account.userId, userId), eq(account.providerId, "credential"))).returning({ id: account.id });
      if (linhas.length === 0) return false;
      await tx.delete(session).where(eq(session.userId, userId));
      await registrar(tx, { tabela: "user", registroId: userId, acao: "alterar", depois: { senha: "redefinida pelo administrador" }, userId: u.id });
      return true;
    });
    if (!trocou) return { ok: false as const, erro: "Esta conta não tem senha cadastrada." };
    return { ok: true as const, mensagem: `Senha de ${alvo.name} redefinida. Passe a senha nova para a pessoa.` };
  });
}

// ── Aulas: editar e excluir (só sem chamada lançada, RF08) ─────────────────
async function semChamada(aulaId: number) {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from presenca where aula_id = ${aulaId}`)).rows as { n: number }[];
  return n === 0;
}

export async function editarAula(id: number, dados: AulaDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("fazerChamada");
    const v = aulaSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    if (!(await semChamada(id))) return { ok: false as const, erro: "Esta aula já tem chamada. Corrija a chamada em vez de mudar a aula." };
    await db.transaction(async (tx) => {
      const [antes] = await tx.select().from(aula).where(eq(aula.id, id));
      const [depois] = await tx.update(aula).set(v.data).where(eq(aula.id, id)).returning();
      await registrar(tx, { tabela: "aula", registroId: id, acao: "alterar", antes, depois, userId: u.id });
    });
    revalidatePath("/chamada"); revalidatePath("/");
    return { ok: true as const, mensagem: "Aula atualizada." };
  });
}

export async function excluirAula(id: number): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("fazerChamada");
    if (!(await semChamada(id))) return { ok: false as const, erro: "Esta aula já tem chamada lançada e não pode ser excluída." };
    await db.transaction(async (tx) => {
      const [antes] = await tx.delete(aula).where(eq(aula.id, id)).returning();
      await registrar(tx, { tabela: "aula", registroId: id, acao: "excluir", antes, userId: u.id });
    });
    revalidatePath("/chamada"); revalidatePath("/");
    return { ok: true as const, mensagem: "Aula excluída." };
  });
}

// ── Simulados: editar e excluir (só sem resultados, RF11) ──────────────────
async function semResultados(simuladoId: number) {
  const [{ n }] = (await db.execute(sql`select count(*)::int as n from resultado where simulado_id = ${simuladoId}`)).rows as { n: number }[];
  return n === 0;
}

export async function editarSimulado(id: number, dados: SimuladoDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("lancarNotas");
    const v = simuladoSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    if (!(await semResultados(id))) return { ok: false as const, erro: "Este simulado já tem notas lançadas e não pode ser alterado." };
    await db.transaction(async (tx) => {
      const [antes] = await tx.select().from(simulado).where(eq(simulado.id, id));
      const [depois] = await tx.update(simulado).set(v.data).where(eq(simulado.id, id)).returning();
      await registrar(tx, { tabela: "simulado", registroId: id, acao: "alterar", antes, depois, userId: u.id });
    });
    revalidatePath("/notas"); revalidatePath("/");
    return { ok: true as const, mensagem: "Simulado atualizado." };
  });
}

export async function excluirSimulado(id: number): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("lancarNotas");
    if (!(await semResultados(id))) return { ok: false as const, erro: "Este simulado já tem notas lançadas e não pode ser excluído." };
    await db.transaction(async (tx) => {
      const [antes] = await tx.delete(simulado).where(eq(simulado.id, id)).returning();
      await registrar(tx, { tabela: "simulado", registroId: id, acao: "excluir", antes, userId: u.id });
    });
    revalidatePath("/notas"); revalidatePath("/");
    return { ok: true as const, mensagem: "Simulado excluído." };
  });
}

// ── Alunos: editar, mudar de nível, desligar e reativar (só admin) ─────────
// Aluno nunca é apagado: "excluir" é desligar, com motivo e data (regra 3).
export async function editarAluno(id: number, dados: AlunoEdicaoDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarAlunos");
    const v = alunoEdicaoSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const { fundacao, ...resto } = v.data;
    await db.transaction(async (tx) => {
      const [antes] = await tx.select().from(aluno).where(eq(aluno.id, id));
      const [depois] = await tx.update(aluno).set({ ...resto, fundacao: resto.bolsista ? fundacao || null : null }).where(eq(aluno.id, id)).returning();
      await registrar(tx, { tabela: "aluno", registroId: id, acao: "alterar", antes, depois, userId: u.id });
    });
    revalidatePath("/alunos");
    return { ok: true as const, mensagem: "Alterações salvas.", id };
  });
}

export async function mudarNivel(alunoId: number, dados: MudarNivelDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarAlunos");
    const v = mudarNivelSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    const { nivelId, data } = v.data;
    await db.transaction(async (tx) => {
      const [atual] = await tx.select().from(matriculaNivel).where(and(eq(matriculaNivel.alunoId, alunoId), isNull(matriculaNivel.fim)));
      if (!atual) throw new Error("Aluno sem nível atual.");
      if (atual.nivelId === nivelId) return;
      if (atual.inicio >= data) {
        // Começou no nível hoje: só corrige o nível, sem criar um período vazio.
        await tx.update(matriculaNivel).set({ nivelId, inicio: data }).where(eq(matriculaNivel.id, atual.id));
      } else {
        // Fecha o período atual e abre o novo. Os resultados antigos ficam no nível antigo.
        await tx.update(matriculaNivel).set({ fim: data }).where(eq(matriculaNivel.id, atual.id));
        await tx.insert(matriculaNivel).values({ alunoId, nivelId, inicio: data });
      }
      await registrar(tx, { tabela: "matricula_nivel", registroId: alunoId, acao: "alterar", antes: { nivelId: atual.nivelId }, depois: { nivelId, desde: data }, userId: u.id });
    });
    revalidatePath("/alunos"); revalidatePath("/");
    return { ok: true as const, mensagem: `Aluno agora está no Nível ${nivelId}.` };
  });
}

export async function desligarAluno(alunoId: number, dados: DesligarDados): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarAlunos");
    const v = desligarSchema.safeParse(dados);
    if (!v.success) return errosDeCampo(v.error);
    await db.transaction(async (tx) => {
      const [antes] = await tx.select().from(aluno).where(eq(aluno.id, alunoId));
      await tx.update(aluno).set({ situacao: "desligado", motivoSaida: v.data.motivo, dataSaida: v.data.data }).where(eq(aluno.id, alunoId));
      await tx.update(matriculaNivel).set({ fim: sql`greatest(${matriculaNivel.inicio}, ${v.data.data}::date)` })
        .where(and(eq(matriculaNivel.alunoId, alunoId), isNull(matriculaNivel.fim)));
      await registrar(tx, { tabela: "aluno", registroId: alunoId, acao: "alterar", antes: { situacao: antes?.situacao },
        depois: { situacao: "desligado", motivo: v.data.motivo, data: v.data.data }, userId: u.id });
    });
    revalidatePath("/alunos"); revalidatePath("/");
    return { ok: true as const, mensagem: "Aluno desligado. O histórico dele foi mantido." };
  });
}

export async function reativarAluno(alunoId: number): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarAlunos");
    const hoje = hojeISO();
    await db.transaction(async (tx) => {
      const [ultima] = (await tx.execute(sql`select nivel_id, fim::text as fim from matricula_nivel where aluno_id = ${alunoId} order by inicio desc limit 1`)).rows as { nivel_id: number; fim: string | null }[];
      await tx.update(aluno).set({ situacao: "ativo", motivoSaida: null, dataSaida: null }).where(eq(aluno.id, alunoId));
      if (ultima && ultima.fim) await tx.insert(matriculaNivel).values({ alunoId, nivelId: ultima.nivel_id, inicio: ultima.fim > hoje ? ultima.fim : hoje });
      await registrar(tx, { tabela: "aluno", registroId: alunoId, acao: "alterar", antes: { situacao: "desligado" }, depois: { situacao: "ativo" }, userId: u.id });
    });
    revalidatePath("/alunos"); revalidatePath("/");
    return { ok: true as const, mensagem: "Aluno reativado no último nível em que estava." };
  });
}

// Recusar uma conta pendente: a conta é apagada (sessões e credencial vão junto,
// por cascade) e a recusa fica no histórico. Conta já aprovada não é apagada:
// para ela existe "Desativar", que mantém o que a pessoa lançou.
export async function recusarConta(userId: string): Promise<Resultado> {
  return protegida(async () => {
    const u = await exigirPapel("gerenciarUsuarios");
    const [alvo] = await db.select({ id: user.id, name: user.name, email: user.email, role: user.role }).from(user).where(eq(user.id, userId));
    if (!alvo) return { ok: false as const, erro: "Conta não encontrada. Ela pode já ter sido recusada." };
    if (alvo.role !== "pendente") return { ok: false as const, erro: "Só contas pendentes podem ser recusadas. Use Desativar para contas aprovadas." };
    await db.transaction(async (tx) => {
      await tx.delete(user).where(eq(user.id, userId));
      await registrar(tx, { tabela: "user", registroId: userId, acao: "excluir", antes: { nome: alvo.name, email: alvo.email, role: "pendente" }, depois: { recusada: true }, userId: u.id });
    });
    revalidatePath("/admin/usuarios");
    return { ok: true as const, mensagem: `Conta de ${alvo.name} recusada.` };
  });
}
