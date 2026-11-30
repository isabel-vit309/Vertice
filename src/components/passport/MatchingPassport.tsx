// Passaporte direto na página de Matching: botão que abre o mapa e, depois de ativar, uma animação de
// procura (radar) enquanto a fila é recarregada a partir do novo ponto.
import { useEffect, useState } from "react";
import { FiGlobe, FiX } from "react-icons/fi";

import PassportDialog from "./PassportDialog";
import type { PassportChoice } from "./PassportDialog";
import { prefersReducedMotion } from "../motion";
import { api } from "../../services/api";
import type { AppSettings } from "../../services/api";

/** Tempo mínimo da animação de procura e de exibição do resultado antes de mostrar os cartões. */
export const PROCURA_MS = 2400;
export const RESULTADO_MS = 1100;

export type Procura = { label: string | null; radiusKm: number; encontrados: number | null };

const esperar = (ms: number) => new Promise((resolve) => window.setTimeout(resolve, ms));

/**
 * Roda a procura: mostra o radar por pelo menos {@link PROCURA_MS}, recarrega a fila (que devolve
 * quantos perfis vieram), mostra "N encontrados" e some.
 */
export async function procurar(
  settings: AppSettings,
  recarregar: () => Promise<number>,
  setProcura: (p: Procura | null) => void,
) {
  const rapido = prefersReducedMotion();
  setProcura({ label: settings.searchOrigin.label, radiusKm: settings.radiusKm, encontrados: null });
  const [encontrados] = await Promise.all([recarregar(), esperar(rapido ? 300 : PROCURA_MS)]);
  setProcura({ label: settings.searchOrigin.label, radiusKm: settings.radiusKm, encontrados });
  await esperar(rapido ? 400 : RESULTADO_MS);
  setProcura(null);
}

/** Radar de procura: ondas saindo do ponto do passaporte e um feixe girando. */
export function SearchingRadar({ procura, alvo }: { procura: Procura; alvo: string }) {
  const onde = procura.label ? `de ${procura.label}` : "de você";
  return (
    <section
      role="status"
      aria-live="polite"
      aria-label="Procurando perfis no raio escolhido"
      className="mx-auto mt-10 flex max-w-md flex-col items-center text-center"
    >
      <div className="radar relative flex h-56 w-56 items-center justify-center" aria-hidden="true">
        <span className="radar-anel absolute inset-0 rounded-full border-2 border-[#EF5948]" />
        <span className="radar-anel radar-anel-2 absolute inset-0 rounded-full border-2 border-[#EF5948]" />
        <span className="radar-anel radar-anel-3 absolute inset-0 rounded-full border-2 border-[#EF5948]" />
        <span className="absolute inset-6 rounded-full border border-dashed border-[#F3C9BF]" />
        <span className="absolute inset-16 rounded-full border border-dashed border-[#F3C9BF]" />
        {procura.encontrados === null && <span className="radar-feixe absolute inset-0 rounded-full" />}
        <span className="relative flex h-12 w-12 items-center justify-center rounded-full bg-[#EF5948] text-white shadow-[0_0_0_6px_rgba(239,89,72,0.2)]">
          <FiGlobe size={22} />
        </span>
      </div>
      {procura.encontrados === null ? (
        <>
          <p className="mt-6 text-sm font-semibold text-[#252525]">Procurando {alvo}...</p>
          <p className="mt-1 text-xs text-[#777777]">
            A até <strong className="font-medium text-[#EF5948]">{procura.radiusKm} km</strong> {onde}
          </p>
        </>
      ) : (
        <>
          <p className="mt-6 text-sm font-semibold text-[#252525]">
            {procura.encontrados === 0
              ? `Nenhum resultado no raio de ${procura.radiusKm} km`
              : `${procura.encontrados} ${procura.encontrados === 1 ? "resultado encontrado" : "resultados encontrados"}`}
          </p>
          <p className="mt-1 text-xs text-[#777777]">A até {procura.radiusKm} km {onde}</p>
        </>
      )}
    </section>
  );
}

/** Botão do passaporte no cabeçalho do Matching (mostra o destino atual e abre o mapa). */
export function PassportButton({ onChange }: { onChange: (settings: AppSettings) => void }) {
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [aberto, setAberto] = useState(false);

  useEffect(() => {
    api.configuracoes.ler().then(setSettings).catch(() => setSettings(null));
  }, []);

  if (!settings) return null;
  const ativo = settings.passport.active && settings.passport.latitude != null;

  async function confirmar(escolha: PassportChoice) {
    const next = await api.configuracoes.salvar({
      passport: { active: true, latitude: escolha.latitude, longitude: escolha.longitude, label: escolha.label, city: escolha.city, state: escolha.state },
      radiusKm: escolha.radiusKm,
    });
    setSettings(next);
    setAberto(false);
    onChange(next);
  }

  async function desligar() {
    const next = await api.configuracoes.salvar({ passport: { active: false } });
    setSettings(next);
    onChange(next);
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      <button
        type="button"
        onClick={() => setAberto(true)}
        className={`inline-flex max-w-full items-center gap-2 rounded-full border px-4 py-2 text-xs font-medium transition ${
          ativo ? "border-[#EF5948] bg-[#FFF1EE] text-[#C2432F] hover:bg-[#FFE7E1]" : "border-[#EF5948] text-[#EF5948] hover:bg-[#FFF4F1]"
        }`}
      >
        <FiGlobe aria-hidden="true" />
        {ativo ? (
          <span className="truncate">
            Passaporte: {settings.passport.label} · {settings.radiusKm} km
          </span>
        ) : (
          "Ativar passaporte"
        )}
      </button>
      {ativo && (
        <button
          type="button"
          onClick={() => void desligar()}
          aria-label="Desligar passaporte"
          title="Desligar passaporte"
          className="flex h-8 w-8 items-center justify-center rounded-full border border-[#D6DADC] text-[#777777] transition hover:border-[#EF5948] hover:text-[#EF5948]"
        >
          <FiX aria-hidden="true" />
        </button>
      )}
      {aberto && (
        <PassportDialog
          inicial={
            settings.passport.latitude != null && settings.passport.longitude != null
              ? { latitude: settings.passport.latitude, longitude: settings.passport.longitude, label: settings.passport.label, city: settings.passport.city, state: settings.passport.state }
              : null
          }
          raioInicial={settings.radiusKm}
          confirmLabel={ativo ? "Atualizar passaporte" : "Ativar passaporte"}
          onClose={() => setAberto(false)}
          onConfirm={confirmar}
        />
      )}
    </div>
  );
}
