/**
 * Importa os alunos da planilha da coordenação (.xlsx) para o banco.
 *
 * A planilha tem dados de menores de idade: ela fica FORA do repositório e
 * nunca entra no Git. Este script só lê o arquivo e não mostra nomes na tela.
 *
 * Formato esperado (uma aba): coluna B com o nome e coluna C com o vínculo
 * ("VOLUNTÁRIO" ou o nome da fundação que paga a bolsa, como "FAPEMA").
 * Linhas "NÍVEL 1", "NÍVEL 2" e "NÍVEL 3" abrem cada nível.
 * O ano escolar fica vazio e é preenchido depois, na tela Editar do aluno.
 *
 * Uso:
 *   npm run db:importar -- <planilha.xlsx> --inicio AAAA-MM-DD --admin <e-mail>            (só confere)
 *   npm run db:importar -- <planilha.xlsx> --inicio AAAA-MM-DD --admin <e-mail> --gravar   (grava)
 *
 * --inicio: data de entrada no nível (as chamadas a partir dela incluem o aluno).
 * --admin:  e-mail do administrador que fica registrado no histórico.
 * Grava tudo numa transação só e recusa a importação se algum nome já existir.
 */
import "dotenv/config";
import ExcelJS from "exceljs";
import { and, eq, inArray, sql } from "drizzle-orm";
import { db } from "../src/server/db";
import * as t from "../src/server/db/schema";
import { registrar } from "../src/server/historico";

type Linha = { linha: number; nome: string; nivelId: number; bolsista: boolean; fundacao: string | null };

function argumentos() {
  const a = process.argv.slice(2);
  const valor = (flag: string) => { const i = a.indexOf(flag); return i >= 0 ? a[i + 1] : undefined; };
  const arquivo = a.find((x, i) => !x.startsWith("--") && !["--inicio", "--admin"].includes(a[i - 1]));
  const inicio = valor("--inicio");
  const admin = valor("--admin")?.trim().toLowerCase();
  if (!arquivo || !inicio || !admin) throw new Error("Uso: <planilha.xlsx> --inicio AAAA-MM-DD --admin <e-mail> [--gravar]");
  if (!/^\d{4}-\d{2}-\d{2}$/.test(inicio) || Number.isNaN(Date.parse(`${inicio}T00:00:00Z`))) throw new Error("--inicio precisa ser uma data AAAA-MM-DD.");
  return { arquivo, inicio, admin, gravar: a.includes("--gravar") };
}

const texto = (v: ExcelJS.CellValue): string => {
  if (v == null) return "";
  if (typeof v === "object" && "text" in v) return String(v.text);
  if (typeof v === "object" && "result" in v) return String(v.result ?? "");
  return String(v);
};
const limpar = (s: string) => s.replace(/\s+/g, " ").trim();
const chave = (s: string) => limpar(s).toLocaleUpperCase("pt-BR");

async function lerPlanilha(arquivo: string) {
  const wb = new ExcelJS.Workbook();
  await wb.xlsx.readFile(arquivo);
  if (wb.worksheets.length !== 1) throw new Error(`A planilha tem ${wb.worksheets.length} abas; esperava 1.`);
  const linhas: Linha[] = [];
  const problemas: string[] = [];
  let nivelId: number | null = null;
  wb.worksheets[0].eachRow({ includeEmpty: false }, (r, n) => {
    const nome = limpar(texto(r.getCell(2).value));
    const vinculo = chave(texto(r.getCell(3).value));
    const outras = [1, 4, 5, 6].filter((c) => limpar(texto(r.getCell(c).value)) !== "");
    if (outras.length) problemas.push(`linha ${n}: há dados fora das colunas B e C`);
    const secao = /^N[ÍI]VEL\s*([123])$/i.exec(nome);
    if (secao) { nivelId = Number(secao[1]); return; }
    if (!nome && !vinculo) return;
    if (nivelId == null) { problemas.push(`linha ${n}: aluno antes da primeira linha "NÍVEL"`); return; }
    if (nome.length < 3 || nome.split(" ").length < 2) problemas.push(`linha ${n}: nome incompleto`);
    if (!vinculo) problemas.push(`linha ${n}: sem vínculo (voluntário ou fundação)`);
    if (vinculo.length > 60) problemas.push(`linha ${n}: vínculo longo demais`);
    const voluntario = vinculo === "VOLUNTÁRIO" || vinculo === "VOLUNTARIO";
    linhas.push({ linha: n, nome, nivelId, bolsista: !voluntario, fundacao: voluntario ? null : vinculo });
  });
  const vistos = new Map<string, number>();
  for (const l of linhas) {
    const k = chave(l.nome);
    if (vistos.has(k)) problemas.push(`linhas ${vistos.get(k)} e ${l.linha}: mesmo nome`);
    else vistos.set(k, l.linha);
  }
  return { linhas, problemas };
}

