// Passaporte na página de Matching: botão que abre o mapa e animação de procura antes do resultado.
import { act, fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import IMatching from "../Investors/Pages/IMatching";
import SMatching from "../Startups/Pages/SMatching";
import { PROCURA_MS, RESULTADO_MS } from "../components/passport/MatchingPassport";
import { api } from "../services/api";
import type { AppSettings, MatchCard, MatchQueue, RequestCard } from "../services/api";
import { saveSession } from "../services/session";

// O Leaflet não desenha no jsdom: o mapa vira um botão que escolhe um ponto.
vi.mock("../components/passport/PassportMap", () => ({
  default: ({ onPick }: { onPick: (c: { latitude: number; longitude: number }) => void }) => (
    <button type="button" onClick={() => onPick({ latitude: -5.79, longitude: -35.21 })}>Clicar no mapa</button>
  ),
}));

const semPassaporte: AppSettings = {
  theme: "CLARO",
  acceptMessagesFromNonConnections: false,
  passport: { active: false, city: null, state: null, label: null, latitude: null, longitude: null },
  gps: { active: false, updatedAt: null },
  radiusKm: 200,
  searchOrigin: { source: "NENHUMA", label: null },
  profileLocation: { city: "Recife", state: "PE" },
};
const emNatal: AppSettings = {
  ...semPassaporte,
  passport: { active: true, city: "Natal", state: "RN", label: "Natal - RN", latitude: -5.79, longitude: -35.21 },
  radiusKm: 120,
  searchOrigin: { source: "PASSAPORTE", label: "Natal - RN" },
};

const card = (id: string, name: string): MatchCard => ({
  id, userId: Number(id), name, role: "Startup", tags: [], description: "", location: "Natal/RN", ticketMin: null, ticketMax: null,
  affinity: 80, source: "LOCAL", pending: false, summary: "", strengths: [], concerns: [], questions: [], factors: [],
  breakdown: { ai: null, local: 80, learning: 0, reputation: 0 }, hasPhoto: false, hasPitchDeck: false, hasCanvas: false,
  presentationVideo: "",
}) as MatchCard;
const fila = (items: MatchCard[]): MatchQueue => ({
  items, ai: { enabled: false, pending: 0, model: null }, criteria: { segments: ["Fintech"], stages: [], ticketMin: null, ticketMax: null }, approvedStartups: 5,
});

beforeEach(() => {
  vi.spyOn(api.conexoes, "listar").mockResolvedValue([]);
  vi.spyOn(api.localidades, "municipio").mockResolvedValue({ city: "Natal", state: "RN" });
});
afterEach(() => vi.restoreAllMocks());

async function ativarPeloMapa() {
  fireEvent.click(await screen.findByRole("button", { name: "Ativar passaporte" }));
  const janela = screen.getByRole("dialog", { name: "Passaporte" });
  fireEvent.click(within(janela).getByRole("button", { name: "Clicar no mapa" }));
  expect(await within(janela).findByText("Natal - RN", { selector: "strong" })).toBeInTheDocument();
  fireEvent.change(within(janela).getByRole("slider", { name: "Distância máxima" }), { target: { value: "120" } });
  fireEvent.click(within(janela).getByRole("button", { name: "Ativar passaporte" }));
}

describe("passaporte no Matching do investidor", () => {
  it("ativa pelo mapa, mostra a procura e só depois as startups do raio", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveSession({ token: "t", email: "inv@x.com", papel: "INVESTIDOR" });
    vi.spyOn(api.configuracoes, "ler").mockResolvedValue(semPassaporte);
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue(emNatal);
    vi.spyOn(api.matching, "fila")
      .mockResolvedValueOnce(fila([card("1", "Recife Pay"), card("2", "Natal Pay")]))
      .mockResolvedValue(fila([card("2", "Natal Pay")]));
    render(<MemoryRouter><IMatching /></MemoryRouter>);
    expect(await screen.findByRole("heading", { name: "Recife Pay" })).toBeInTheDocument();

    await ativarPeloMapa();
    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith({
        passport: { active: true, latitude: -5.79, longitude: -35.21, label: "Natal - RN", city: "Natal", state: "RN" },
        radiusKm: 120,
      }),
    );
    // durante a procura: radar, sem cartões
    const radar = await screen.findByRole("status", { name: "Procurando perfis no raio escolhido" });
    expect(radar).toHaveTextContent("Procurando startups...");
    expect(radar).toHaveTextContent("120 km");
    expect(screen.queryByRole("heading", { name: "Natal Pay" })).not.toBeInTheDocument();

    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROCURA_MS);
    });
    expect(screen.getByRole("status", { name: "Procurando perfis no raio escolhido" })).toHaveTextContent("1 resultado encontrado");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(RESULTADO_MS);
    });
    expect(screen.queryByRole("status", { name: "Procurando perfis no raio escolhido" })).not.toBeInTheDocument();
    expect(screen.getByRole("heading", { name: "Natal Pay" })).toBeInTheDocument();
    expect(screen.queryByRole("heading", { name: "Recife Pay" })).not.toBeInTheDocument();
    // o botão passa a mostrar o destino
    expect(screen.getByRole("button", { name: /Passaporte: Natal - RN · 120 km/ })).toBeInTheDocument();
  });

  it("desligar o passaporte também procura de novo", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveSession({ token: "t", email: "inv@x.com", papel: "INVESTIDOR" });
    vi.spyOn(api.configuracoes, "ler").mockResolvedValue(emNatal);
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue(semPassaporte);
    const buscarFila = vi.spyOn(api.matching, "fila").mockResolvedValue(fila([]));
    render(<MemoryRouter><IMatching /></MemoryRouter>);
    fireEvent.click(await screen.findByRole("button", { name: "Desligar passaporte" }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ passport: { active: false } }));
    expect(await screen.findByRole("status", { name: "Procurando perfis no raio escolhido" })).toBeInTheDocument();
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROCURA_MS);
    });
    expect(screen.getByText(/Nenhum resultado no raio de 200 km/)).toBeInTheDocument();
    expect(buscarFila).toHaveBeenCalledTimes(2);
  });
});

describe("passaporte no Matching da startup", () => {
  it("o botão existe e a procura fala de investidores", async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    saveSession({ token: "t", email: "st@x.com", papel: "STARTUP" });
    vi.spyOn(api.configuracoes, "ler").mockResolvedValue(semPassaporte);
    vi.spyOn(api.configuracoes, "salvar").mockResolvedValue(emNatal);
    const pedido = { id: "9", userId: 9, name: "Bia", role: "Investidor(a) anjo", tags: [], description: "", location: "", ticketMin: null, ticketMax: null, affinity: 70, summary: "", requestedAt: "2026-11-30T10:00:00", hasPhoto: false } as RequestCard;
    vi.spyOn(api.matching, "pedidos").mockResolvedValueOnce([]).mockResolvedValue([pedido]);
    render(<MemoryRouter><SMatching /></MemoryRouter>);
    await ativarPeloMapa();
    expect(await screen.findByRole("status", { name: "Procurando perfis no raio escolhido" })).toHaveTextContent("Procurando investidores...");
    await act(async () => {
      await vi.advanceTimersByTimeAsync(PROCURA_MS + RESULTADO_MS);
    });
    expect(await screen.findByRole("heading", { name: "Bia" })).toBeInTheDocument();
  });
});
