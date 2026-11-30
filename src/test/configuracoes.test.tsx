// Configurações: tema, mensagens de quem não é conexão, passaporte e alcance; solicitações em Mensagens
// e o botão "Enviar mensagem" nos perfis.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import ChatPage from "../components/ChatPage";
import ISidebar from "../components/ISidebar";
import MessageButton from "../components/MessageButton";
import SSidebar from "../components/SSidebar";
import SettingsPage from "../components/SettingsPage";
import { ApiError, api } from "../services/api";
import type { AppSettings, Conversation, MessageRequest } from "../services/api";
import { saveSession } from "../services/session";
import { buscarLugares } from "../components/passport/places";

// O Leaflet não desenha mapas no jsdom: o mapa vira um botão que "clica" num ponto (Olinda).
vi.mock("../components/passport/PassportMap", () => ({
  default: ({ ponto, onPick }: { ponto: { latitude: number; longitude: number } | null; onPick: (c: { latitude: number; longitude: number }) => void }) => (
    <div>
      <p data-testid="ponto">{ponto ? `${ponto.latitude},${ponto.longitude}` : "sem ponto"}</p>
      <button type="button" onClick={() => onPick({ latitude: -8.01, longitude: -34.86 })}>Clicar no mapa</button>
      <button type="button" onClick={() => onPick({ latitude: -3.1, longitude: -60.0 })}>Clicar longe</button>
    </div>
  ),
}));

const base: AppSettings = {
  theme: "CLARO",
  acceptMessagesFromNonConnections: false,
  passport: { active: false, city: null, state: null, label: null, latitude: null, longitude: null },
  gps: { active: false, updatedAt: null },
  radiusKm: 200,
  searchOrigin: { source: "NENHUMA", label: null },
  profileLocation: { city: "Recife", state: "PE" },
};

/** Simula a resposta do navegador ao pedido de localização. */
function mockGps(result: { latitude: number; longitude: number } | "negado") {
  const getCurrentPosition = vi.fn((ok: PositionCallback, falha?: PositionErrorCallback | null) => {
    if (result === "negado") {
      falha?.({ code: 1, PERMISSION_DENIED: 1, POSITION_UNAVAILABLE: 2, TIMEOUT: 3, message: "denied" } as GeolocationPositionError);
    } else {
      ok({ coords: { ...result, accuracy: 10 } } as GeolocationPosition);
    }
  });
  Object.defineProperty(navigator, "geolocation", { configurable: true, value: { getCurrentPosition } });
  return getCurrentPosition;
}

function renderSettings(viewer: "investor" | "startup", settings: AppSettings = base) {
  saveSession({ token: "t", email: "x@x.com", papel: viewer === "investor" ? "INVESTIDOR" : "STARTUP" });
  vi.spyOn(api.configuracoes, "ler").mockResolvedValue(settings);
  return render(
    <MemoryRouter initialEntries={["/c"]}>
      <Routes>
        <Route path="/c" element={<SettingsPage viewer={viewer} />} />
      </Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  vi.spyOn(api.conexoes, "listar").mockResolvedValue([]);
  document.documentElement.classList.remove("dark");
});
afterEach(() => vi.restoreAllMocks());

describe("menu", () => {
  it.each([
    ["investidor", <ISidebar />, "INVESTIDOR" as const, "/investors/configuracoes"],
    ["startup", <SSidebar />, "STARTUP" as const, "/startups/configuracoes"],
  ])("o %s tem o botão Configurações junto do Sair, e Comunidades continua por último no menu", (_, sidebar, papel, href) => {
    saveSession({ token: "t", email: "x@x.com", papel });
    vi.spyOn(api.configuracoes, "ler").mockResolvedValue(base);
    render(<MemoryRouter>{sidebar}</MemoryRouter>);
    expect(screen.getByRole("link", { name: "Configurações" })).toHaveAttribute("href", href);
    const nav = within(screen.getByRole("navigation", { name: "Menu principal" })).getAllByRole("link");
    expect(nav.at(-1)).toHaveTextContent("Comunidades");
  });
});