async function main() {
  const { arquivo, inicio, admin, gravar } = argumentos();
  const { linhas, problemas } = await lerPlanilha(arquivo);

  const resumo = new Map<string, number>();
  for (const l of linhas) {
    const k = `Nível ${l.nivelId} · ${l.bolsista ? l.fundacao : "voluntário"}`;
    resumo.set(k, (resumo.get(k) ?? 0) + 1);
  }
  console.log(`Planilha: ${linhas.length} alunos.`);
  for (const [k, n] of [...resumo].sort()) console.log(`  ${k}: ${n}`);

  const [adm] = await db.select({ id: t.user.id }).from(t.user)
    .where(and(eq(sql`lower(${t.user.email})`, admin), eq(t.user.role, "admin"), eq(t.user.banned, false)));
  if (!adm) problemas.push("o e-mail de --admin não é de um administrador ativo");

  const existentes = await db.select({ nome: t.aluno.nome }).from(t.aluno);
  const jaNoBanco = new Set(existentes.map((e) => chave(e.nome)));
  const repetidos = linhas.filter((l) => jaNoBanco.has(chave(l.nome)));
  if (repetidos.length) problemas.push(`${repetidos.length} aluno(s) já estão no banco (linhas ${repetidos.map((l) => l.linha).join(", ")})`);

  const niveis = await db.select({ id: t.nivel.id }).from(t.nivel).where(inArray(t.nivel.id, [1, 2, 3]));
  if (niveis.length !== 3) problemas.push("o banco não tem os níveis 1, 2 e 3");

  console.log(`Banco: ${existentes.length} aluno(s) antes da importação. Entrada no nível em ${inicio}.`);
  if (problemas.length) {
    console.error("\nNada foi gravado. Corrija antes:");
    for (const p of problemas) console.error(`  - ${p}`);
    process.exitCode = 1;
    return;
  }
  if (!gravar) { console.log("\nTudo certo. Nada foi gravado: rode de novo com --gravar."); return; }

  await db.transaction(async (tx) => {
    for (const l of linhas) {
      const [novo] = await tx.insert(t.aluno).values({ nome: l.nome, anoEscolar: null, bolsista: l.bolsista, fundacao: l.fundacao }).returning();
      await tx.insert(t.matriculaNivel).values({ alunoId: novo.id, nivelId: l.nivelId, inicio });
      await registrar(tx, { tabela: "aluno", registroId: novo.id, acao: "criar", depois: { ...novo, nivelId: l.nivelId, origem: "planilha" }, userId: adm.id });
    }
  });
  const [{ total }] = await db.select({ total: sql<number>`count(*)::int` }).from(t.aluno);
  console.log(`\nImportação concluída: ${linhas.length} alunos gravados. Total no banco: ${total}.`);
}

main().then(() => process.exit(process.exitCode ?? 0)).catch((e) => { console.error(e instanceof Error ? e.message : e); process.exit(1); });
