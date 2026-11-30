// Tema da interface (claro ou escuro). Fica no navegador para a página já abrir com o tema certo
// e na conta (Configurações) para valer em outros aparelhos; ao entrar, o da conta prevalece.
import { api } from "./api";
import { getSession } from "./session";

export type Tema = "CLARO" | "ESCURO";

const CHAVE = "vertice.tema";

export function temaSalvo(): Tema {
  try {
    return localStorage.getItem(CHAVE) === "ESCURO" ? "ESCURO" : "CLARO";
  } catch {
    return "CLARO";
  }
}

export function aplicarTema(tema: Tema) {
  document.documentElement.classList.toggle("dark", tema === "ESCURO");
  try {
    localStorage.setItem(CHAVE, tema);
  } catch {
    // navegação privada ou armazenamento bloqueado: vale só nesta página
  }
}

let sincronizadoPara: string | null = null;

/** Busca o tema salvo na conta uma vez por login (chamado pelo menu lateral dos portais). */
export function sincronizarTemaDaConta() {
  const token = getSession()?.token ?? null;
  if (!token || sincronizadoPara === token) return;
  sincronizadoPara = token;
  api.configuracoes
    .ler()
    .then((config) => aplicarTema(config.theme))
    .catch(() => {
      sincronizadoPara = null;
    });
}
