// Busca de cidades e estados para o mapa do passaporte. Usa a lista de municípios que o front já
// tem (sem chamar servidor): a partir de 3 letras devolve as correspondências.
import { ESTADOS } from "../../data/options";

export type Place = {
  type: "ESTADO" | "CIDADE";
  uf: string;
  /** Nome da cidade ou do estado. */
  name: string;
  /** Como aparece na lista e no passaporte: "Natal - RN" ou "Rio Grande do Norte". */
  label: string;
};

/** Capital de cada estado: escolher um estado leva o mapa para ela. */
export const CAPITAIS: Record<string, string> = {
  AC: "Rio Branco", AL: "Maceió", AP: "Macapá", AM: "Manaus", BA: "Salvador", CE: "Fortaleza",
  DF: "Brasília", ES: "Vitória", GO: "Goiânia", MA: "São Luís", MT: "Cuiabá", MS: "Campo Grande",
  MG: "Belo Horizonte", PA: "Belém", PB: "João Pessoa", PR: "Curitiba", PE: "Recife", PI: "Teresina",
  RJ: "Rio de Janeiro", RN: "Natal", RS: "Porto Alegre", RO: "Porto Velho", RR: "Boa Vista",
  SC: "Florianópolis", SP: "São Paulo", SE: "Aracaju", TO: "Palmas",
};

export const MIN_LETRAS = 3;
const LIMITE = 8;

export function normalizar(texto: string): string {
  return texto.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().replace(/\s+/g, " ").trim();
}

type Indexado = Place & { chave: string };
let indice: Promise<Indexado[]> | null = null;

function carregarIndice(): Promise<Indexado[]> {
  indice ??= import("../../data/municipios.json").then((modulo) => {
    const municipios = (modulo.default ?? modulo) as Record<string, string[]>;
    const estados: Indexado[] = ESTADOS.map(({ value, label }) => {
      const nome = label.replace(/\s*\([A-Z]{2}\)$/, "");
      return { type: "ESTADO", uf: value, name: nome, label: nome, chave: normalizar(nome) };
    });
    const cidades: Indexado[] = Object.entries(municipios).flatMap(([uf, nomes]) =>
      nomes.map((nome) => ({ type: "CIDADE" as const, uf, name: nome, label: `${nome} - ${uf}`, chave: normalizar(nome) })),
    );
    return [...estados, ...cidades];
  });
  return indice;
}

/**
 * Até 8 cidades/estados que combinam com o texto (mínimo de 3 letras, sem diferenciar acentos).
 * Começo do nome vem antes de "contém"; estados antes de cidades com o mesmo peso.
 */
export async function buscarLugares(texto: string): Promise<Place[]> {
  const termo = normalizar(texto);
  if (termo.length < MIN_LETRAS) return [];
  const todos = await carregarIndice();
  const peso = (item: Indexado) => {
    if (item.chave === termo) return 0;
    if (item.chave.startsWith(termo)) return 1;
    if (item.chave.includes(` ${termo}`)) return 2;
    return item.chave.includes(termo) ? 3 : -1;
  };
  return todos
    .map((item) => ({ item, p: peso(item) }))
    .filter(({ p }) => p >= 0)
    .sort((a, b) => a.p - b.p || (a.item.type === b.item.type ? a.item.label.localeCompare(b.item.label, "pt-BR") : a.item.type === "ESTADO" ? -1 : 1))
    .slice(0, LIMITE)
    .map(({ item: { chave: _chave, ...place } }) => place);
}

/** Cidade cujo centro o mapa deve mostrar: a própria cidade ou a capital do estado. */
export function cidadeDoCentro(place: Place): string {
  return place.type === "ESTADO" ? CAPITAIS[place.uf] : place.name;
}

/** Distância em km (haversine), para saber se o ponto escolhido continua perto do lugar buscado. */
export function distanciaKm(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }): number {
  const rad = (g: number) => (g * Math.PI) / 180;
  const dLat = rad(b.latitude - a.latitude);
  const dLon = rad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLon / 2) ** 2;
  return 2 * 6371 * Math.asin(Math.min(1, Math.sqrt(h)));
}
