// Janela do passaporte: busca de cidade/estado (a partir de 3 letras), mapa para escolher o ponto
// exato (clique ou arraste o marcador) e o raio. Estado leva à capital; cidade, ao centro dela.
import { useEffect, useId, useRef, useState } from "react";
import type { KeyboardEvent } from "react";
import { FiMapPin, FiSearch } from "react-icons/fi";

import { Dialog, outlineButton, primaryButton } from "../ProfileUI";
import PassportMap from "./PassportMap";
import type { Coordenada } from "./PassportMap";
import { MIN_LETRAS, buscarLugares, cidadeDoCentro } from "./places";
import type { Place } from "./places";
import { RADIUS_MAX_KM, RADIUS_MIN_KM, api } from "../../services/api";

/** Município do ponto atual (o pin): {@code para} diz a qual ponto o nome se refere. */
type Municipio = { city: string; state: string; para: Coordenada };
const mesmoPonto = (a: Coordenada, b: Coordenada) => a.latitude === b.latitude && a.longitude === b.longitude;

export type PassportChoice = {
  latitude: number;
  longitude: number;
  label: string;
  city: string | null;
  state: string | null;
  radiusKm: number;
};

export default function PassportDialog({
  inicial,
  raioInicial,
  confirmLabel = "Ativar passaporte",
  onClose,
  onConfirm,
}: {
  inicial: { latitude: number; longitude: number; label: string | null; city: string | null; state: string | null } | null;
  raioInicial: number;
  /** Texto do botão final ("Ativar passaporte" ou "Atualizar passaporte"). */
  confirmLabel?: string;
  onClose: () => void;
  onConfirm: (escolha: PassportChoice) => Promise<void>;
}) {
  const [texto, setTexto] = useState("");
  const [resultados, setResultados] = useState<Place[]>([]);
  const [aberta, setAberta] = useState(false);
  const [ativo, setAtivo] = useState(0);
  const [buscando, setBuscando] = useState(false);
  const [ponto, setPonto] = useState<Coordenada | null>(inicial ? { latitude: inicial.latitude, longitude: inicial.longitude } : null);
  const [municipio, setMunicipio] = useState<Municipio | null>(
    inicial?.city && inicial.state ? { city: inicial.city, state: inicial.state, para: { latitude: inicial.latitude, longitude: inicial.longitude } } : null,
  );
  const [identificando, setIdentificando] = useState(false);
  const consulta = useRef(0);
  const [voarPara, setVoarPara] = useState<Coordenada | null>(null);
  const [raio, setRaio] = useState(raioInicial);
  const [erro, setErro] = useState("");
  const [salvando, setSalvando] = useState(false);
  const listaId = useId();
  const pedido = useRef(0);
  const escolhido = useRef<string | null>(null);

  // Busca enquanto digita (a partir de 3 letras). O nome do lugar escolhido não dispara outra busca.
  useEffect(() => {
    const atual = ++pedido.current;
    if (texto === escolhido.current) {
      setResultados([]);
      setAberta(false);
      return;
    }
    if (texto.trim().length < MIN_LETRAS) {
      setResultados([]);
      return;
    }
    void buscarLugares(texto).then((achados) => {
      if (atual !== pedido.current) return;
      setResultados(achados);
      setAtivo(0);
      setAberta(true);
    });
  }, [texto]);

  async function escolher(place: Place) {
    setAberta(false);
    escolhido.current = place.label;
    setTexto(place.label);
    setErro("");
    setBuscando(true);
    try {
      const centro = await api.localidades.centro(cidadeDoCentro(place), place.uf);
      consulta.current++; // descarta uma identificação de pin que ainda estivesse em andamento
      setIdentificando(false);
      setMunicipio({ city: cidadeDoCentro(place), state: place.uf, para: centro });
      setPonto(centro);
      setVoarPara(centro);
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível localizar esse lugar.");
    } finally {
      setBuscando(false);
    }
  }

  function teclas(evento: KeyboardEvent<HTMLInputElement>) {
    if (!aberta || resultados.length === 0) return;
    if (evento.key === "ArrowDown") {
      evento.preventDefault();
      setAtivo((i) => (i + 1) % resultados.length);
    } else if (evento.key === "ArrowUp") {
      evento.preventDefault();
      setAtivo((i) => (i - 1 + resultados.length) % resultados.length);
    } else if (evento.key === "Enter") {
      evento.preventDefault();
      void escolher(resultados[ativo]);
    } else if (evento.key === "Escape") {
      evento.preventDefault();
      setAberta(false);
    }
  }

  /** Pin fixado no mapa (clique ou marcador arrastado): descobre o município daquele ponto. */
  async function fixar(p: Coordenada) {
    setPonto(p);
    setMunicipio(null);
    setIdentificando(true);
    const atual = ++consulta.current;
    try {
      const achado = await api.localidades.municipio(p.latitude, p.longitude);
      if (atual === consulta.current) setMunicipio({ city: achado.city, state: achado.state, para: p });
    } catch {
      // no mar ou fora do Brasil não há município: fica "Ponto escolhido no mapa"
    } finally {
      if (atual === consulta.current) setIdentificando(false);
    }
  }

  /** Nome do ponto: o município do pin ("Caruaru - PE") ou, sem município, "Ponto escolhido no mapa". */
  function descrever(p: Coordenada): Pick<PassportChoice, "label" | "city" | "state"> {
    if (municipio && mesmoPonto(municipio.para, p)) {
      return { label: `${municipio.city} - ${municipio.state}`, city: municipio.city, state: municipio.state };
    }
    if (inicial && !municipio && mesmoPonto(inicial, p) && inicial.label) {
      return { label: inicial.label, city: inicial.city, state: inicial.state };
    }
    return { label: "Ponto escolhido no mapa", city: null, state: null };
  }

  async function confirmar() {
    if (!ponto) {
      setErro("Busque uma cidade ou estado, ou clique no mapa para escolher o ponto.");
      return;
    }
    setSalvando(true);
    setErro("");
    try {
      await onConfirm({ ...ponto, ...descrever(ponto), radiusKm: raio });
    } catch (e) {
      setErro(e instanceof Error ? e.message : "Não foi possível ativar o passaporte.");
      setSalvando(false);
    }
  }

  const descricao = ponto ? (identificando ? "Identificando o município..." : descrever(ponto).label) : null;

  return (
    <Dialog title="Passaporte" onClose={onClose} wide>
      <div className="grid gap-4">
        <p className="text-[11px] leading-relaxed text-[#666666]">
          Busque uma cidade ou um estado e ajuste o ponto no mapa (clique ou arraste o marcador). A distância conta a partir dele.
        </p>

        <div className="relative z-10">
          <label htmlFor={`${listaId}-busca`} className="sr-only">Buscar cidade ou estado</label>
          <FiSearch className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-[#999999]" aria-hidden="true" />
          <input
            data-autofocus
            id={`${listaId}-busca`}
            role="combobox"
            aria-expanded={aberta && resultados.length > 0}
            aria-controls={listaId}
            aria-autocomplete="list"
            aria-activedescendant={aberta && resultados[ativo] ? `${listaId}-${ativo}` : undefined}
            autoComplete="off"
            value={texto}
            onChange={(e) => setTexto(e.currentTarget.value)}
            onKeyDown={teclas}
            onFocus={() => resultados.length && setAberta(true)}
            placeholder="Digite pelo menos 3 letras: cidade ou estado"
            className="w-full rounded-md border border-[#D6DADC] bg-white py-2 pl-9 pr-3 text-xs outline-none focus:border-[#EF5948] focus:ring-2 focus:ring-[#EF5948]/10"
          />
          {aberta && texto.trim().length >= MIN_LETRAS && (
            <ul id={listaId} role="listbox" aria-label="Cidades e estados encontrados" className="absolute z-[1000] mt-1 max-h-64 w-full overflow-y-auto rounded-md border border-[#E5E7EB] bg-white py-1 shadow-lg">
              {resultados.length === 0 && <li className="px-3 py-2 text-xs text-[#999999]">Nenhuma cidade ou estado encontrado.</li>}
              {resultados.map((place, i) => (
                <li
                  key={`${place.type}-${place.uf}-${place.name}`}
                  id={`${listaId}-${i}`}
                  role="option"
                  aria-selected={i === ativo}
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={() => void escolher(place)}
                  onMouseEnter={() => setAtivo(i)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 text-xs ${i === ativo ? "bg-[#FFF7F5] text-[#EF5948]" : "text-[#333333]"}`}
                >
                  <span className="truncate">{place.label}</span>
                  <span className="shrink-0 text-[10px] text-[#999999]">{place.type === "ESTADO" ? `Estado · vai para ${cidadeDoCentro(place)}` : "Cidade"}</span>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* "isolate": as camadas do Leaflet (z-index até 1000) ficam abaixo da lista da busca. */}
        <div className="relative isolate overflow-hidden rounded-lg border border-[#E5E7EB]">
          <PassportMap ponto={ponto} voarPara={voarPara} raioKm={raio} onPick={(p) => void fixar(p)} />
          {buscando && (
            <p role="status" className="absolute left-1/2 top-3 z-[1000] -translate-x-1/2 rounded-full bg-white px-3 py-1 text-[10px] text-[#555555] shadow">
              Localizando...
            </p>
          )}
        </div>

        <p className="flex items-start gap-2 text-[11px] text-[#555555]" aria-live="polite">
          <FiMapPin className="mt-0.5 shrink-0 text-[#EF5948]" aria-hidden="true" />
          {descricao ? <span>Ponto do passaporte: <strong className="font-medium">{descricao}</strong></span> : <span>Nenhum ponto escolhido ainda.</span>}
        </p>

        <div>
          <div className="flex items-baseline justify-between gap-3">
            <label htmlFor={`${listaId}-raio`} className="text-xs font-medium text-[#252525]">Distância máxima</label>
            <span className="text-sm font-semibold tabular-nums text-[#EF5948]" aria-hidden="true">{raio} km</span>
          </div>
          <input
            id={`${listaId}-raio`}
            type="range"
            min={RADIUS_MIN_KM}
            max={RADIUS_MAX_KM}
            step={10}
            value={raio}
            onChange={(e) => setRaio(Number(e.currentTarget.value))}
            aria-valuetext={`${raio} quilômetros`}
            className="mt-2 w-full accent-[#EF5948]"
          />
        </div>

        {erro && <p role="alert" className="rounded-md bg-red-50 px-3 py-2 text-xs text-red-700">{erro}</p>}
        <div className="flex flex-wrap justify-end gap-2">
          <button type="button" onClick={onClose} className={outlineButton()}>Cancelar</button>
          <button type="button" onClick={() => void confirmar()} disabled={salvando || !ponto || identificando} className={primaryButton()}>
            {salvando ? "Salvando..." : confirmLabel}
          </button>
        </div>
      </div>
    </Dialog>
  );
}
