// Tabela de permissões, em um só lugar.
export type Papel = "pendente" | "tutor" | "admin";

export const PODE = {
  fazerChamada: ["tutor", "admin"],
  lancarNotas: ["tutor", "admin"],
  verRelatorios: ["tutor", "admin"],
  gerenciarAlunos: ["admin"],
  corrigirNotas: ["admin"],
  gerenciarUsuarios: ["admin"],
} as const satisfies Record<string, readonly Papel[]>;

export type Acao = keyof typeof PODE;

export function pode(papel: string | null | undefined, acao: Acao) {
  return (PODE[acao] as readonly string[]).includes(papel ?? "");
}