describe("página Configurações", () => {
  it("modo escuro muda a tela na hora e salva na conta", async () => {
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({ ...base, theme: "ESCURO" });
    renderSettings("startup");
    fireEvent.click(await screen.findByRole("radio", { name: /Modo escuro/ }));
    expect(document.documentElement).toHaveClass("dark");
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ theme: "ESCURO" }));
    expect(localStorage.getItem("vertice.tema")).toBe("ESCURO");
    fireEvent.click(screen.getByRole("radio", { name: /Modo claro/ }));
    expect(document.documentElement).not.toHaveClass("dark");
  });

  it("receber mensagens de quem não é conexão vem desligado e pode ser ligado", async () => {
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({ ...base, acceptMessagesFromNonConnections: true });
    renderSettings("startup");
    const chave = await screen.findByRole("switch", { name: "Receber mensagens de perfis sem conexão" });
    expect(chave).toHaveAttribute("aria-checked", "false");
    fireEvent.click(chave);
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ acceptMessagesFromNonConnections: true }));
    expect(await screen.findByRole("switch", { name: "Receber mensagens de perfis sem conexão" })).toHaveAttribute("aria-checked", "true");
  });

  it("a startup também tem passaporte e distância", async () => {
    renderSettings("startup");
    expect(await screen.findByText("Passaporte e distância")).toBeInTheDocument();
    expect(screen.getByText(/Pedidos de investidores a até 200 km/)).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("nada é filtrado");
  });

  it("usar a localização atual pede permissão ao navegador e salva a posição", async () => {
    const gps = mockGps({ latitude: -8.0631, longitude: -34.8711 });
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({
      ...base, gps: { active: true, updatedAt: "2026-11-27T10:00:00" }, searchOrigin: { source: "GPS", label: "Sua localização atual" },
    });
    renderSettings("investor");
    fireEvent.click(await screen.findByRole("button", { name: /Usar minha localização atual/ }));
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ gps: { latitude: -8.0631, longitude: -34.8711 } }));
    expect(gps).toHaveBeenCalledTimes(1);
    expect(await screen.findByText("Sua localização atual")).toBeInTheDocument();
    expect(screen.getByRole("button", { name: /Atualizar localização/ })).toBeInTheDocument();
  });

  it("permissão de localização negada mostra como liberar", async () => {
    mockGps("negado");
    const salvar = vi.spyOn(api.configuracoes, "salvar");
    renderSettings("investor");
    fireEvent.click(await screen.findByRole("button", { name: /Usar minha localização atual/ }));
    expect(await screen.findByText(/Você não permitiu o acesso à localização/)).toBeInTheDocument();
    expect(salvar).not.toHaveBeenCalled();
  });

  it("o raio vai de 10 a 200 km e é salvo ao soltar o controle", async () => {
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({ ...base, radiusKm: 80 });
    renderSettings("investor");
    const raio = await screen.findByRole("slider", { name: "Distância máxima" });
    expect(raio).toHaveAttribute("min", "10");
    expect(raio).toHaveAttribute("max", "200");
    fireEvent.change(raio, { target: { value: "80" } });
    expect(screen.getByText(/Startups a até 80 km/)).toBeInTheDocument();
    await waitFor(() => expect(salvar).toHaveBeenCalledWith({ radiusKm: 80 }), { timeout: 2000 });
  });

  it("ativar passaporte abre o mapa; buscar cidade leva ao centro dela e confirma o ponto", async () => {
    const centro = vi.spyOn(api.localidades, "centro").mockResolvedValue({ latitude: -5.79, longitude: -35.21 });
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({
      ...base,
      passport: { active: true, city: "Natal", state: "RN", label: "Natal - RN", latitude: -5.79, longitude: -35.21 },
      radiusKm: 100,
      searchOrigin: { source: "PASSAPORTE", label: "Natal - RN" },
    });
    renderSettings("investor");
    fireEvent.click(await screen.findByRole("button", { name: /Ativar passaporte/ }));
    const janela = screen.getByRole("dialog", { name: "Passaporte" });
    const busca = within(janela).getByRole("combobox", { name: "Buscar cidade ou estado" });
    fireEvent.change(busca, { target: { value: "Na" } });
    expect(within(janela).queryByRole("listbox")).not.toBeInTheDocument(); // menos de 3 letras
    fireEvent.change(busca, { target: { value: "Natal" } });
    const opcao = await within(janela).findByRole("option", { name: /Natal - RN/ }, { timeout: 4000 });
    fireEvent.click(opcao);
    await waitFor(() => expect(centro).toHaveBeenCalledWith("Natal", "RN"));
    expect(await within(janela).findByTestId("ponto")).toHaveTextContent("-5.79,-35.21");
    expect(within(janela).getByText("Natal - RN", { selector: "strong" })).toBeInTheDocument();
    fireEvent.change(within(janela).getByRole("slider", { name: "Distância máxima" }), { target: { value: "100" } });
    fireEvent.click(within(janela).getByRole("button", { name: "Ativar passaporte" }));
    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith({
        passport: { active: true, latitude: -5.79, longitude: -35.21, label: "Natal - RN", city: "Natal", state: "RN" },
        radiusKm: 100,
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog", { name: "Passaporte" })).not.toBeInTheDocument());
    expect(await screen.findByText(/Passaporte ativo em/)).toHaveTextContent("Natal - RN");
  });

  it("escolher um estado leva à capital", async () => {
    const centro = vi.spyOn(api.localidades, "centro").mockResolvedValue({ latitude: -8.05, longitude: -34.9 });
    renderSettings("startup");
    fireEvent.click(await screen.findByRole("button", { name: /Ativar passaporte/ }));
    const janela = screen.getByRole("dialog", { name: "Passaporte" });
    fireEvent.change(within(janela).getByRole("combobox", { name: "Buscar cidade ou estado" }), { target: { value: "Pernambuco" } });
    fireEvent.click(await within(janela).findByRole("option", { name: /Pernambuco.*Estado · vai para Recife/ }, { timeout: 4000 }));
    await waitFor(() => expect(centro).toHaveBeenCalledWith("Recife", "PE"));
    expect(await within(janela).findByText("Recife - PE", { selector: "strong" })).toBeInTheDocument();
  });

  it("dá para escolher o ponto clicando no mapa, sem buscar (no mar não há município)", async () => {
    vi.spyOn(api.localidades, "municipio").mockRejectedValue(new ApiError(404, "Recurso não encontrado"));
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue({
      ...base,
      passport: { active: true, city: null, state: null, label: "Ponto escolhido no mapa", latitude: -3.1, longitude: -60 },
      searchOrigin: { source: "PASSAPORTE", label: "Ponto escolhido no mapa" },
    });
    renderSettings("investor");
    fireEvent.click(await screen.findByRole("button", { name: /Ativar passaporte/ }));
    const janela = screen.getByRole("dialog", { name: "Passaporte" });
    expect(within(janela).getByRole("button", { name: "Ativar passaporte" })).toBeDisabled();
    fireEvent.click(within(janela).getByRole("button", { name: "Clicar longe" }));
    expect(await within(janela).findByText("Ponto escolhido no mapa", { selector: "strong" })).toBeInTheDocument();
    fireEvent.click(within(janela).getByRole("button", { name: "Ativar passaporte" }));
    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith({
        passport: { active: true, latitude: -3.1, longitude: -60, label: "Ponto escolhido no mapa", city: null, state: null },
        radiusKm: 200,
      }),
    );
  });

  it("fixar o pin no mapa mostra o município daquele ponto", async () => {
    vi.spyOn(api.localidades, "centro").mockResolvedValue({ latitude: -8.05, longitude: -34.9 });
    const municipio = vi.spyOn(api.localidades, "municipio").mockResolvedValue({ city: "Olinda", state: "PE" });
    const salvar = vi.spyOn(api.configuracoes, "salvar").mockResolvedValue(base);
    renderSettings("investor");
    fireEvent.click(await screen.findByRole("button", { name: /Ativar passaporte/ }));
    const janela = screen.getByRole("dialog", { name: "Passaporte" });
    fireEvent.change(within(janela).getByRole("combobox", { name: "Buscar cidade ou estado" }), { target: { value: "Recife" } });
    fireEvent.click(await within(janela).findByRole("option", { name: /^Recife - PE/ }, { timeout: 4000 }));
    expect(await within(janela).findByText("Recife - PE", { selector: "strong" })).toBeInTheDocument();
    fireEvent.click(within(janela).getByRole("button", { name: "Clicar no mapa" })); // pin em Olinda
    expect(within(janela).getByText("Identificando o município...", { selector: "strong" })).toBeInTheDocument();
    expect(within(janela).getByRole("button", { name: "Ativar passaporte" })).toBeDisabled();
    expect(await within(janela).findByText("Olinda - PE", { selector: "strong" })).toBeInTheDocument();
    expect(municipio).toHaveBeenCalledWith(-8.01, -34.86);
    fireEvent.click(within(janela).getByRole("button", { name: "Ativar passaporte" }));
    await waitFor(() =>
      expect(salvar).toHaveBeenCalledWith({
        passport: { active: true, latitude: -8.01, longitude: -34.86, label: "Olinda - PE", city: "Olinda", state: "PE" },
        radiusKm: 200,
      }),
    );
  });
});

