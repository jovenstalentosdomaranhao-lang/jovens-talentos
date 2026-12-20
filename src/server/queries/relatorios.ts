import "server-only";
import { sql } from "drizzle-orm";
import { db } from "../db";
import { exigirPapel } from "../sessao";

const linhas = async <T>(q: ReturnType<typeof sql>) => (await db.execute(q)).rows as T[];

export type Filtro = { nivel: number | null; de: string; ate: string };
const doNivel = (col: ReturnType<typeof sql>, nivel: number | null) => (nivel ? sql`${col} = ${nivel}` : sql`true`);

// Uma linha por aluno e aula do período: alimenta a lista de frequência (uma página por aula).
export async function listaFrequencia(f: Filtro) {
  await exigirPapel("verRelatorios");
  return linhas<{ aulaId: number; data: string; nivel: number; disciplina: string; professor: string | null; aluno: string; bolsista: boolean; fundacao: string | null; status: string }>(sql`
    select a.id as "aulaId", a.data::text as data, a.nivel_id as nivel, d.nome as disciplina, d.professor,
           al.nome as aluno, al.bolsista, al.fundacao, p.status
    from aula a
    join disciplina d on d.id = a.disciplina_id
    join presenca p on p.aula_id = a.id
    join aluno al on al.id = p.aluno_id
    where a.data between ${f.de} and ${f.ate} and ${doNivel(sql`a.nivel_id`, f.nivel)}
    order by a.data, a.nivel_id, d.nome, al.nome`);
}

// Presenças, faltas e percentual de cada aluno no período (RF18).
export async function resumoTurma(f: Filtro) {
  await exigirPapel("verRelatorios");
  return linhas<{ nivel: number; aluno: string; bolsista: boolean; fundacao: string | null; presencas: number; faltas: number; aulas: number; taxa: number | null }>(sql`
    select v.nivel_id as nivel, al.nome as aluno, al.bolsista, al.fundacao,
           sum(v.presente)::int as presencas, (count(*) - sum(v.presente))::int as faltas, count(*)::int as aulas,
           avg(v.presente)::float as taxa
    from v_frequencia_aluno v join aluno al on al.id = v.aluno_id
    where v.data between ${f.de} and ${f.ate} and ${doNivel(sql`v.nivel_id`, f.nivel)}
    group by v.nivel_id, al.id order by v.nivel_id, al.nome`);
}

// Pontos de cada questão e nota de cada aluno nos simulados do período.
export async function notasPeriodo(f: Filtro) {
  await exigirPapel("verRelatorios");
  return linhas<{ data: string; nivel: number; aluno: string; status: string; geometria: number | null; teoriaNumeros: number | null; combinatoria: number | null; algebra: number | null; total: number; nota: number }>(sql`
    select d.data::text as data, d.nivel_id as nivel, al.nome as aluno, d.status,
           d.geometria::float as geometria, d.teoria_numeros::float as "teoriaNumeros", d.combinatoria::float as combinatoria,
           d.algebra::float as algebra, d.total::float as total, d.nota::float as nota
    from v_desempenho_aluno d join aluno al on al.id = d.aluno_id
    where d.data between ${f.de} and ${f.ate} and ${doNivel(sql`d.nivel_id`, f.nivel)}
    order by d.data, d.nivel_id, al.nome`);
}

export async function boletim(alunoId: number) {
  await exigirPapel("verRelatorios");
  const [aluno] = await linhas<{ nome: string; nivel: number | null; anoEscolar: string | null; bolsista: boolean; fundacao: string | null }>(sql`
    select a.nome, (select nivel_id from matricula_nivel m where m.aluno_id = a.id order by inicio desc limit 1) as nivel,
           a.ano_escolar as "anoEscolar", a.bolsista, a.fundacao
    from aluno a where a.id = ${alunoId}`);
  if (!aluno) return null;
  const frequencia = await linhas<{ disciplina: string; presencas: number; aulas: number; taxa: number | null }>(sql`
    select d.nome as disciplina, coalesce(sum(v.presente), 0)::int as presencas, count(v.aula_id)::int as aulas, avg(v.presente)::float as taxa
    from disciplina d left join v_frequencia_aluno v on v.disciplina_id = d.id and v.aluno_id = ${alunoId}
    group by d.id order by d.id`);
  const simulados = await linhas<{ data: string; status: string; pontos: (number | null)[]; total: number; nota: number }>(sql`
    select data::text as data, status, array[geometria, teoria_numeros, combinatoria, algebra]::float[] as pontos, total::float as total, nota::float as nota
    from v_desempenho_aluno where aluno_id = ${alunoId} order by data`);
  return { aluno, frequencia, simulados };
}

export async function inicioDoCiclo() {
  const [r] = await linhas<{ d: string | null }>(sql`select min(data)::text as d from aula`);
  return r?.d ?? null;
}
