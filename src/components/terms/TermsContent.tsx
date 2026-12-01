// Mostra o texto dos termos que vem do backend em Markdown simples: títulos (#, ##, ###), parágrafos,
// listas (- e sublistas com dois espaços), tabelas (| a | b |), citações (>) e negrito (**texto**).
// Sem biblioteca de Markdown: o formato é só o que o arquivo dos termos usa.
import type { ReactNode } from "react";

export type Bloco =
  | { tipo: "titulo"; nivel: 1 | 2 | 3; texto: string }
  | { tipo: "paragrafo"; texto: string }
  | { tipo: "lista"; itens: { texto: string; subitens: string[] }[] }
  | { tipo: "tabela"; cabecalho: string[]; linhas: string[][] }
  | { tipo: "citacao"; blocos: Bloco[] };

function celulas(linha: string): string[] {
  return linha.trim().replace(/^\|/, "").replace(/\|$/, "").split("|").map((c) => c.trim());
}

export function lerMarkdown(texto: string): Bloco[] {
  const linhas = texto.replace(/\r\n?/g, "\n").split("\n");
  const blocos: Bloco[] = [];
  let paragrafo: string[] = [];

  const fecharParagrafo = () => {
    if (paragrafo.length) blocos.push({ tipo: "paragrafo", texto: paragrafo.join(" ") });
    paragrafo = [];
  };

  for (let i = 0; i < linhas.length; i++) {
    const linha = linhas[i];
    const limpa = linha.trim();

    if (!limpa) {
      fecharParagrafo();
      continue;
    }

    if (limpa.startsWith(">")) {
      fecharParagrafo();
      const citadas: string[] = [];
      while (i < linhas.length && linhas[i].trim().startsWith(">")) {
        citadas.push(linhas[i].trim().replace(/^>\s?/, ""));
        i++;
      }
      i--;
      blocos.push({ tipo: "citacao", blocos: lerMarkdown(citadas.join("\n")) });
      continue;
    }

    const titulo = /^(#{1,3})\s+(.*)$/.exec(limpa);
    if (titulo) {
      fecharParagrafo();
      blocos.push({ tipo: "titulo", nivel: titulo[1].length as 1 | 2 | 3, texto: titulo[2] });
      continue;
    }

    if (limpa.startsWith("|")) {
      fecharParagrafo();
      const tabela: string[][] = [];
      while (i < linhas.length && linhas[i].trim().startsWith("|")) {
        const atual = linhas[i].trim();
        if (!/^\|[\s|:-]+\|$/.test(atual)) tabela.push(celulas(atual));
        i++;
      }
      i--;
      blocos.push({ tipo: "tabela", cabecalho: tabela[0] ?? [], linhas: tabela.slice(1) });
      continue;
    }

    if (/^-\s/.test(limpa)) {
      fecharParagrafo();
      const itens: { texto: string; subitens: string[] }[] = [];
      while (i < linhas.length && /^\s*-\s/.test(linhas[i])) {
        const item = linhas[i];
        const texto = item.trim().replace(/^-\s+/, "");
        if (/^\s{2,}-\s/.test(item) && itens.length) itens[itens.length - 1].subitens.push(texto);
        else itens.push({ texto, subitens: [] });
        i++;
      }
      i--;
      blocos.push({ tipo: "lista", itens });
      continue;
    }

    paragrafo.push(limpa);
  }
  fecharParagrafo();
  return blocos;
}

/** **negrito** dentro de um trecho. */
function Texto({ children }: { children: string }) {
  const partes = children.split(/\*\*(.+?)\*\*/g);
  return (
    <>
      {partes.map((parte, i) => (i % 2 === 1 ? <strong key={i} className="font-semibold text-[#252525]">{parte}</strong> : parte))}
    </>
  );
}

/** id estável para links diretos (ex.: /termos#clausula-6-da-geolocalizacao-por-gps). */
export function ancora(texto: string): string {
  return texto
    .normalize("NFD")
    .replace(/[̀-ͯ]/g, "")
    .toLowerCase()
    .replace(/[ªº]/g, "")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-|-$/g, "");
}

function Blocos({ blocos }: { blocos: Bloco[] }): ReactNode {
  return blocos.map((bloco, i) => {
    switch (bloco.tipo) {
      case "titulo":
        if (bloco.nivel === 1)
          return <h1 key={i} className="text-xl font-bold leading-snug text-[#252525] sm:text-2xl"><Texto>{bloco.texto}</Texto></h1>;
        if (bloco.nivel === 2)
          return (
            <h2 key={i} id={ancora(bloco.texto)} className="scroll-mt-6 pt-4 text-base font-semibold text-[#252525]">
              <Texto>{bloco.texto}</Texto>
            </h2>
          );
        return <h3 key={i} className="pt-2 text-sm font-semibold text-[#252525]"><Texto>{bloco.texto}</Texto></h3>;
      case "paragrafo":
        return <p key={i}><Texto>{bloco.texto}</Texto></p>;
      case "lista":
        return (
          <ul key={i} className="space-y-1.5 pl-4">
            {bloco.itens.map((item, j) => (
              <li key={j}>
                <Texto>{item.texto}</Texto>
                {item.subitens.length > 0 && (
                  <ul className="mt-1.5 space-y-1.5 pl-4">
                    {item.subitens.map((sub, k) => <li key={k}><Texto>{sub}</Texto></li>)}
                  </ul>
                )}
              </li>
            ))}
          </ul>
        );
      case "tabela":
        return (
          <div key={i} className="overflow-x-auto rounded-lg border border-[#E5E5E5]">
            <table className="w-full min-w-[520px] border-collapse text-left text-[13px]">
              <thead className="bg-[#F5F5F5] text-[#252525]">
                <tr>
                  {bloco.cabecalho.map((c, j) => <th key={j} scope="col" className="px-3 py-2 font-semibold">{c}</th>)}
                </tr>
              </thead>
              <tbody>
                {bloco.linhas.map((linha, j) => (
                  <tr key={j} className="border-t border-[#E5E5E5] align-top">
                    {linha.map((c, k) => <td key={k} className="px-3 py-2"><Texto>{c}</Texto></td>)}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        );
      case "citacao":
        return (
          <blockquote key={i} className="space-y-2 rounded-lg border-l-4 border-[#EF5948] bg-[#F5F5F5] px-4 py-3 italic">
            <Blocos blocos={bloco.blocos} />
          </blockquote>
        );
    }
  });
}

export default function TermsContent({ conteudo }: { conteudo: string }) {
  return (
    <div className="space-y-3 text-sm leading-relaxed text-[#444444]">
      <Blocos blocos={lerMarkdown(conteudo)} />
    </div>
  );
}
