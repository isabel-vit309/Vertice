// Página Configurações dos dois portais: tema, mensagens de quem não é conexão e a busca por distância
// (localização atual pelo GPS, passaporte para outra cidade e raio de 10 a 200 km).
import { useEffect, useRef, useState } from "react";
import type { ReactNode } from "react";
import { FiGlobe, FiMapPin, FiMessageSquare, FiMoon, FiNavigation, FiSun } from "react-icons/fi";
import { useNavigate } from "react-router-dom";

import ISidebar from "./ISidebar";
import SSidebar from "./SSidebar";
import PassportDialog from "./passport/PassportDialog";
import type { PassportChoice } from "./passport/PassportDialog";
import { PageShell, StatusMessage, cardClass, outlineButton, primaryButton } from "./ProfileUI";
import { ApiError, RADIUS_MAX_KM, RADIUS_MIN_KM, api } from "../services/api";
import type { AppSettings, AppSettingsUpdate } from "../services/api";
import { aplicarTema } from "../services/theme";

type Viewer = "investor" | "startup";

function Section({ icon, title, description, children }: { icon: ReactNode; title: string; description: string; children: ReactNode }) {
  return (
    <section className={`${cardClass} p-5 sm:p-6`}>
      <div className="flex items-start gap-3">
        <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-[#FFF1EE] text-[#EF5948]">{icon}</span>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#252525]">{title}</h2>
          <p className="mt-0.5 text-[11px] leading-relaxed text-[#777777]">{description}</p>
        </div>
      </div>
      <div className="mt-5">{children}</div>
    </section>
  );
}

function Switch({ checked, onChange, label, description }: { checked: boolean; onChange: (v: boolean) => void; label: string; description?: string }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <span className="min-w-0">
        <span className="block text-xs font-medium text-[#333333]">{label}</span>
        {description && <span className="mt-0.5 block text-[11px] leading-relaxed text-[#777777]">{description}</span>}
      </span>
      <button
        type="button"
        role="switch"
        aria-checked={checked}
        aria-label={label}
        onClick={() => onChange(!checked)}
        className={`relative mt-0.5 inline-flex h-6 w-11 shrink-0 items-center rounded-full transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#EF5948] ${
          checked ? "bg-[#EF5948]" : "bg-[#C9CED3]"
        }`}
      >
        <span className={`inline-block h-5 w-5 rounded-full bg-white shadow transition ${checked ? "translate-x-[22px]" : "translate-x-0.5"}`} />
      </button>
    </div>
  );
}

function Choice({ name, checked, onChange, title, hint, icon }: { name: string; checked: boolean; onChange: () => void; title: string; hint?: string; icon?: ReactNode }) {
  return (
    <label
      className={`flex cursor-pointer items-start gap-3 rounded-lg border p-3.5 transition has-[:focus-visible]:outline has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-[#EF5948] ${
        checked ? "border-[#EF5948] bg-[#FFF7F5]" : "border-[#E0E3E6] hover:border-[#EF5948]"
      }`}
    >
      <input type="radio" name={name} checked={checked} onChange={onChange} className="mt-0.5 accent-[#EF5948]" />
      {icon && <span className="mt-0.5 text-[#EF5948]">{icon}</span>}
      <span>
        <span className="block text-xs font-medium text-[#252525]">{title}</span>
        {hint && <span className="mt-0.5 block text-[10px] leading-relaxed text-[#777777]">{hint}</span>}
      </span>
    </label>
  );
}

/** Pede a localização ao navegador (ele mostra o pedido de permissão na primeira vez). */
export function lerGps(): Promise<{ latitude: number; longitude: number }> {
  return new Promise((resolve, reject) => {
    if (!("geolocation" in navigator)) {
      reject(new Error("Este navegador não informa a localização."));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (posicao) => resolve({ latitude: posicao.coords.latitude, longitude: posicao.coords.longitude }),
      (erro) =>
        reject(
          new Error(
            erro.code === erro.PERMISSION_DENIED
              ? "Você não permitiu o acesso à localização. Libere a permissão nas configurações do navegador para usar o GPS."
              : "Não foi possível obter sua localização agora. Tente de novo em instantes.",
          ),
        ),
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 5 * 60 * 1000 },
    );
  });
}

function dataCurta(iso: string | null) {
  return iso ? new Date(iso).toLocaleDateString("pt-BR", { day: "2-digit", month: "2-digit", year: "numeric" }) : "";
}

