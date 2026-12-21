/**
 * Importa a frequência de um nível a partir da planilha da coordenação (.csv).
 *
 * A planilha tem dados de menores de idade: ela fica FORA do repositório e
 * nunca entra no Git. Este script não mostra nomes na tela.
 *
 * Formato: a linha de cabeçalho começa com "Nível N" na coluna B, seguida de
 * "SITUAÇÃO" e das datas (dd/mm). Cada aluno ocupa uma linha: nome na coluna B,
 * vínculo na C e uma marcação por data: P = presente, FJ = falta justificada,
 * vazio = falta. Colunas depois das datas (Atrasado, %, etc.) são ignoradas.
 *
 * Regras:
 * - Os alunos já precisam estar no banco, no mesmo nível (npm run db:importar).
 * - Data sem nenhuma marcação = não houve aula: não é criada.
 * - A disciplina sai do quadro de horários (dia da semana × nível), abaixo.
 * - Aluno marcado "NÃO MATRICULADO" entra no nível na primeira presença; antes
 *   disso não recebe falta. A data de entrada dele é ajustada no banco.
 * - Recusa tudo se já houver aula do nível em alguma das datas.
 *
 * Uso:
 *   npm run db:frequencia -- <planilha.csv> --ano 2026 --admin <e-mail> [--ignorar 27/10,31/11] [--corrigir 04/12=05/12] [--gravar]
 *
 * --ignorar: datas da planilha que ficam de fora. --corrigir: troca a data escrita pela certa.
 */
import "dotenv/config";
import { readFileSync } from "node:fs";
import { and, eq, inArray, isNull, sql } from "drizzle-orm";
import { db } from "../src/server/db";
import * as t from "../src/server/db/schema";
import { registrar } from "../src/server/historico";

// Quadro de horários do programa: dia da semana (0 = domingo) → disciplina, por nível.
const QUADRO: Record<number, Record<number, string>> = {
  1: { 1: "Geometria", 2: "Teoria dos Números", 3: "Álgebra", 6: "Combinatória" },
  2: { 1: "Álgebra", 2: "Geometria", 3: "Teoria dos Números", 6: "Combinatória" },
  3: { 1: "Teoria dos Números", 2: "Álgebra", 3: "Geometria", 4: "Combinatória" },
};
const DIAS = ["domingo", "segunda", "terça", "quarta", "quinta", "sexta", "sábado"];
const MOTIVO_FJ = "Falta justificada (registrada na planilha da coordenação)";

function argumentos() {
  const a = process.argv.slice(2);
  const valor = (f: string) => { const i = a.indexOf(f); return i >= 0 ? a[i + 1] : undefined; };
  const comValor = ["--ano", "--admin", "--corrigir", "--ignorar"];
  const arquivo = a.find((x, i) => !x.startsWith("--") && !comValor.includes(a[i - 1]));
  const ano = Number(valor("--ano"));
  const admin = valor("--admin")?.trim().toLowerCase();
  if (!arquivo || !Number.isInteger(ano) || ano < 2020 || !admin) throw new Error("Uso: <planilha.csv> --ano AAAA --admin <e-mail> [--corrigir dd/mm=dd/mm,...] [--gravar]");
  const correcoes = new Map<string, string>();
  for (const par of (valor("--corrigir") ?? "").split(",").filter(Boolean)) {
    const [de, para] = par.split("=").map((s) => normalizarData(s));
    if (!de || !para) throw new Error(`Correção inválida: ${par}`);
    correcoes.set(de, para);
  }
  const ignorar = new Set<string>();
  for (const s of (valor("--ignorar") ?? "").split(",").filter(Boolean)) {
    const dm = normalizarData(s);
    if (!dm) throw new Error(`Data inválida em --ignorar: ${s}`);
    ignorar.add(dm);
  }
  return { arquivo, ano, admin, correcoes, ignorar, gravar: a.includes("--gravar") };
}

function normalizarData(s: string) {
  const m = /^\s*(\d{1,2})\/(\d{1,2})\s*$/.exec(s);
  return m ? `${m[1].padStart(2, "0")}/${m[2].padStart(2, "0")}` : null;
}

function lerCsv(texto: string) {
  const linhas: string[][] = [];
  let linha: string[] = [], campo = "", aspas = false;
  for (let i = 0; i < texto.length; i++) {
    const c = texto[i];
    if (aspas) {
      if (c === '"' && texto[i + 1] === '"') { campo += '"'; i++; }
      else if (c === '"') aspas = false;
      else campo += c;
    } else if (c === '"') aspas = true;
    else if (c === ",") { linha.push(campo); campo = ""; }
    else if (c === "\n") { linha.push(campo.replace(/\r$/, "")); linhas.push(linha); linha = []; campo = ""; }
    else campo += c;
  }
  if (campo || linha.length) { linha.push(campo); linhas.push(linha); }
  return linhas;
}

const chave = (s: string) => s.normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/\s+/g, " ").trim().toUpperCase();

