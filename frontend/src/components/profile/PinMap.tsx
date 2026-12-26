import { divIcon, map as createMap, type Map as LeafletMap, marker, type Marker, tileLayer } from "leaflet";
import "leaflet/dist/leaflet.css";
import { useEffect, useEffectEvent, useRef } from "react";
import type { Point } from "../../location";

const TILES = "https://tile.openstreetmap.org/{z}/{x}/{y}.png";
const CREDIT = '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>';
const CITY_ZOOM = 12;
const STREET_ZOOM = 15;

const PIN = divIcon({
  className: "",
  iconSize: [32, 40],
  iconAnchor: [16, 40],
  html: `<svg viewBox="0 0 32 40" class="h-10 w-8 fill-brand drop-shadow-md" aria-hidden="true">
    <path d="M16 0a16 16 0 0 0-16 16c0 11 16 24 16 24s16-13 16-24A16 16 0 0 0 16 0Z"/>
    <circle cx="16" cy="16" r="6" fill="white"/></svg>`,
});

interface Props {
  point: Point;
  /** Whether it is the user's own spot and not just the city, so worth a closer look. */
  isExact: boolean;
  onMove: (point: Point) => void;
}

/** A street map with a pin to drag or to place with a click. The pin only stays where `point` says. */
export default function PinMap({ point: [lat, lng], isExact, onMove }: Props) {
  const box = useRef<HTMLDivElement>(null);
  const drawn = useRef<{ map: LeafletMap; pin: Marker }>(null);
  const start = useEffectEvent(() => ({ centre: [lat, lng] as Point, zoom: isExact ? STREET_ZOOM : CITY_ZOOM }));
  const move = useEffectEvent((to: { lat: number; lng: number }) => {
    drawn.current?.pin.setLatLng([lat, lng]);
    onMove([to.lat, to.lng]);
  });

  useEffect(() => {
    const { centre, zoom } = start();
    const map = createMap(box.current!, { scrollWheelZoom: false }).setView(centre, zoom);
    tileLayer(TILES, { attribution: CREDIT, maxZoom: 19 }).addTo(map);
    const pin = marker(centre, { icon: PIN, draggable: true, title: "Your delivery spot" }).addTo(map);
    pin.on("dragend", () => move(pin.getLatLng()));
    map.on("click", (event) => move(event.latlng));
    drawn.current = { map, pin };
    return () => {
      map.remove();
      drawn.current = null;
    };
  }, []);

  useEffect(() => {
    drawn.current?.pin.setLatLng([lat, lng]);
    drawn.current?.map.setView([lat, lng], isExact ? Math.max(drawn.current.map.getZoom(), STREET_ZOOM) : CITY_ZOOM);
  }, [lat, lng, isExact]);

  return <div ref={box} className="isolate h-64 w-full rounded-lg border border-line" role="group" aria-label="Map" />;
}
