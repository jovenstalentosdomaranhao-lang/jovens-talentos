import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { Card } from "@/components/ui/card";
import { AcessoRestrito } from "@/components/cabecalho";
import { AlunoForm } from "@/components/alunos/aluno-form";
import { exigirUsuario } from "@/server/sessao";
import { detalheAluno } from "@/server/queries/escola";
import { pode } from "@/lib/permissoes";
import type { AlunoDados } from "@/lib/validations/escola";

export const metadata: Metadata = { title: "Editar aluno" };

export default async function EditarAlunoPage({ params }: PageProps<"/alunos/[id]/editar">) {
  const usuario = await exigirUsuario();
  if (!pode(usuario.papel, "gerenciarAlunos")) return <AcessoRestrito />;
  const a = await detalheAluno(Number((await params).id));
  if (!a) notFound();
  return (
    <div className="mx-auto max-w-2xl">
      <p className="mb-1 text-sm text-muted-foreground"><Link href="/alunos" className="underline underline-offset-2">Alunos</Link> / <Link href={`/alunos?id=${a.id}`} className="underline underline-offset-2">{a.nome}</Link> / Editar</p>
      <h1 className="mb-5 text-3xl font-semibold">Editar aluno</h1>
      <Card className="px-5 py-5">
        <AlunoForm aluno={{ id: a.id, nome: a.nome, anoEscolar: a.anoEscolar as AlunoDados["anoEscolar"] | null, nivel: a.nivel ?? 1, bolsista: a.bolsista, fundacao: a.fundacao }} />
      </Card>
    </div>
  );
}
