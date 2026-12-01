// Termos de Uso e Política de Privacidade (Contrato de Adesão v2.0): página dos termos, links no
// cadastro e aviso de atualização para quem aceitou a versão anterior.
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { afterEach, describe, expect, it, vi } from "vitest";

import IStep3 from "../Investors/Pages/RegisterComplet/Step3";
import Step4 from "../Startups/Pages/RegisterComplet/Step4";
import TermsContent, { lerMarkdown } from "../components/terms/TermsContent";
import TermsPage from "../components/terms/TermsPage";
import TermsUpdateGate, { navegacao } from "../components/terms/TermsUpdateGate";
import { api } from "../services/api";
import type { StatusTermos } from "../services/api";
import { getSession, saveSession } from "../services/session";

const pendente: StatusTermos = {
  versaoAtual: "2.0",
  dataVersao: "2026-11-30",
  versaoAceita: "1.0",
  aceitoEm: "2026-09-01T10:00:00",
  precisaAceitar: true,
};
const emDia: StatusTermos = { ...pendente, versaoAceita: "2.0", precisaAceitar: false };

const TEXTO = `# VÉRTICE — CONTRATO

Versão 2.0, de 30 de novembro de 2026

## CLÁUSULA 4ª. DOS DADOS PESSOAIS TRATADOS

4.1. Para a execução deste contrato:

| Categoria | Dados | Origem |
|---|---|---|
| Conta e acesso | E-mail e senha | Usuário |
| Passaporte | Cidade e UF | Usuário |

- I) com outros usuários:
  - a) o perfil é visto por compatíveis;
  - b) a faixa de distância;
- II) com a equipe.

14.1. **TERMO A (OBRIGATÓRIO).** Texto comum.

> Li e aceito o Contrato.
>
> - a localização só é lida com a Vértice aberta;`;

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

