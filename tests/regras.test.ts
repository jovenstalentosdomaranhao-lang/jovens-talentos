import { describe, expect, it } from "vitest";
import { abaixoDaMeta, formatarNota, formatarPercentual, nota, plural } from "@/lib/calculos";
import { diaPorExtenso, hojeISO } from "@/lib/datas";
import { pode } from "@/lib/permissoes";
import { alunoSchema, desligarSchema, notasSchema } from "@/lib/validations/escola";
import { cadastroSchema } from "@/lib/validations/auth";

describe("cálculo da nota (regra 8)", () => {
  it("27 de 40 pontos dá 6,8", () => expect(nota([7, 6, 7, 7])).toBe(6.8));
  it("33 de 40 pontos dá 8,3", () => expect(nota([9, 8, 7, 9])).toBe(8.3));
  it("formata com vírgula e uma casa", () => expect(formatarNota(8.25)).toBe("8,3"));
  it("sem nota mostra travessão", () => expect(formatarNota(null)).toBe("—"));
});

describe("frequência (regras 6 e 12)", () => {
  it("75% exatos não é alerta", () => expect(abaixoDaMeta(0.75)).toBe(false));
  it("74% é alerta", () => expect(abaixoDaMeta(0.74)).toBe(true));
  it("percentual arredondado", () => expect(formatarPercentual(0.666)).toBe("67%"));
  it("plural", () => { expect(plural(1, "falta", "faltas")).toBe("1 falta"); expect(plural(2, "falta", "faltas")).toBe("2 faltas"); });
});

describe("datas no fuso de Fortaleza (RNF07)", () => {
  it("às 22h de Fortaleza ainda é o mesmo dia (já é amanhã em UTC)", () =>
    expect(hojeISO(new Date("2026-12-03T01:00:00Z"))).toBe("2026-12-02"));
  it("dia por extenso", () => expect(diaPorExtenso("2026-12-02")).toBe("Quarta, 2 de dezembro"));
});

describe("permissões", () => {
  it("tutor faz chamada e lança notas", () => { expect(pode("tutor", "fazerChamada")).toBe(true); expect(pode("tutor", "lancarNotas")).toBe(true); });
  it("tutor não cadastra aluno nem gerencia usuários", () => { expect(pode("tutor", "gerenciarAlunos")).toBe(false); expect(pode("tutor", "gerenciarUsuarios")).toBe(false); });
  it("conta pendente não faz nada", () => expect(pode("pendente", "verRelatorios")).toBe(false));
});

describe("validação com Zod (RNF02)", () => {
  it("senha curta é recusada", () => expect(cadastroSchema.safeParse({ nome: "Ana Lima", email: "a@b.com", senha: "123" }).success).toBe(false));
  it("aluno sem nível é recusado", () => expect(alunoSchema.safeParse({ nome: "Ana Lima", anoEscolar: "6ef", nivelId: "", bolsista: false }).success).toBe(false));
  it("desligar exige motivo", () => expect(desligarSchema.safeParse({ motivo: "", data: "2026-12-02" }).success).toBe(false));
  it("pontos acima de 10 são recusados", () =>
    expect(notasSchema.safeParse({ simuladoId: 1, linhas: [{ alunoId: 1, faltou: false, pontos: [11, 5, 5, 5] }] }).success).toBe(false));
  it("linha sem pontos precisa estar marcada como faltou", () =>
    expect(notasSchema.safeParse({ simuladoId: 1, linhas: [{ alunoId: 1, faltou: false, pontos: null }] }).success).toBe(false));
});
