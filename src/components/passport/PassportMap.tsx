// Mapa do passaporte (Leaflet + OpenStreetMap): o marcador é o ponto de partida da busca e o círculo
// mostra o raio. Clicar no mapa ou arrastar o marcador escolhe outro ponto.
import { useEffect } from "react";
import L from "leaflet";
import "leaflet/dist/leaflet.css";
import { Circle, MapContainer, Marker, TileLayer, useMap, useMapEvents } from "react-leaflet";

export type Coordenada = { latitude: number; longitude: number };

/** Marcador desenhado em HTML (evita depender das imagens padrão do Leaflet no build). */
const pino = L.divIcon({
  className: "vertice-pino",
  html: '<span style="display:block;width:22px;height:22px;border-radius:50% 50% 50% 0;background:#EF5948;border:3px solid #fff;transform:rotate(-45deg);box-shadow:0 2px 6px rgba(0,0,0,.35)"></span>',
  iconSize: [22, 22],
  iconAnchor: [11, 22],
});

function Cliques({ onPick }: { onPick: (c: Coordenada) => void }) {
  useMapEvents({
    click(evento) {
      onPick({ latitude: evento.latlng.lat, longitude: evento.latlng.lng });
    },
  });
  return null;
}

/** Leva o mapa até o lugar escolhido na busca, enquadrando o círculo do raio inteiro. */
function Voar({ alvo, raioKm }: { alvo: Coordenada | null; raioKm: number }) {
  const mapa = useMap();
  useEffect(() => {
    if (!alvo) return;
    const area = L.latLng(alvo.latitude, alvo.longitude).toBounds(raioKm * 2000);
    mapa.flyToBounds(area, { duration: 0.8, padding: [16, 16] });
    // Só ao escolher outro lugar (mudar o raio não move o mapa).
  }, [alvo, mapa]); // eslint-disable-line react-hooks/exhaustive-deps
  return null;
}

/** O Leaflet precisa recalcular o tamanho quando o mapa aparece dentro de uma janela. */
function AjustarTamanho() {
  const mapa = useMap();
  useEffect(() => {
    const timer = window.setTimeout(() => mapa.invalidateSize(), 150);
    return () => window.clearTimeout(timer);
  }, [mapa]);
  return null;
}

const BRASIL: Coordenada = { latitude: -14.2, longitude: -51.9 };

export default function PassportMap({
  ponto,
  voarPara,
  raioKm,
  onPick,
}: {
  /** Ponto escolhido (marcador e centro do círculo). */
  ponto: Coordenada | null;
  /** Lugar escolhido na busca: o mapa voa até ele. */
  voarPara: Coordenada | null;
  raioKm: number;
  onPick: (c: Coordenada) => void;
}) {
  // Com um ponto já escolhido, o mapa abre enquadrando o círculo do raio; sem ponto, mostra o Brasil.
  const enquadrar = ponto ? L.latLng(ponto.latitude, ponto.longitude).toBounds(raioKm * 2000) : undefined;
  return (
    <MapContainer
      {...(enquadrar
        ? { bounds: enquadrar, boundsOptions: { padding: [16, 16] as [number, number] } }
        : { center: [BRASIL.latitude, BRASIL.longitude] as [number, number], zoom: 4 })}
      scrollWheelZoom
      className="h-[300px] w-full rounded-lg sm:h-[360px]"
      aria-label="Mapa do passaporte: clique para escolher o ponto"
    >
      <TileLayer
        attribution='&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
        url="https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png"
      />
      <AjustarTamanho />
      <Cliques onPick={onPick} />
      <Voar alvo={voarPara} raioKm={raioKm} />
      {ponto && (
        <>
          <Marker
            position={[ponto.latitude, ponto.longitude]}
            icon={pino}
            draggable
            eventHandlers={{
              dragend(evento) {
                const { lat, lng } = (evento.target as L.Marker).getLatLng();
                onPick({ latitude: lat, longitude: lng });
              },
            }}
          />
          <Circle
            center={[ponto.latitude, ponto.longitude]}
            radius={raioKm * 1000}
            pathOptions={{ color: "#EF5948", weight: 2, fillColor: "#EF5948", fillOpacity: 0.1 }}
          />
        </>
      )}
    </MapContainer>
  );
}
