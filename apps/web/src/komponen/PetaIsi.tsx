import { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import './Peta.css';
import type { PetaProps } from './Peta';

const OSM_URL = 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const OSM_ATRIBUSI = '© OpenStreetMap contributors';

// Points stay markers-free on purpose: Leaflet's stock icon images would
// 404 inside the bundler, so people are circleMarkers and the draggable
// pin is a divIcon styled from the app tokens.
export default function PetaIsi({
  saya,
  titik = [],
  lingkaran = [],
  jepit,
  onKetuk,
  onGeserJepit,
  kelasTinggi = 'h-64',
  label = 'Peta lokasi',
  denyut = false,
}: PetaProps) {
  const ref = useRef<HTMLDivElement | null>(null);
  const petaRef = useRef<L.Map | null>(null);
  const denyutRef = useRef<L.Circle | null>(null);
  const [ubinRusak, setUbinRusak] = useState(false);
  const cb = useRef({ onKetuk, onGeserJepit });
  cb.current = { onKetuk, onGeserJepit };
  const kunci = JSON.stringify({ saya, titik, lingkaran, jepit });

  useEffect(() => {
    // Layers rebuild from the data snapshot: one string dep stands in for
    // the whole prop set.
    const el = ref.current;
    if (!el) return;
    const peta = L.map(el, { zoomControl: true });
    peta.attributionControl.setPrefix(false);
    const ubin = L.tileLayer(OSM_URL, { maxZoom: 19, attribution: OSM_ATRIBUSI }).addTo(peta);
    ubin.on('tileerror', () => setUbinRusak(true));

    const batas: Array<[number, number]> = [];
    if (saya) {
      L.circleMarker([saya.lat, saya.lng], { radius: 9, className: 'peta-saya' }).addTo(peta);
      L.circle([saya.lat, saya.lng], { radius: Math.max(1, saya.akurasi), className: 'peta-akurasi' }).addTo(peta);
      batas.push([saya.lat, saya.lng]);
    }
    for (const t of titik) {
      L.circleMarker([t.lat, t.lng], { radius: 7, className: 'peta-titik' }).addTo(peta);
      batas.push([t.lat, t.lng]);
    }
    for (const l of lingkaran) {
      L.circle([l.lat, l.lng], { radius: Math.max(1, l.radius), className: 'peta-radius' }).addTo(peta);
      batas.push([l.lat, l.lng]);
    }
    if (jepit) {
      const pin = L.marker([jepit.lat, jepit.lng], {
        draggable: true,
        icon: L.divIcon({
          className: 'peta-jepit-luar',
          html: '<div class="peta-jepit"></div>',
          iconSize: [28, 28],
          iconAnchor: [14, 14],
        }),
      }).addTo(peta);
      pin.on('dragend', () => {
        const pos = pin.getLatLng();
        cb.current.onGeserJepit?.(pos.lat, pos.lng);
      });
      batas.push([jepit.lat, jepit.lng]);
    }

    if (batas.length === 0) {
      peta.setView([-2.5489, 118.0149], 5);
    } else if (batas.length === 1 && lingkaran.length === 0 && !saya) {
      const satu = batas[0] as [number, number];
      peta.setView(satu, 16);
    } else {
      peta.fitBounds(L.latLngBounds(batas), { padding: [24, 24] });
    }

    if (cb.current.onKetuk) peta.on('click', (e: L.LeafletMouseEvent) => cb.current.onKetuk?.(e.latlng.lat, e.latlng.lng));
    petaRef.current = peta;
    return () => {
      petaRef.current = null;
      peta.remove();
    };
  }, [kunci]);

  // Seeking pulse: one extra ring on its own layer lifecycle, so toggling it
  // never rebuilds the map or reloads tiles. A hidden tab paints no frames,
  // which stops the loop by itself.
  const denyutLat = saya?.lat;
  const denyutLng = saya?.lng;
  const denyutAkurasi = saya?.akurasi;
  useEffect(() => {
    denyutRef.current?.remove();
    denyutRef.current = null;
    const peta = petaRef.current;
    if (!peta || !denyut || denyutLat === undefined || denyutLng === undefined) return;
    const ring = L.circle([denyutLat, denyutLng], {
      radius: Math.max(1, denyutAkurasi ?? 10),
      className: 'peta-denyut',
      interactive: false,
    }).addTo(peta);
    denyutRef.current = ring;
    return () => {
      ring.remove();
      denyutRef.current = null;
    };
  }, [denyut, denyutLat, denyutLng, denyutAkurasi]);

  return (
    <div className={`peta-wadah ${kelasTinggi}`}>
      {ubinRusak && <p role="status" className="peta-catatan">Peta tidak bisa dimuat.</p>}
      <div ref={ref} role="application" aria-label={label} className="peta-kanvas" />
    </div>
  );
}
