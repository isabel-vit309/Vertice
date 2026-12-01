// Página pública com o Contrato de Adesão vigente (Termos de Uso, Política de Privacidade e
// Consentimento LGPD). O texto vem do backend, então muda junto com a versão publicada lá.
import { useEffect, useState } from "react";

import logo from "../../assests/VerticeLogo.png";
import { api } from "../../services/api";
import type { Termos } from "../../services/api";
import TermsContent from "./TermsContent";

export default function TermsPage() {
  const [termos, setTermos] = useState<Termos | null>(null);
  const [erro, setErro] = useState("");

  useEffect(() => {
    document.title = "Termos de Uso e Política de Privacidade | Vértice";
    let ativo = true;
    api.termos
      .texto()
      .then((t) => ativo && setTermos(t))
      .catch((e: Error) => ativo && setErro(e.message || "Não foi possível carregar os termos."));
    return () => {
      ativo = false;
    };
  }, []);

  return (
    <main className="min-h-screen bg-[#F5F8FA] px-4 py-6 sm:py-10" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <article className="mx-auto w-full max-w-3xl rounded-xl bg-white px-5 py-7 shadow-sm sm:px-10 sm:py-10">
        <img src={logo} alt="Vértice" className="h-10 w-auto" />

        {!termos && !erro && <p className="mt-8 text-sm text-[#666666]">Carregando os termos...</p>}
        {erro && (
          <p role="alert" className="mt-8 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {erro}
          </p>
        )}
        {termos && (
          <div className="mt-6">
            <TermsContent conteudo={termos.conteudo} />
          </div>
        )}
      </article>
    </main>
  );
}
