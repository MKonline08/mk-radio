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

  // Held in refs so that re-tuning — which gives `onConnect` a new identity —
  // does not rebuild eight hundred markers.
  const connectRef = useRef(onConnect);
  const closeRef = useRef(onClose);
  connectRef.current = onConnect;
  closeRef.current = onClose;

  useEffect(() => {
    const el = containerRef.current;
    if (!el || mapRef.current) return;

    const map = L.map(el, {
      center: [30, 10],
      zoom: 2,
      worldCopyJump: true,
      attributionControl: true,
      // The directory runs to hundreds of markers; one canvas beats that many
      // SVG nodes by a wide margin.
      preferCanvas: true,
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

      // Built when the marker is first opened rather than for every receiver
      // in the directory.
      marker.bindPopup(() => {
        const popup = document.createElement('div');
        popup.className = 'map-popup';

        const name = document.createElement('div');
        name.className = 'map-popup-name';
        name.textContent = r.name;

        const where = document.createElement('div');
        where.className = 'map-popup-meta';
        where.textContent = r.country ? `${r.location}, ${r.country}` : r.location;

        const what = document.createElement('div');
        what.className = 'map-popup-meta dim';
        what.textContent = `${r.type.toUpperCase()} · ${r.bands ?? ''}`;

        const button = document.createElement('button');
        button.className = 'map-popup-btn';
        button.textContent = r.type === 'kiwisdr' ? 'Connect' : 'Open interface';
        button.onclick = () => {
          connectRef.current(r);
          closeRef.current();
        };

        popup.append(name, where, what, button);
        return popup;
      });
      markers.push(marker);
    }

    return () => {
      for (const m of markers) m.remove();
    };
  }, [receivers, activeReceiver]);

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
