import type { Metadata } from "next";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";
import { AcessoRestrito, Cabecalho } from "@/components/cabecalho";
import { AprovarConta, BloqueioConta, RedefinirSenha } from "@/components/admin/usuario-acoes";
import { exigirUsuario } from "@/server/sessao";
import { listarUsuarios } from "@/server/queries/escola";
import { pode } from "@/lib/permissoes";

export const metadata: Metadata = { title: "Usuários" };

const PAPEL = { pendente: "Pendente", tutor: "Tutor", admin: "Administrador" } as Record<string, string>;

export default async function UsuariosPage() {
  const eu = await exigirUsuario();
  if (!pode(eu.papel, "gerenciarUsuarios")) return <AcessoRestrito />;
  const usuarios = await listarUsuarios();
  return (
    <div className="mx-auto max-w-3xl">
      <Cabecalho titulo="Usuários" subtitulo="Contas novas ficam pendentes até você aprovar, escolhendo o papel, ou recusar." />
      <Card className="gap-0 py-0">
        <ul className="divide-y">
          {usuarios.map((u) => (
            <li key={u.id} className="flex flex-wrap items-center gap-3 px-5 py-3.5">
              <div className="min-w-0 flex-1">
                <p className="font-medium">{u.nome} {u.id === eu.id && <span className="text-muted-foreground">(você)</span>}</p>
                <p className="truncate text-sm text-muted-foreground">{u.email}</p>
              </div>
              {u.banned ? <Badge variant="destructive">Desativado</Badge> : <Badge variant={u.papel === "pendente" ? "outline" : "secondary"}>{PAPEL[u.papel]}</Badge>}
              {u.papel === "pendente" ? <AprovarConta userId={u.id} nome={u.nome} email={u.email} /> : u.id !== eu.id && (
                <div className="flex flex-wrap items-center justify-end gap-2">
                  <RedefinirSenha userId={u.id} nome={u.nome} />
                  <BloqueioConta userId={u.id} bloqueado={u.banned} />
                </div>
              )}
            </li>
          ))}
        </ul>
      </Card>
    </div>
  );
}
