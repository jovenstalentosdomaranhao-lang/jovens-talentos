import { Logo } from "@/components/marca";

// Layout das telas públicas: painel escuro à esquerda, formulário à direita.
export default function AuthLayout({ children }: LayoutProps<"/">) {
  return (
    <div className="grid min-h-svh flex-1 lg:grid-cols-2">
      <aside className="hidden flex-col justify-between bg-neutral-950 p-12 text-white lg:flex">
        <Logo clara className="h-36 self-start" />
        <div className="max-w-md space-y-4">
          <h1 className="text-4xl font-semibold leading-tight">Frequência e simulados em um só lugar.</h1>
          <p className="text-neutral-300">Chamada por aula, pontos de cada questão e relatórios em PDF para os 3 níveis do treinamento olímpico.</p>
        </div>
        <p className="text-sm text-neutral-400">Programa Jovens Talentos do Maranhão</p>
      </aside>
      <main className="flex flex-col items-center justify-center gap-8 px-5 py-12">
        <Logo className="lg:hidden" />
        <div className="w-full max-w-sm">{children}</div>
      </main>
    </div>
  );
}