describe("busca de lugares do passaporte", () => {
  it("só busca a partir de 3 letras, ignora acentos e traz estados e cidades", async () => {
    expect(await buscarLugares("sa")).toEqual([]);
    const sao = await buscarLugares("sao pau");
    expect(sao.map((p) => p.label)).toContain("São Paulo");
    expect(sao.map((p) => p.label)).toContain("São Paulo - SP");
    expect(sao[0].type).toBe("ESTADO");
    const natal = await buscarLugares("natal");
    expect(natal[0]).toMatchObject({ type: "CIDADE", name: "Natal", uf: "RN" });
    expect((await buscarLugares("rio")).length).toBeLessThanOrEqual(8);
  });
});

describe("solicitações de mensagem", () => {
  const pedido: MessageRequest = {
    id: "7", fromUserId: 9, fromName: "Paulista Pay", fromRole: "Startup", fromType: "STARTUP", fromProfileId: "3",
    fromHasPhoto: false, text: "Oi! Vamos trocar experiências?", sentAt: new Date().toISOString(),
  };
  const direta: Conversation = {
    id: "d7", contactUserId: 9, name: "Paulista Pay", role: "Startup cadastrada", lastMessage: null, unread: 0, hasPhoto: false, kind: "DIRETA",
  };

  it("ficam numa caixa à parte; aceitar abre a conversa (sem convite de reunião)", async () => {
    saveSession({ token: "t", email: "inv@x.com", papel: "INVESTIDOR" });
    const listar = vi.spyOn(api.conversas, "listar").mockResolvedValueOnce([]).mockResolvedValue([direta]);
    vi.spyOn(api.conversas, "mensagens").mockResolvedValue([]);
    vi.spyOn(api.mensagensDiretas, "solicitacoes").mockResolvedValue([pedido]);
    const aceitar = vi.spyOn(api.mensagensDiretas, "aceitar").mockResolvedValue({ id: "7", status: "ACEITA", mine: false, conversationId: "d7" });
    render(
      <MemoryRouter initialEntries={["/m"]}>
        <Routes>
          <Route path="/m" element={<ChatPage sidebar={null} viewer="investor" />} />
        </Routes>
      </MemoryRouter>,
    );
    const caixa = await screen.findByRole("button", { name: /Solicitações de mensagem/ });
    expect(await within(caixa).findByLabelText("1 solicitações")).toBeInTheDocument();
    fireEvent.click(caixa);
    const regiao = screen.getByRole("region", { name: "Solicitações de mensagem" });
    expect(within(regiao).getByText("Oi! Vamos trocar experiências?")).toBeInTheDocument();
    fireEvent.click(within(regiao).getByRole("button", { name: "Aceitar solicitação de Paulista Pay" }));
    await waitFor(() => expect(aceitar).toHaveBeenCalledWith("7"));
    await waitFor(() => expect(listar).toHaveBeenCalledTimes(2));
    expect(await screen.findByRole("region", { name: "Conversa com Paulista Pay" })).toBeInTheDocument();
    expect(screen.queryByRole("button", { name: /Convidar para reunião/ })).not.toBeInTheDocument();
  });

  it("recusar tira a solicitação da caixa", async () => {
    saveSession({ token: "t", email: "inv@x.com", papel: "INVESTIDOR" });
    vi.spyOn(api.conversas, "listar").mockResolvedValue([]);
    vi.spyOn(api.mensagensDiretas, "solicitacoes").mockResolvedValue([pedido]);
    const recusar = vi.spyOn(api.mensagensDiretas, "recusar").mockResolvedValue({ id: "7", status: "RECUSADA", mine: false, conversationId: null });
    render(
      <MemoryRouter initialEntries={["/m?aba=solicitacoes"]}>
        <Routes>
          <Route path="/m" element={<ChatPage sidebar={null} viewer="investor" />} />
        </Routes>
      </MemoryRouter>,
    );
    fireEvent.click(await screen.findByRole("button", { name: "Recusar solicitação de Paulista Pay" }));
    await waitFor(() => expect(recusar).toHaveBeenCalledWith("7"));
    expect(await screen.findByText("Nenhuma solicitação no momento.")).toBeInTheDocument();
  });
});

