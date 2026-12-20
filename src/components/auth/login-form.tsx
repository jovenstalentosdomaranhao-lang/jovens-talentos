"use client";

import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Campo } from "@/components/campo";
import { useAcao } from "@/hooks/use-acao";
import { entrar } from "@/server/actions/auth";
import { entrarSchema, type EntrarDados } from "@/lib/validations/auth";

export function LoginForm() {
  const { register, handleSubmit, formState: { errors } } = useForm<EntrarDados>({ resolver: zodResolver(entrarSchema) });
  const { pendente, executar } = useAcao();

  return (
    <form noValidate onSubmit={handleSubmit((d) => executar(() => entrar(d)))} className="grid gap-4">
      <Campo id="email" rotulo="E-mail" erro={errors.email?.message}>
        <Input id="email" type="email" autoComplete="email" placeholder="voce@exemplo.com" className="h-10"
          aria-invalid={!!errors.email} {...register("email")} />
      </Campo>
      <Campo id="senha" rotulo="Senha" erro={errors.senha?.message}>
        <Input id="senha" type="password" autoComplete="current-password" className="h-10"
          aria-invalid={!!errors.senha} {...register("senha")} />
      </Campo>
      <Button type="submit" size="lg" className="h-10" disabled={pendente}>{pendente ? "Entrando…" : "Entrar"}</Button>
      <div className="space-y-2 text-sm text-muted-foreground">
        <p>Ainda não tem conta? <Link href="/cadastro" className="text-foreground underline underline-offset-2">Criar conta</Link> · ela fica pendente até o administrador aprovar.</p>
        <p>Esqueceu a senha? Peça ao administrador para redefinir.</p>
      </div>
    </form>
  );
}
