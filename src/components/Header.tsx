import { useEffect, useState } from 'react';
import { useStore } from '../store';

function format(date: Date, utc: boolean): string {
  const h = utc ? date.getUTCHours() : date.getHours();
  const m = utc ? date.getUTCMinutes() : date.getMinutes();
  const s = utc ? date.getUTCSeconds() : date.getSeconds();
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function formatDate(date: Date, utc: boolean): string {
  const y = utc ? date.getUTCFullYear() : date.getFullYear();
  const mo = (utc ? date.getUTCMonth() : date.getMonth()) + 1;
  const d = utc ? date.getUTCDate() : date.getDate();
  return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
}

export function Header() {
  const [now, setNow] = useState(() => new Date());
  const activeReceiver = useStore((s) => s.activeReceiver);
  const connectionStatus = useStore((s) => s.connectionStatus);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const statusLabel =
    connectionStatus === 'connected'
      ? 'ON AIR'
      : connectionStatus === 'connecting'
        ? 'CONNECTING'
        : connectionStatus === 'error'
          ? 'ERROR'
          : 'STANDBY';

  const tzName = Intl.DateTimeFormat().resolvedOptions().timeZone;

  return (
    <header className="app-header">
      <div className="brand">
        <div className="brand-mark">MK</div>
        <div className="brand-text">
          <span className="brand-name">MK Radio</span>
          <span className="brand-sub">Software Defined Radio</span>
        </div>
      </div>

      <div className="header-center">
        <div className={`status-pill status-${connectionStatus}`}>
          <span className="status-dot" />
          {statusLabel}
        </div>
        {activeReceiver && (
          <div className="active-rx">
            <span className="rx-name">{activeReceiver.name}</span>
            <span className="rx-loc">
              {activeReceiver.location}, {activeReceiver.country}
            </span>
          </div>
        )}
      </div>

      <div className="clocks">
        <div className="clock utc">
          <span className="clock-label">UTC / ZULU</span>
          <span className="clock-time">{format(now, true)}</span>
          <span className="clock-date">{formatDate(now, true)}</span>
        </div>
        <div className="clock local">
          <span className="clock-label">{tzName}</span>
          <span className="clock-time">{format(now, false)}</span>
          <span className="clock-date">{formatDate(now, false)}</span>
        </div>
      </div>
    </header>
  );
}
