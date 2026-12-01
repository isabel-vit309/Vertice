// Aviso de termos atualizados. Quem aceitou uma versão anterior do Contrato de Adesão só volta a usar
// a plataforma depois de aceitar a vigente: a janela não fecha sem o aceite (o backend também
// responde 428 enquanto isso). Abre ao entrar no portal e sempre que alguma requisição receber 428.
import { useEffect, useRef, useState } from "react";
import { useLocation } from "react-router-dom";

import { TERMOS_PATH, api, onTermosPendentes } from "../../services/api";
import type { StatusTermos } from "../../services/api";
import { clearSession, getSession } from "../../services/session";

/** Telas fora do portal: landing, termos, login, cadastro e administração. */
const ROTAS_LIVRES = [/^\/$/, /^\/home/, /^\/termos/, /^\/termos-de-uso/, /^\/politica-de-privacidade/, /\/login$/, /\/register/, /^\/adm/];

/** Navegação da página (separada para os testes poderem observar sem recarregar o jsdom). */
export const navegacao = {
  recarregar: () => window.location.reload(),
  irPara: (url: string) => window.location.assign(url),
};

function dataPorExtenso(iso: string | undefined): string {
  if (!iso) return "";
  const [ano, mes, dia] = iso.split("-").map(Number);
  if (!ano || !mes || !dia) return "";
  return new Date(ano, mes - 1, dia).toLocaleDateString("pt-BR", { day: "numeric", month: "long", year: "numeric" });
}

export default function TermsUpdateGate() {
  const { pathname } = useLocation();
  const livre = ROTAS_LIVRES.some((rota) => rota.test(pathname));
  const [aberto, setAberto] = useState(false);
  const [status, setStatus] = useState<StatusTermos | null>(null);
  const verificado = useRef<string | null>(null);

  useEffect(() => onTermosPendentes(() => setAberto(true)), []);

  useEffect(() => {
    const sessao = getSession();
    if (livre || !sessao || sessao.papel === "ADMIN" || verificado.current === sessao.token) return;
    verificado.current = sessao.token;
    api.termos
      .status()
      .then((s) => {
        setStatus(s);
        if (s.precisaAceitar) setAberto(true);
      })
      .catch(() => {
        verificado.current = null;
      });
  }, [pathname, livre]);

  if (!aberto || livre || !getSession()) return null;
  return <TermsUpdateDialog status={status} />;
}

function TermsUpdateDialog({ status: inicial }: { status: StatusTermos | null }) {
  const [status, setStatus] = useState(inicial);
  const [aceito, setAceito] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [erro, setErro] = useState("");
  const versao = status?.versaoAtual ?? "";

  useEffect(() => {
    if (inicial) return;
    api.termos.status().then(setStatus).catch((e: Error) => setErro(e.message));
  }, [inicial]);

  // Sem rolagem da página por trás enquanto o aviso estiver aberto.
  useEffect(() => {
    const anterior = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = anterior;
    };
  }, []);

  async function aceitar() {
    if (!aceito || !versao || enviando) return;
    setEnviando(true);
    setErro("");
    try {
      await api.termos.aceitar(versao);
      // Recarrega para que as telas busquem de novo o que foi recusado enquanto os termos estavam pendentes.
      navegacao.recarregar();
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível registrar o aceite.");
      setEnviando(false);
    }
  }

  function sair() {
    const papel = getSession()?.papel;
    clearSession();
    navegacao.irPara(papel === "STARTUP" ? "/startups/login" : "/investors/login");
  }

  return (
    <div className="fixed inset-0 z-[310] flex items-center justify-center bg-black/50 p-4" style={{ fontFamily: "'Poppins', sans-serif" }}>
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="termos-atualizados-titulo"
        aria-describedby="termos-atualizados-texto"
        className="flex max-h-[calc(100vh-2rem)] w-full max-w-lg flex-col overflow-y-auto rounded-xl bg-white p-6 shadow-xl"
      >
        <h2 id="termos-atualizados-titulo" className="text-lg font-semibold text-[#252525]">
          Nossos Termos de Uso mudaram
        </h2>
        <p id="termos-atualizados-texto" className="mt-2 text-sm leading-relaxed text-[#666666]">
          Atualizamos o Contrato de Adesão da Vértice (Termos de Uso, Política de Privacidade e Consentimento LGPD)
          {versao && <> para a versão {versao}</>}
          {status?.dataVersao && <>, de {dataPorExtenso(status.dataVersao)}</>}. Para voltar a usar a plataforma, leia
          e aceite os novos termos.
        </p>

        <p className="mt-4 text-sm font-medium text-[#252525]">Principais mudanças</p>
        <ul className="mt-2 list-disc space-y-1.5 pl-5 text-sm leading-relaxed text-[#666666]">
          <li>Proximidade por GPS, opcional e com autorização própria (Termo B), e o Passaporte (cláusulas 6ª e 7ª).</li>
          <li>Timeline, comunidades e painel de crescimento, e quem vê cada um (cláusulas 3ª e 8ª).</li>
          <li>Apoio de inteligência artificial nas recomendações, só com dados de negócio sem identificação (cláusula 5.4).</li>
          <li>Prazos de guarda dos novos dados (cláusula 12ª).</li>
        </ul>

        <a
          href={TERMOS_PATH}
          target="_blank"
          rel="noopener noreferrer"
          autoFocus
          className="mt-4 inline-flex w-fit items-center gap-1 text-sm font-medium text-[#EF5948] underline underline-offset-2 hover:text-[#dc4b3b]"
        >
          Ler os termos completos{versao && ` (versão ${versao})`}
          <span className="sr-only"> (abre em nova aba)</span>
        </a>

        <label className="mt-5 flex cursor-pointer items-start gap-3 rounded-lg border border-[#E5E5E5] p-3 text-sm leading-relaxed text-[#444444]">
          <input
            type="checkbox"
            checked={aceito}
            onChange={(e) => setAceito(e.currentTarget.checked)}
            className="mt-1 h-4 w-4 shrink-0 accent-[#EF5948]"
          />
          <span>
            Li e aceito o Contrato de Adesão da Vértice{versao && ` (versão ${versao})`} e autorizo a exibição do meu perfil,
            incluindo foto, pitch, Canvas, pitch deck e vídeo, a usuários aprovados do perfil oposto com quem eu tenha
            compatibilidade.
          </span>
        </label>

        {erro && (
          <p role="alert" className="mt-3 rounded-lg bg-red-50 px-3 py-2 text-sm text-red-700">
            {erro}
          </p>
        )}

        <div className="mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <button
            type="button"
            onClick={sair}
            className="rounded-md border border-[#E5E5E5] px-4 py-2.5 text-sm font-medium text-[#666666] transition hover:bg-[#F5F5F5]"
          >
            Sair da conta
          </button>
          <button
            type="button"
            onClick={() => void aceitar()}
            disabled={!aceito || !versao || enviando}
            className="rounded-md bg-[#EF5948] px-4 py-2.5 text-sm font-medium text-white transition hover:bg-[#dc4b3b] disabled:cursor-not-allowed disabled:opacity-50"
          >
            {enviando ? "Registrando..." : "Aceitar e continuar"}
          </button>
        </div>
      </div>
    </div>
  );
}
