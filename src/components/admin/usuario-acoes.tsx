"use client";

import { useState } from "react";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Campo, classeSelect } from "@/components/campo";
import { useAcao } from "@/hooks/use-acao";
import {
  AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { alternarBloqueio, definirPapel, recusarConta, redefinirSenha } from "@/server/actions/escola";
import { redefinirSenhaSchema, type RedefinirSenhaDados } from "@/lib/validations/auth";

export function AprovarConta({ userId, nome, email }: { userId: string; nome: string; email: string }) {
  const [papel, setPapel] = useState<"tutor" | "admin">("tutor");
  const { pendente, executar } = useAcao();
  return (
    <div className="flex flex-wrap items-center justify-end gap-2">
      <select aria-label="Papel" value={papel} onChange={(e) => setPapel(e.target.value as "tutor" | "admin")} className={classeSelect + " w-auto"}>
        <option value="tutor">Tutor</option><option value="admin">Administrador</option>
      </select>
      <Button size="sm" disabled={pendente} onClick={() => executar(() => definirPapel(userId, papel))}>Aprovar</Button>
      <RecusarConta userId={userId} nome={nome} email={email} />
    </div>
  );
}

export function BloqueioConta({ userId, bloqueado }: { userId: string; bloqueado: boolean }) {
  const { pendente, executar } = useAcao();
  return (
    <Button size="sm" variant={bloqueado ? "outline" : "destructive"} disabled={pendente}
      onClick={() => executar(() => alternarBloqueio(userId, !bloqueado))}>
      {bloqueado ? "Reativar" : "Desativar"}
    </Button>
  );
}

// Recusar pede confirmação, porque apaga a conta pendente.
function RecusarConta({ userId, nome, email }: { userId: string; nome: string; email: string }) {
  const [aberto, setAberto] = useState(false);
  const { pendente, executar } = useAcao();
  return (
    <AlertDialog open={aberto} onOpenChange={setAberto}>
      <AlertDialogTrigger render={<Button size="sm" variant="destructive" />}>Recusar</AlertDialogTrigger>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Recusar a conta de {nome}?</AlertDialogTitle>
          <AlertDialogDescription>
            A conta {email} será apagada e não terá acesso ao sistema. Se for um engano, a pessoa pode se cadastrar de novo.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancelar</AlertDialogCancel>
          <Button variant="destructive" disabled={pendente} onClick={() => executar(() => recusarConta(userId), () => setAberto(false))}>
            {pendente ? "Recusando…" : "Recusar conta"}
          </Button>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}

// Senha esquecida: o administrador digita uma senha nova e a passa para a pessoa.
export function RedefinirSenha({ userId, nome }: { userId: string; nome: string }) {
  const [aberto, setAberto] = useState(false);
  const { register, handleSubmit, reset, setError, formState: { errors } } = useForm<RedefinirSenhaDados>({
    resolver: zodResolver(redefinirSenhaSchema), defaultValues: { senha: "" },
  });
  const { pendente, executar } = useAcao();
  return (
    <Dialog open={aberto} onOpenChange={(a) => { setAberto(a); if (!a) reset(); }}>
      <DialogTrigger render={<Button size="sm" variant="outline" />}>Redefinir senha</DialogTrigger>
      <DialogContent>
        <form noValidate className="grid gap-4" onSubmit={handleSubmit((d) => executar(() => redefinirSenha(userId, d),
          () => { setAberto(false); reset(); },
          (r) => { if (r.campos?.senha) setError("senha", { message: r.campos.senha }); }))}>
          <DialogHeader>
            <DialogTitle>Redefinir a senha de {nome}</DialogTitle>
            <DialogDescription>
              Digite uma senha nova e passe para a pessoa pessoalmente ou por mensagem. As sessões abertas dela serão encerradas.
            </DialogDescription>
          </DialogHeader>
          <Campo id="nova-senha" rotulo="Senha nova" erro={errors.senha?.message} dica="Pelo menos 8 caracteres.">
            <Input id="nova-senha" type="text" autoComplete="off" spellCheck={false} aria-invalid={!!errors.senha} {...register("senha")} />
          </Campo>
          <DialogFooter><Button type="submit" disabled={pendente}>{pendente ? "Salvando…" : "Redefinir senha"}</Button></DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
