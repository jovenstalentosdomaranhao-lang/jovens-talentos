"use client";

import { useRouter } from "next/navigation";
import { useForm, useWatch } from "react-hook-form";
import type { z } from "zod";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Checkbox } from "@/components/ui/checkbox";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Campo, classeSelect } from "@/components/campo";
import { useAcao } from "@/hooks/use-acao";
import { criarAluno, editarAluno } from "@/server/actions/escola";
import { ANOS, alunoSchema, type AlunoDados } from "@/lib/validations/escola";

type Existente = { id: number; nome: string; anoEscolar: AlunoDados["anoEscolar"] | null; nivel: number; bolsista: boolean; fundacao: string | null };

// Cadastro (sem `aluno`) e edição (com `aluno`). O nível muda pela ficha, para guardar o período.
export function AlunoForm({ aluno }: { aluno?: Existente }) {
  const router = useRouter();
  const { register, handleSubmit, control, setValue, formState: { errors } } = useForm<z.input<typeof alunoSchema>, unknown, AlunoDados>({
    resolver: zodResolver(alunoSchema), defaultValues: aluno
      ? { nome: aluno.nome, anoEscolar: aluno.anoEscolar ?? undefined, nivelId: aluno.nivel, bolsista: aluno.bolsista, fundacao: aluno.fundacao ?? "" }
      : { bolsista: false },
  });
  const { pendente, executar } = useAcao();
  const bolsista = useWatch({ control, name: "bolsista" });

  return (
    <form noValidate className="grid gap-5 sm:grid-cols-2"
      onSubmit={handleSubmit((d) => executar(() => (aluno ? editarAluno(aluno.id, d) : criarAluno(d)), (r) => router.push(`/alunos?id=${r.id}`)))}>
      <div className="sm:col-span-2">
        <Campo id="nome" rotulo="Nome completo" erro={errors.nome?.message}>
          <Input id="nome" className="h-10" aria-invalid={!!errors.nome} {...register("nome")} />
        </Campo>
      </div>
      <Campo id="anoEscolar" rotulo="Ano escolar" erro={errors.anoEscolar?.message}>
        <select id="anoEscolar" className={classeSelect + " h-10"} aria-invalid={!!errors.anoEscolar} {...register("anoEscolar")}>
          <option value="">Escolha</option>{ANOS.map(([v, r]) => <option key={v} value={v}>{r}</option>)}
        </select>
      </Campo>
      {aluno ? (
        <div className="grid content-start gap-1.5"><span className="text-sm font-medium">Nível atual</span><span className="flex h-10 items-center text-sm">Nível {aluno.nivel} <span className="ml-1 text-muted-foreground">· muda pela ficha</span></span></div>
      ) : <Campo id="nivelId" rotulo="Nível" erro={errors.nivelId?.message} dica="Nível 1: 6º e 7º · Nível 2: 8º e 9º · Nível 3: Ensino Médio">
        <select id="nivelId" className={classeSelect + " h-10"} aria-invalid={!!errors.nivelId} {...register("nivelId")}>
          <option value="">Escolha</option>{[1, 2, 3].map((n) => <option key={n} value={n}>Nível {n}</option>)}
        </select>
      </Campo>}
      <div className="flex items-center gap-2.5 sm:col-span-2">
        <Checkbox id="bolsista" checked={!!bolsista} onCheckedChange={(v) => setValue("bolsista", v === true)} />
        <Label htmlFor="bolsista">Recebe bolsa (exige 75% de frequência)</Label>
      </div>
      {bolsista && (
        <Campo id="fundacao" rotulo="Fundação que paga a bolsa" erro={errors.fundacao?.message}>
          <Input id="fundacao" placeholder="FAPEMA" className="h-10" {...register("fundacao")} />
        </Campo>
      )}
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="lg" disabled={pendente}>{pendente ? "Salvando…" : aluno ? "Salvar alterações" : "Cadastrar aluno"}</Button>
        <Button type="button" size="lg" variant="outline" onClick={() => router.back()}>Cancelar</Button>
      </div>
    </form>
  );
}
