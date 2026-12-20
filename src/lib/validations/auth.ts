import { z } from "zod";

// O mesmo esquema valida o formulário no navegador e a Server Action (RNF02).
export const entrarSchema = z.object({
  email: z.email("Informe um e-mail válido."),
  senha: z.string().min(1, "Informe a senha."),
});

export const cadastroSchema = z.object({
  nome: z.string().trim().min(3, "Informe o nome completo."),
  email: z.email("Informe um e-mail válido."),
  senha: z.string().min(8, "A senha precisa de pelo menos 8 caracteres."),
});

// O administrador define uma senha nova para quem esqueceu a sua.
export const redefinirSenhaSchema = z.object({
  senha: z.string().min(8, "A senha precisa de pelo menos 8 caracteres."),
});

export type EntrarDados = z.infer<typeof entrarSchema>;
export type CadastroDados = z.infer<typeof cadastroSchema>;
export type RedefinirSenhaDados = z.infer<typeof redefinirSenhaSchema>;