export default function SettingsPage({ viewer }: { viewer: Viewer }) {
  const navigate = useNavigate();
  const loginPath = viewer === "investor" ? "/investors/login" : "/startups/login";
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [error, setError] = useState("");
  const [saved, setSaved] = useState("");
  const [mapOpen, setMapOpen] = useState(false);
  const [busy, setBusy] = useState<"gps" | "passport" | null>(null);
  const [radius, setRadius] = useState(RADIUS_MAX_KM);
  const savedRadius = useRef(RADIUS_MAX_KM);

  useEffect(() => {
    api.configuracoes
      .ler()
      .then((data) => {
        setSettings(data);
        setRadius(data.radiusKm);
        savedRadius.current = data.radiusKm;
      })
      .catch((e: unknown) => {
        if (e instanceof ApiError && (e.status === 401 || e.status === 403)) {
          navigate(loginPath, { replace: true });
          return;
        }
        setError(e instanceof Error ? e.message : "Não foi possível carregar as configurações.");
      });
  }, [navigate, loginPath]);

  async function save(update: AppSettingsUpdate, message: string) {
    setError("");
    setSaved("");
    try {
      const next = await api.configuracoes.salvar(update);
      setSettings(next);
      setSaved(message);
      return next;
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível salvar.");
      return null;
    }
  }

  // Raio: salva meio segundo depois de a pessoa parar de arrastar.
  useEffect(() => {
    if (!settings || radius === savedRadius.current) return;
    const timer = window.setTimeout(() => {
      savedRadius.current = radius;
      void save({ radiusKm: radius }, `Distância máxima: ${radius} km.`);
    }, 500);
    return () => window.clearTimeout(timer);
  }, [radius]); // eslint-disable-line react-hooks/exhaustive-deps

  async function changeTheme(theme: AppSettings["theme"]) {
    aplicarTema(theme);
    setSettings((current) => (current ? { ...current, theme } : current));
    await save({ theme }, theme === "ESCURO" ? "Modo escuro ativado." : "Modo claro ativado.");
  }

  async function useGps() {
    setBusy("gps");
    setError("");
    setSaved("");
    try {
      const posicao = await lerGps();
      await save({ gps: posicao }, "Localização atual salva. A distância passa a ser contada a partir dela.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "Não foi possível obter sua localização.");
    } finally {
      setBusy(null);
    }
  }

  async function confirmPassport(choice: PassportChoice) {
    setError("");
    setSaved("");
    // Erros sobem para a janela do mapa, que os mostra sem fechar.
    const next = await api.configuracoes.salvar({
      passport: { active: true, latitude: choice.latitude, longitude: choice.longitude, label: choice.label, city: choice.city, state: choice.state },
      radiusKm: choice.radiusKm,
    });
    setSettings(next);
    setRadius(next.radiusKm);
    savedRadius.current = next.radiusKm;
    setMapOpen(false);
    setSaved(`Passaporte ativo: a busca agora parte de ${choice.label}, até ${choice.radiusKm} km.`);
  }

  async function turnOffPassport() {
    setBusy("passport");
    await save({ passport: { active: false } }, "Passaporte desligado: a busca volta a partir da sua localização atual.");
    setBusy(null);
  }

  const investor = viewer === "investor";
  const alvo = investor ? "as startups" : "os pedidos de investidores";

  return (
    <PageShell sidebar={investor ? <ISidebar /> : <SSidebar />}>
      <header className="mb-6">
        <h1 className="text-xl font-semibold tracking-tight sm:text-2xl">Configurações</h1>
        <p className="mt-2 text-xs text-[#666666] sm:text-sm">Aparência, mensagens, passaporte e distância</p>
      </header>

      <div className="mb-4" aria-live="polite">
        <StatusMessage error={error} success={saved} />
      </div>
      {!settings && !error && <p role="status" className="text-sm text-[#777777]">Carregando...</p>}

      {settings && (
        <div className="grid max-w-3xl gap-5">
          <Section icon={settings.theme === "ESCURO" ? <FiMoon /> : <FiSun />} title="Aparência" description="Escolha como a Vértice aparece para você. Vale para todas as telas e fica salvo na sua conta.">
            <div className="grid gap-2 sm:grid-cols-2" role="radiogroup" aria-label="Tema">
              <Choice name="tema" checked={settings.theme === "CLARO"} onChange={() => void changeTheme("CLARO")} title="Modo claro" hint="Fundo claro, ideal para ambientes iluminados" icon={<FiSun />} />
              <Choice name="tema" checked={settings.theme === "ESCURO"} onChange={() => void changeTheme("ESCURO")} title="Modo escuro" hint="Fundo escuro, mais confortável à noite" icon={<FiMoon />} />
            </div>
          </Section>

          <Section icon={<FiMessageSquare />} title="Mensagens" description="Por padrão, só suas conexões do matching podem te enviar mensagens.">
            <Switch
              checked={settings.acceptMessagesFromNonConnections}
              onChange={(value) =>
                void save(
                  { acceptMessagesFromNonConnections: value },
                  value ? "Agora perfis sem conexão podem te enviar solicitações de mensagem." : "Só suas conexões podem te enviar mensagens.",
                )
              }
              label="Receber mensagens de perfis sem conexão"
              description="Ligado, startups e investidores sem matching com você podem enviar uma mensagem. Ela chega em Mensagens > Solicitações, onde você aceita ou recusa."
            />
          </Section>

          <Section
            icon={<FiGlobe />}
            title="Passaporte e distância"
            description={`Escolha até que distância ${alvo} aparecem no seu Matching, a partir da sua localização atual ou de outra cidade (passaporte).`}
          >
            <p className="mb-5 flex items-start gap-2 rounded-lg bg-[#F7F9FA] px-3 py-2.5 text-[11px] leading-relaxed text-[#555555]" role="status">
              <FiMapPin className="mt-0.5 shrink-0 text-[#EF5948]" aria-hidden="true" />
              {settings.searchOrigin.source === "NENHUMA" ? (
                <span>Ative sua localização atual ou um passaporte para filtrar por distância. Enquanto isso, nada é filtrado.</span>
              ) : (
                <span>
                  A busca parte de <strong className="font-medium text-[#EF5948]">{settings.searchOrigin.label}</strong>
                  {settings.searchOrigin.source === "PASSAPORTE" ? " (passaporte)" : ""} e vai até <strong className="font-medium">{settings.radiusKm} km</strong>.
                </span>
              )}
            </p>

            <h3 className="text-xs font-medium text-[#252525]">Localização atual (GPS)</h3>
            <p className="mt-0.5 text-[10px] leading-relaxed text-[#777777]">
              O navegador vai pedir sua permissão. Guardamos a posição aproximada (cerca de 1 km), só para calcular distâncias; ela nunca aparece para outras pessoas.
            </p>
            <div className="mt-2.5 flex flex-wrap items-center gap-2">
              <button type="button" onClick={() => void useGps()} disabled={busy === "gps"} className={settings.gps.active ? outlineButton() : primaryButton()}>
                <FiNavigation aria-hidden="true" />
                {busy === "gps" ? "Obtendo localização..." : settings.gps.active ? "Atualizar localização" : "Usar minha localização atual"}
              </button>
              {settings.gps.active && (
                <>
                  <span className="text-[10px] text-[#777777]">Compartilhada em {dataCurta(settings.gps.updatedAt)}</span>
                  <button type="button" onClick={() => void save({ clearGps: true }, "Localização atual removida.")} className="text-[11px] font-medium text-[#EF5948] hover:underline">
                    Remover
                  </button>
                </>
              )}
            </div>

            <h3 className="mt-6 text-xs font-medium text-[#252525]">Passaporte</h3>
            <p className="mt-0.5 text-[10px] leading-relaxed text-[#777777]">
              Busque como se estivesse em outro lugar: escolha uma cidade ou estado e ajuste o ponto exato no mapa. Enquanto o passaporte estiver ativo, a distância conta a partir dele. Seu perfil não muda.
            </p>
            {settings.passport.active && settings.passport.label && (
              <p className="mt-2.5 flex items-center gap-2 rounded-lg border border-[#F3C9BF] bg-[#FFF7F5] px-3 py-2 text-[11px] text-[#AF5039]">
                <FiMapPin aria-hidden="true" /> Passaporte ativo em <strong className="font-medium">{settings.passport.label}</strong>
              </p>
            )}
            <div className="mt-3 flex flex-wrap gap-2">
              <button type="button" onClick={() => setMapOpen(true)} className={primaryButton()}>
                <FiMapPin aria-hidden="true" /> {settings.passport.active ? "Alterar no mapa" : "Ativar passaporte"}
              </button>
              {settings.passport.active && (
                <button type="button" disabled={busy === "passport"} onClick={() => void turnOffPassport()} className={outlineButton()}>
                  Desligar passaporte
                </button>
              )}
            </div>

            <div className="mt-6">
              <div className="flex items-baseline justify-between gap-3">
                <label htmlFor="raio" className="text-xs font-medium text-[#252525]">Distância máxima</label>
                <span className="text-sm font-semibold tabular-nums text-[#EF5948]" aria-hidden="true">{radius} km</span>
              </div>
              <input
                id="raio"
                type="range"
                min={RADIUS_MIN_KM}
                max={RADIUS_MAX_KM}
                step={10}
                value={radius}
                onChange={(e) => setRadius(Number(e.currentTarget.value))}
                aria-valuetext={`${radius} quilômetros`}
                className="mt-2 w-full accent-[#EF5948]"
              />
              <div className="mt-1 flex justify-between text-[10px] text-[#999999]">
                <span>{RADIUS_MIN_KM} km</span>
                <span>{RADIUS_MAX_KM} km</span>
              </div>
              <p className="mt-1.5 text-[10px] text-[#777777]">
                {investor ? "Startups" : "Pedidos de investidores"} a até {radius} km do ponto de partida aparecem no seu Matching. Perfis sem cidade informada continuam aparecendo.
              </p>
            </div>
          </Section>
        </div>
      )}

      {mapOpen && settings && (
        <PassportDialog
          inicial={
            settings.passport.latitude != null && settings.passport.longitude != null
              ? { latitude: settings.passport.latitude, longitude: settings.passport.longitude, label: settings.passport.label, city: settings.passport.city, state: settings.passport.state }
              : null
          }
          raioInicial={radius}
          confirmLabel={settings.passport.active ? "Atualizar passaporte" : "Ativar passaporte"}
          onClose={() => setMapOpen(false)}
          onConfirm={confirmPassport}
        />
      )}
    </PageShell>
  );
}
