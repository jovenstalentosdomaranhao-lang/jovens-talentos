import Image from "next/image";
import logo from "@/assets/logo.png";
import logoClara from "@/assets/logo-clara.png";
import marca from "@/assets/marca.png";
import { cn } from "@/lib/utils";

// Versão compacta, para o menu: sem "do Maranhão", que ficaria ilegível nessa altura.
export function Marca({ className }: { className?: string }) {
  return (
    <span className={cn("flex items-center gap-2.5 font-heading text-[15px] font-semibold", className)}>
      <Image src={marca} alt="" loading="eager" className="h-11 w-auto" />
      Jovens Talentos
    </span>
  );
}

// Logo completa, para as telas de entrada. `clara` é a versão para fundo escuro.
export function Logo({ className, clara }: { className?: string; clara?: boolean }) {
  return <Image src={clara ? logoClara : logo} alt="Jovens Talentos do Maranhão" className={cn("h-28 w-auto", className)} loading="eager" />;
}
