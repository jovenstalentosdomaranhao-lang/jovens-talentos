import Image from "next/image";
import logo from "@/assets/logo.png";
import logoClara from "@/assets/logo-clara.png";
import { cn } from "@/lib/utils";

// Logo e nome, para o menu.
export function Marca({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-heading text-[15px] font-semibold", className)}>
      <Image src={logo} alt="" loading="eager" className="-my-1 h-14 w-auto" />
      Jovens Talentos
    </span>
  );
}

// Logo completa, para as telas de entrada. `clara` é a versão para fundo escuro.
export function Logo({ className, clara }: { className?: string; clara?: boolean }) {
  return <Image src={clara ? logoClara : logo} alt="Jovens Talentos do Maranhão" className={cn("h-28 w-auto", className)} loading="eager" />;
}