describe("botão Enviar mensagem no perfil", () => {
  function renderButton() {
    saveSession({ token: "t", email: "st@x.com", papel: "STARTUP" });
    return render(
      <MemoryRouter initialEntries={["/p"]}>
        <Routes>
          <Route path="/p" element={<MessageButton userId={9} name="Bia" viewer="startup" />} />
          <Route path="/startups/mensagens" element={<p>Tela de mensagens</p>} />
        </Routes>
      </MemoryRouter>,
    );
  }

  it("perfil que só aceita conexões mostra o aviso", async () => {
    vi.spyOn(api.mensagensDiretas, "situacao").mockResolvedValue({ connectionConversationId: null, acceptsRequests: false, request: null });
    renderButton();
    expect(await screen.findByText("Recebe mensagens só de conexões")).toBeInTheDocument();
  });

  it("perfil que aceita: envia a solicitação", async () => {
    vi.spyOn(api.mensagensDiretas, "situacao").mockResolvedValue({ connectionConversationId: null, acceptsRequests: true, request: null });
    const solicitar = vi.spyOn(api.mensagensDiretas, "solicitar").mockResolvedValue({ id: "1", status: "PENDENTE", mine: true, conversationId: null });
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Enviar mensagem/ }));
    const dialogo = screen.getByRole("dialog", { name: "Mensagem para Bia" });
    fireEvent.change(within(dialogo).getByLabelText("Sua mensagem"), { target: { value: "Olá, Bia!" } });
    fireEvent.click(within(dialogo).getByRole("button", { name: "Enviar solicitação" }));
    await waitFor(() => expect(solicitar).toHaveBeenCalledWith(9, "Olá, Bia!"));
    expect(await screen.findByText("Solicitação enviada")).toBeInTheDocument();
  });

  it("com conexão, abre a conversa em Mensagens", async () => {
    vi.spyOn(api.mensagensDiretas, "situacao").mockResolvedValue({ connectionConversationId: "15", acceptsRequests: false, request: null });
    renderButton();
    fireEvent.click(await screen.findByRole("button", { name: /Enviar mensagem/ }));
    expect(await screen.findByText("Tela de mensagens")).toBeInTheDocument();
  });
});
