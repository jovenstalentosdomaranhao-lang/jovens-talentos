import "server-only";
import { Document, Page, StyleSheet, Text, View, renderToBuffer } from "@react-pdf/renderer";

const VINHO = "#7a1f3d";
const s = StyleSheet.create({
  pagina: { padding: 36, fontSize: 9, fontFamily: "Helvetica", color: "#1d1d1f" },
  titulo: { fontSize: 12, fontFamily: "Helvetica-Bold", textAlign: "center" },
  subtitulo: { fontSize: 10, fontFamily: "Helvetica-Bold", textAlign: "center", marginTop: 2, marginBottom: 12 },
  meta: { flexDirection: "row", justifyContent: "space-between", marginBottom: 8 },
  cab: { flexDirection: "row", backgroundColor: VINHO, color: "#fff", fontFamily: "Helvetica-Bold" },
  linha: { flexDirection: "row", borderBottomWidth: 0.5, borderColor: "#d0d0d0" },
  cel: { padding: 4 },
  rodape: { position: "absolute", bottom: 20, left: 36, right: 36, fontSize: 7, color: "#777", flexDirection: "row", justifyContent: "space-between" },
  h2: { fontSize: 11, fontFamily: "Helvetica-Bold", marginTop: 14, marginBottom: 6 },
});

const br = (iso: string) => iso.split("-").reverse().join("/");
const nota = (n: number | null) => (n == null ? "—" : n.toFixed(1).replace(".", ","));
const pct = (t: number | null) => (t == null ? "—" : `${Math.round(t * 100)}%`);

function Tabela({ colunas, linhas }: { colunas: { t: string; w: number; a?: "left" | "center" | "right" }[]; linhas: (string | number)[][] }) {
  return (
    <View>
      <View style={s.cab}>{colunas.map((c) => <Text key={c.t} style={[s.cel, { width: `${c.w}%`, textAlign: c.a ?? "left" }]}>{c.t}</Text>)}</View>
      {linhas.map((l, i) => (
        <View key={i} style={s.linha} wrap={false}>
          {l.map((v, j) => <Text key={j} style={[s.cel, { width: `${colunas[j].w}%`, textAlign: colunas[j].a ?? "left" }]}>{String(v)}</Text>)}
        </View>
      ))}
    </View>
  );
}

const Rodape = ({ emitido }: { emitido: string }) => (
  <View style={s.rodape} fixed>
    <Text>Programa Jovens Talentos do Maranhão · emitido em {br(emitido)}</Text>
    <Text render={({ pageNumber, totalPages }) => `${pageNumber} / ${totalPages}`} />
  </View>
);

export type AulaLista = { data: string; nivel: number; disciplina: string; professor: string | null; alunos: { nome: string; bolsista: boolean; fundacao: string | null; status: string }[] };

// Lista de frequência no modelo da UFMA: uma página por aula, já preenchida.
export function pdfListaFrequencia(aulas: AulaLista[], emitido: string) {
  return renderToBuffer(
    <Document title="Listas de frequência" author="Jovens Talentos">
      {aulas.map((a, i) => (
        <Page key={i} size="A4" style={s.pagina}>
          <Text style={s.titulo}>LISTA DE FREQUÊNCIA</Text>
          <Text style={s.subtitulo}>PROGRAMA JOVENS TALENTOS DO MARANHÃO | NÍVEL {a.nivel}</Text>
          <View style={s.meta}>
            <Text>Data: {br(a.data)}</Text><Text>Área: {a.disciplina}</Text><Text>Responsável: {a.professor ?? "—"}</Text>
          </View>
          <Tabela
            colunas={[{ t: "Nº", w: 7, a: "center" }, { t: "Estudante", w: 43 }, { t: "Vínculo", w: 18, a: "center" }, { t: "Fundação", w: 20, a: "center" }, { t: "P/F", w: 12, a: "center" }]}
            linhas={a.alunos.map((x, k) => [k + 1, x.nome, x.bolsista ? "Bolsista" : "Voluntário", x.bolsista ? x.fundacao ?? "—" : "Não se aplica", x.status === "presente" ? "P" : x.status === "justificada" ? "FJ" : "F"])} />
          <Rodape emitido={emitido} />
        </Page>
      ))}
    </Document>,
  );
}

export type Boletim = {
  aluno: { nome: string; nivel: number | null; anoEscolar: string | null; bolsista: boolean; fundacao: string | null };
  frequencia: { disciplina: string; presencas: number; aulas: number; taxa: number | null }[];
  simulados: { data: string; status: string; pontos: (number | null)[]; total: number; nota: number }[];
};

export function pdfBoletim(b: Boletim, emitido: string) {
  const pres = b.frequencia.reduce((a, f) => a + f.presencas, 0), aulas = b.frequencia.reduce((a, f) => a + f.aulas, 0);
  const media = b.simulados.length ? b.simulados.reduce((a, x) => a + x.nota, 0) / b.simulados.length : null;
  return renderToBuffer(
    <Document title={`Boletim de ${b.aluno.nome}`} author="Jovens Talentos">
      <Page size="A4" style={s.pagina}>
        <Text style={s.titulo}>BOLETIM INDIVIDUAL</Text>
        <Text style={s.subtitulo}>PROGRAMA JOVENS TALENTOS DO MARANHÃO</Text>
        <View style={s.meta}>
          <Text>Estudante: {b.aluno.nome}</Text><Text>Nível {b.aluno.nivel ?? "—"}</Text>
          <Text>{b.aluno.bolsista ? `Bolsista ${b.aluno.fundacao ?? ""}` : "Voluntário"}</Text>
        </View>
        <Text style={s.h2}>Frequência: {pct(aulas ? pres / aulas : null)} ({pres} de {aulas} aulas). Meta da bolsa: 75%.</Text>
        <Tabela colunas={[{ t: "Disciplina", w: 46 }, { t: "Presenças", w: 18, a: "center" }, { t: "Aulas", w: 18, a: "center" }, { t: "Frequência", w: 18, a: "center" }]}
          linhas={b.frequencia.map((f) => [f.disciplina, f.presencas, f.aulas, pct(f.taxa)])} />
        <Text style={s.h2}>Simulados: média {nota(media)}. Nota = total de 0 a 40 dividido por 4.</Text>
        <Tabela colunas={[{ t: "Data", w: 16 }, { t: "Geometria", w: 14, a: "center" }, { t: "T. Números", w: 14, a: "center" }, { t: "Combinatória", w: 14, a: "center" }, { t: "Álgebra", w: 14, a: "center" }, { t: "Total", w: 14, a: "center" }, { t: "Nota", w: 14, a: "center" }]}
          linhas={b.simulados.map((x) => x.status === "nao_fez"
            ? [br(x.data), "Faltou", "", "", "", "0", "0,0"]
            : [br(x.data), ...x.pontos.map((p) => p ?? "—"), `${x.total}/40`, nota(x.nota)])} />
        <Rodape emitido={emitido} />
      </Page>
    </Document>,
  );
}
