// Regras de cálculo (nota e frequência). Os mesmos cálculos existem nas views SQL.
export const META_FREQUENCIA = 0.75;

/** Nota do simulado: total de 0 a 40 dividido por 4, com uma casa decimal (27 → 6,8). */
export function nota(pontos: number[]) {
  const total = pontos.reduce((a, b) => a + b, 0);
  return Math.round((total / 4) * 10 + Number.EPSILON) / 10;
}

export const formatarNota = (n: number | null | undefined) =>
  n == null ? "—" : n.toLocaleString("pt-BR", { minimumFractionDigits: 1, maximumFractionDigits: 1 });

export const formatarPercentual = (taxa: number | null | undefined) =>
  taxa == null ? "—" : `${Math.round(taxa * 100)}%`;

export const abaixoDaMeta = (taxa: number | null | undefined) => taxa != null && taxa < META_FREQUENCIA;

export const plural = (n: number, um: string, varios: string) => `${n} ${n === 1 ? um : varios}`;