function portal(rota = "/investors/perfil") {
  return render(
    <MemoryRouter initialEntries={[rota]}>
      <TermsUpdateGate />
      <Routes>
        <Route path="*" element={<p>conteúdo da página</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("texto dos termos", () => {
  it("interpreta títulos, tabelas, listas com subitens, citações e negrito", () => {
    const blocos = lerMarkdown(TEXTO);
    expect(blocos.map((b) => b.tipo)).toEqual(["titulo", "paragrafo", "titulo", "paragrafo", "tabela", "lista", "paragrafo", "citacao"]);
    const tabela = blocos[4];
    expect(tabela).toEqual({
      tipo: "tabela",
      cabecalho: ["Categoria", "Dados", "Origem"],
      linhas: [["Conta e acesso", "E-mail e senha", "Usuário"], ["Passaporte", "Cidade e UF", "Usuário"]],
    });
    const lista = blocos[5];
    expect(lista.tipo === "lista" && lista.itens.map((i) => i.subitens.length)).toEqual([2, 0]);

    render(<TermsContent conteudo={TEXTO} />);
    expect(screen.getByRole("heading", { level: 2, name: /CLÁUSULA 4ª/ })).toHaveAttribute("id", "clausula-4-dos-dados-pessoais-tratados");
    expect(screen.getByRole("columnheader", { name: "Categoria" })).toBeInTheDocument();
    expect(screen.getByRole("cell", { name: "Passaporte" })).toBeInTheDocument();
    expect(screen.getByText("TERMO A (OBRIGATÓRIO).").tagName).toBe("STRONG");
    expect(screen.getByText("a localização só é lida com a Vértice aberta;").closest("blockquote")).not.toBeNull();
  });

  it("a página /termos mostra o texto vindo do backend", async () => {
    vi.spyOn(api.termos, "texto").mockResolvedValue({
      versao: "2.0", dataVersao: "2026-11-30", titulo: "Contrato", formato: "markdown", conteudo: TEXTO, aceiteObrigatorio: true,
    });
    render(<MemoryRouter><TermsPage /></MemoryRouter>);
    expect(await screen.findByRole("heading", { level: 1, name: /VÉRTICE — CONTRATO/ })).toBeInTheDocument();
    expect(screen.getByText("Versão 2.0, de 30 de novembro de 2026")).toBeInTheDocument();
  });

  it("mostra o erro quando o backend não responde", async () => {
    vi.spyOn(api.termos, "texto").mockRejectedValue(new Error("Não foi possível conectar ao servidor."));
    render(<MemoryRouter><TermsPage /></MemoryRouter>);
    expect(await screen.findByRole("alert")).toHaveTextContent("Não foi possível conectar ao servidor.");
  });
});

describe("cadastro", () => {
  it.each([
    ["investidor", () => <IStep3 />],
    ["startup", () => <Step4 />],
  ])("o passo de consentimento do %s tem links para os termos e nada pré-marcado", (_, passo) => {
    render(<MemoryRouter>{passo()}</MemoryRouter>);
    for (const nome of [/Termos de Uso/, /Política de Privacidade/]) {
      const link = screen.getByRole("link", { name: nome });
      expect(link).toHaveAttribute("href", "/termos");
      expect(link).toHaveAttribute("target", "_blank");
      expect(link).toHaveAttribute("rel", "noopener noreferrer");
    }
    const finalizar = screen.getByRole("button", { name: "Finalizar cadastro" });
    const caixas = screen.getAllByRole("checkbox");
    expect(caixas).toHaveLength(3);
    caixas.forEach((caixa) => expect(caixa).not.toBeChecked());
    expect(finalizar).toBeDisabled();

    // clicar no link não marca a caixa
    fireEvent.click(screen.getByRole("link", { name: /Termos de Uso/ }));
    expect(caixas[0]).not.toBeChecked();

    caixas.forEach((caixa) => fireEvent.click(caixa));
    expect(finalizar).toBeEnabled();
  });
});

describe("aviso de termos atualizados", () => {
  it("quem aceitou a versão anterior precisa aceitar a nova para continuar", async () => {
    saveSession({ token: "t", email: "antigo@x.com", papel: "INVESTIDOR" });
    vi.spyOn(api.termos, "status").mockResolvedValue(pendente);
    const aceitar = vi.spyOn(api.termos, "aceitar").mockResolvedValue(emDia);
    const recarregar = vi.spyOn(navegacao, "recarregar").mockImplementation(() => undefined);
    portal();

    const aviso = await screen.findByRole("alertdialog", { name: "Nossos Termos de Uso mudaram" });
    expect(aviso).toHaveTextContent("versão 2.0, de 30 de novembro de 2026");
    const link = within(aviso).getByRole("link", { name: /Ler os termos completos \(versão 2.0\)/ });
    expect(link).toHaveAttribute("href", "/termos");
    expect(link).toHaveAttribute("target", "_blank");
    expect(within(aviso).queryByRole("button", { name: /fechar/i })).toBeNull();

    const botao = within(aviso).getByRole("button", { name: "Aceitar e continuar" });
    expect(botao).toBeDisabled();
    fireEvent.keyDown(aviso, { key: "Escape" });
    expect(screen.getByRole("alertdialog")).toBeInTheDocument();

    fireEvent.click(within(aviso).getByRole("checkbox", { name: /Li e aceito o Contrato de Adesão da Vértice \(versão 2.0\)/ }));
    fireEvent.click(botao);
    await waitFor(() => expect(aceitar).toHaveBeenCalledWith("2.0"));
    expect(recarregar).toHaveBeenCalled();
  });

  it("mostra o erro e deixa tentar de novo se o aceite falhar", async () => {
    saveSession({ token: "t", email: "antigo@x.com", papel: "STARTUP" });
    vi.spyOn(api.termos, "status").mockResolvedValue(pendente);
    vi.spyOn(api.termos, "aceitar").mockRejectedValue(new Error("Os termos foram atualizados para a versão 2.1."));
    portal("/startups/perfil");

    const aviso = await screen.findByRole("alertdialog");
    fireEvent.click(within(aviso).getByRole("checkbox"));
    fireEvent.click(within(aviso).getByRole("button", { name: "Aceitar e continuar" }));
    expect(await within(aviso).findByRole("alert")).toHaveTextContent("versão 2.1");
    expect(within(aviso).getByRole("button", { name: "Aceitar e continuar" })).toBeEnabled();
  });

  it("quem não quer aceitar pode sair da conta", async () => {
    saveSession({ token: "t", email: "antigo@x.com", papel: "STARTUP" });
    vi.spyOn(api.termos, "status").mockResolvedValue(pendente);
    const irPara = vi.spyOn(navegacao, "irPara").mockImplementation(() => undefined);
    portal("/startups/perfil");

    fireEvent.click(await screen.findByRole("button", { name: "Sair da conta" }));
    expect(getSession()).toBeNull();
    expect(irPara).toHaveBeenCalledWith("/startups/login");
  });

  it("não aparece para quem já aceitou a versão vigente", async () => {
    saveSession({ token: "t", email: "novo@x.com", papel: "INVESTIDOR" });
    const status = vi.spyOn(api.termos, "status").mockResolvedValue(emDia);
    portal();
    await waitFor(() => expect(status).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("não consulta nem aparece no login, no cadastro, na página dos termos ou para o administrador", async () => {
    const status = vi.spyOn(api.termos, "status").mockResolvedValue(pendente);
    saveSession({ token: "t", email: "antigo@x.com", papel: "INVESTIDOR" });
    for (const rota of ["/investors/login", "/investors/register-complet/step3", "/termos", "/home"]) {
      const { unmount } = portal(rota);
      unmount();
    }
    saveSession({ token: "a", email: "admin@x.com", papel: "ADMIN" });
    portal("/adm");
    portal("/investors/perfil");
    await new Promise((r) => setTimeout(r, 0));
    expect(status).not.toHaveBeenCalled();
    expect(screen.queryByRole("alertdialog")).toBeNull();
  });

  it("abre quando o backend responde 428 a qualquer requisição", async () => {
    saveSession({ token: "t", email: "antigo@x.com", papel: "INVESTIDOR" });
    // na entrada a consulta ainda dizia que estava em dia; depois o backend passou a exigir a 2.0
    vi.spyOn(api.termos, "status").mockResolvedValueOnce(emDia).mockResolvedValue(pendente);
    portal();
    await waitFor(() => expect(api.termos.status).toHaveBeenCalledTimes(1));
    expect(screen.queryByRole("alertdialog")).toBeNull();

    vi.stubGlobal("fetch", vi.fn().mockResolvedValue(new Response(JSON.stringify({
      status: 428, message: "Nossos Termos de Uso e Política de Privacidade mudaram.",
    }), { status: 428 })));
    await expect(api.perfil.proprio()).rejects.toMatchObject({ status: 428 });

    const aviso = await screen.findByRole("alertdialog", { name: "Nossos Termos de Uso mudaram" });
    expect(getSession()).not.toBeNull(); // 428 não desloga
    await waitFor(() => expect(within(aviso).getByRole("checkbox", { name: /versão 2.0/ })).toBeInTheDocument());
  });
});
