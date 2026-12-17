import { useEffect, useRef } from 'react';
import L from 'leaflet';
import { useStore } from '../store';
import type { Receiver } from '../types';

const TYPE_COLOR: Record<Receiver['type'], string> = {
  kiwisdr: '#00e6aa',
  websdr: '#4da6ff',
  openwebrx: '#ffb347',
};

interface Props {
  onConnect: (receiver: Receiver) => void;
  onClose: () => void;
}

export function WorldMap({ onConnect, onClose }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef = useRef<L.Map | null>(null);
  const receivers = useStore((s) => s.receivers);
  const activeReceiver = useStore((s) => s.activeReceiver);

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [30, 10],
      zoom: 2,
      worldCopyJump: true,
      attributionControl: true,
    });
    mapRef.current = map;

    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; OpenStreetMap &copy; CARTO',
      maxZoom: 10,
      subdomains: 'abcd',
    }).addTo(map);

    // Leaflet reads container size on creation; the modal animates in after.
    window.setTimeout(() => map.invalidateSize(), 60);

    return () => {
      map.remove();
      mapRef.current = null;
    };
  }, []);

  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;

    const markers: L.CircleMarker[] = [];

    for (const r of receivers) {
      const isActive = activeReceiver?.id === r.id;
      const marker = L.circleMarker([r.lat, r.lon], {
        radius: isActive ? 10 : 7,
        color: isActive ? '#ffffff' : TYPE_COLOR[r.type],
        weight: isActive ? 3 : 2,
        fillColor: TYPE_COLOR[r.type],
        fillOpacity: 0.75,
      }).addTo(map);

      const popup = document.createElement('div');
      popup.className = 'map-popup';
      popup.innerHTML = `
        <div class="map-popup-name"></div>
        <div class="map-popup-meta"></div>
        <div class="map-popup-meta dim"></div>
      `;
      (popup.querySelector('.map-popup-name') as HTMLElement).textContent = r.name;
      (popup.querySelectorAll('.map-popup-meta')[0] as HTMLElement).textContent =
        `${r.location}, ${r.country}`;
      (popup.querySelectorAll('.map-popup-meta')[1] as HTMLElement).textContent =
        `${r.type.toUpperCase()} · ${r.bands ?? ''}`;

      const button = document.createElement('button');
      button.className = 'map-popup-btn';
      button.textContent = r.type === 'kiwisdr' ? 'Connect' : 'Open interface';
      button.onclick = () => {
        onConnect(r);
        onClose();
      };
      popup.appendChild(button);

      marker.bindPopup(popup);
      markers.push(marker);
    }

    return () => {
      for (const m of markers) m.remove();
    };
  }, [receivers, activeReceiver, onConnect, onClose]);

  return (
    <div className="map-overlay" onClick={onClose}>
      <div className="map-modal" onClick={(e) => e.stopPropagation()}>
        <div className="map-header">
          <h2>Receiver map</h2>
          <div className="map-legend">
            <span><i style={{ background: TYPE_COLOR.kiwisdr }} />KiwiSDR</span>
            <span><i style={{ background: TYPE_COLOR.websdr }} />WebSDR</span>
            <span><i style={{ background: TYPE_COLOR.openwebrx }} />OpenWebRX</span>
          </div>
          <button className="map-close" onClick={onClose}>×</button>
        </div>
        <div className="map-canvas" ref={containerRef} />
      </div>
    </div>
  );
}