async function main() {
  const { arquivo, ano, admin, correcoes, ignorar, gravar } = argumentos();
  const problemas: string[] = [];
  const linhas = lerCsv(readFileSync(arquivo, "utf8"));

  const iCab = linhas.findIndex((l) => /^N[ÍI]VEL\s*[123]/i.test((l[1] ?? "").trim()));
  if (iCab < 0) throw new Error('Não achei a linha de cabeçalho ("Nível 1", "Nível 2" ou "Nível 3" na coluna B).');
  const nivelId = Number(/([123])/.exec(linhas[iCab][1])![1]);
  const cab = linhas[iCab];

  // Colunas de data, já com as correções aplicadas.
  const colunas: { col: number; data: string; rotulo: string }[] = [];
  for (let c = 3; c < cab.length; c++) {
    const dm = normalizarData(cab[c] ?? "");
    if (!dm || ignorar.has(dm)) continue;
    const final = correcoes.get(dm) ?? dm;
    const [d, m] = final.split("/").map(Number);
    const dt = new Date(Date.UTC(ano, m - 1, d));
    if (dt.getUTCMonth() !== m - 1) { problemas.push(`a data ${final} não existe`); continue; }
    colunas.push({ col: c, data: dt.toISOString().slice(0, 10), rotulo: final });
  }
  const datasDaPlanilha = new Set(cab.slice(3).map((x) => normalizarData(x ?? "")));
  for (const dm of ignorar) if (!datasDaPlanilha.has(dm)) problemas.push(`--ignorar ${dm}: essa data não está na planilha`);
  for (const de of correcoes.keys()) if (!colunas.some((c) => normalizarData(cab[c.col])! === de)) problemas.push(`correção de ${de}: essa data não está na planilha`);

  // Alunos: linhas com nome na coluna B depois do cabeçalho (pula a linha dos dias da semana).
  const alunos = linhas.slice(iCab + 1)
    .map((l, i) => ({ linha: iCab + 2 + i, l }))
    .filter(({ l }) => (l[1] ?? "").trim() && !/^(seg|ter|qua|qui|sex|s[áa]b)/i.test((l[3] ?? "").trim()))
    .filter(({ l }) => !/^N[ÍI]VEL/i.test(l[1].trim()));

  const marca = (l: string[], col: number) => (l[col] ?? "").trim().toUpperCase();
  for (const { linha, l } of alunos)
    for (const c of colunas) {
      const v = marca(l, c.col);
      if (!["", "P", "FJ", "NÃO MATRICULADO", "NAO MATRICULADO"].includes(v)) problemas.push(`linha ${linha}, ${c.rotulo}: marcação desconhecida`);
    }

  // Data sem nenhuma marcação = não houve aula.
  const comAula = colunas.filter((c) => alunos.some(({ l }) => ["P", "FJ"].includes(marca(l, c.col))));
  const semAula = colunas.filter((c) => !comAula.includes(c));
  const datas = new Set<string>();
  for (const c of comAula) {
    if (datas.has(c.data)) problemas.push(`a data ${c.rotulo} aparece duas vezes`);
    datas.add(c.data);
    const dia = new Date(`${c.data}T00:00:00Z`).getUTCDay();
    if (!QUADRO[nivelId][dia]) problemas.push(`${c.rotulo} é ${DIAS[dia]}, e o Nível ${nivelId} não tem aula nesse dia`);
  }

  // Banco: administrador, disciplinas, alunos do nível e aulas já existentes.
  const [adm] = await db.select({ id: t.user.id }).from(t.user)
    .where(and(eq(sql`lower(${t.user.email})`, admin), eq(t.user.role, "admin"), eq(t.user.banned, false)));
  if (!adm) problemas.push("o e-mail de --admin não é de um administrador ativo");
  const disciplinas = new Map((await db.select().from(t.disciplina)).map((d) => [d.nome, d.id]));
  for (const nome of Object.values(QUADRO[nivelId])) if (!disciplinas.has(nome)) problemas.push(`disciplina "${nome}" não existe no banco`);

  const doNivel = await db.select({ alunoId: t.aluno.id, nome: t.aluno.nome, matriculaId: t.matriculaNivel.id, inicio: t.matriculaNivel.inicio })
    .from(t.matriculaNivel).innerJoin(t.aluno, eq(t.aluno.id, t.matriculaNivel.alunoId))
    .where(and(eq(t.matriculaNivel.nivelId, nivelId), isNull(t.matriculaNivel.fim), eq(t.aluno.situacao, "ativo")));
  const porNome = new Map(doNivel.map((a) => [chave(a.nome), a]));

  type Plano = { alunoId: number; matriculaId: number; inicioAtual: string; inicio: string; marcas: Map<string, string> };
  const planos: Plano[] = [];
  for (const { linha, l } of alunos) {
    const a = porNome.get(chave(l[1]));
    if (!a) { problemas.push(`linha ${linha}: aluno não encontrado no Nível ${nivelId} do banco`); continue; }
    const naoMatriculado = colunas.some((c) => /MATRICULADO/.test(marca(l, c.col)));
    const primeira = comAula.find((c) => ["P", "FJ"].includes(marca(l, c.col)));
    const inicio = naoMatriculado ? primeira?.data : a.inicio;
    if (!inicio) { problemas.push(`linha ${linha}: "não matriculado" sem nenhuma presença`); continue; }
    if (inicio < a.inicio) problemas.push(`linha ${linha}: tem marcação antes da entrada no nível (${a.inicio})`);
    planos.push({ alunoId: a.alunoId, matriculaId: a.matriculaId, inicioAtual: a.inicio, inicio, marcas: new Map(comAula.map((c) => [c.data, marca(l, c.col)])) });
  }
  const naPlanilha = new Set(planos.map((p) => p.alunoId));
  const semLinha = doNivel.filter((a) => !naPlanilha.has(a.alunoId)).length;
  if (semLinha) problemas.push(`${semLinha} aluno(s) do Nível ${nivelId} no banco não estão na planilha`);

  const existentes = datas.size ? await db.select({ data: t.aula.data }).from(t.aula)
    .where(and(eq(t.aula.nivelId, nivelId), inArray(t.aula.data, [...datas]))) : [];
  if (existentes.length) problemas.push(`já existem aulas do Nível ${nivelId} em ${existentes.length} dessas datas`);
  const comPresenca = planos.length ? await db.select({ n: sql<number>`count(*)::int` }).from(t.presenca).where(inArray(t.presenca.alunoId, planos.map((p) => p.alunoId))) : [{ n: 0 }];
  if (comPresenca[0].n) problemas.push("esses alunos já têm presenças registradas");

  // Resumo
  const cont = { presente: 0, falta: 0, justificada: 0 };
  const porDisc = new Map<string, number>();
  for (const c of comAula) {
    const disc = QUADRO[nivelId][new Date(`${c.data}T00:00:00Z`).getUTCDay()] ?? "sem disciplina no quadro";
    porDisc.set(disc, (porDisc.get(disc) ?? 0) + 1);
    for (const p of planos) {
      if (c.data < p.inicio) continue;
      const v = p.marcas.get(c.data);
      if (v === "P") cont.presente++; else if (v === "FJ") cont.justificada++; else cont.falta++;
    }
  }
  console.log(`Nível ${nivelId}: ${alunos.length} alunos na planilha, ${planos.length} encontrados no banco.`);
  console.log(`Datas: ${colunas.length} na planilha; ${comAula.length} aulas; ${semAula.length} sem nenhuma marcação (não houve aula): ${semAula.map((c) => c.rotulo).join(", ") || "nenhuma"}.`);
  for (const [d, n] of porDisc) console.log(`  ${d}: ${n} aulas`);
  console.log(`Marcações: ${cont.presente} presenças, ${cont.falta} faltas, ${cont.justificada} faltas justificadas.`);
  const ajustes = planos.filter((p) => p.inicio !== p.inicioAtual);
  if (ajustes.length) console.log(`Entrada no nível ajustada para a 1ª presença: ${ajustes.length} aluno(s) ("não matriculado"), em ${ajustes.map((p) => p.inicio).join(", ")}.`);

  if (problemas.length) {
    console.error("\nNada foi gravado. Corrija antes:");
    for (const p of problemas) console.error(`  - ${p}`);
    process.exitCode = 1;
    return;
  }
  if (!gravar) { console.log("\nTudo certo. Nada foi gravado: rode de novo com --gravar."); return; }

  await db.transaction(async (tx) => {
    for (const p of ajustes) {
      await tx.update(t.matriculaNivel).set({ inicio: p.inicio }).where(eq(t.matriculaNivel.id, p.matriculaId));
      await registrar(tx, { tabela: "matricula_nivel", registroId: p.matriculaId, acao: "alterar",
        antes: { inicio: p.inicioAtual }, depois: { inicio: p.inicio, origem: "planilha: não matriculado até a 1ª presença" }, userId: adm.id });
    }
    for (const c of comAula) {
      const disc = disciplinas.get(QUADRO[nivelId][new Date(`${c.data}T00:00:00Z`).getUTCDay()])!;
      const [nova] = await tx.insert(t.aula).values({ nivelId, disciplinaId: disc, data: c.data, criadoPor: adm.id }).returning();
      await registrar(tx, { tabela: "aula", registroId: nova.id, acao: "criar", depois: { ...nova, origem: "planilha" }, userId: adm.id });
      const linhasP = planos.filter((p) => c.data >= p.inicio).map((p) => {
        const v = p.marcas.get(c.data);
        const status = v === "P" ? "presente" as const : v === "FJ" ? "justificada" as const : "falta" as const;
        return { aulaId: nova.id, alunoId: p.alunoId, status, motivo: status === "justificada" ? MOTIVO_FJ : null, registradoPor: adm.id };
      });
      if (linhasP.length) await tx.insert(t.presenca).values(linhasP);
      await registrar(tx, { tabela: "presenca", registroId: nova.id, acao: "criar", depois: linhasP.map((p) => [p.alunoId, p.status]), userId: adm.id });
    }
  });
  console.log(`\nImportação concluída: ${comAula.length} aulas e ${cont.presente + cont.falta + cont.justificada} marcações gravadas.`);
}

main().then(() => process.exit(process.exitCode ?? 0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
