import { useMemo, useState } from 'react';
import { useStore } from '../store';
import type { Receiver } from '../types';

const TYPE_LABEL: Record<Receiver['type'], string> = {
  kiwisdr: 'KiwiSDR',
  websdr: 'WebSDR',
  openwebrx: 'OpenWebRX',
};

const PAGE_SIZE = 40;

interface Props {
  onConnect: (receiver: Receiver) => void;
  onDisconnect: () => void;
  onRefresh: () => void;
}

export function ReceiverBrowser({ onConnect, onDisconnect, onRefresh }: Props) {
  const receivers = useStore((s) => s.receivers);
  const activeReceiver = useStore((s) => s.activeReceiver);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const directoryStatus = useStore((s) => s.directoryStatus);

  const [query, setQuery] = useState('');
  const [typeFilter, setTypeFilter] = useState<'all' | Receiver['type']>('all');
  const [freeOnly, setFreeOnly] = useState(true);
  const [limit, setLimit] = useState(PAGE_SIZE);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    return receivers.filter((r) => {
      if (typeFilter !== 'all' && r.type !== typeFilter) return false;
      if (freeOnly && r.online === false) return false;
      if (!q) return true;
      return (
        r.name.toLowerCase().includes(q) ||
        r.country.toLowerCase().includes(q) ||
        r.location.toLowerCase().includes(q)
      );
    });
  }, [receivers, query, typeFilter, freeOnly]);

  const visible = filtered.slice(0, limit);

  return (
    <div className="panel-body">
      <input
        className="search-input"
        placeholder="Search receivers…"
        value={query}
        onChange={(e) => {
          setQuery(e.target.value);
          setLimit(PAGE_SIZE);
        }}
      />

      <div className="filter-row">
        {(['all', 'kiwisdr', 'websdr'] as const).map((t) => (
          <button
            key={t}
            className={`chip ${typeFilter === t ? 'active' : ''}`}
            onClick={() => {
              setTypeFilter(t);
              setLimit(PAGE_SIZE);
            }}
          >
            {t === 'all' ? 'All' : TYPE_LABEL[t]}
          </button>
        ))}
        <button
          className={`chip ${freeOnly ? 'active' : ''}`}
          onClick={() => setFreeOnly(!freeOnly)}
          title="Hide receivers with no free listener slots"
        >
          Has space
        </button>
      </div>

      <div className="directory-status">
        <span>
          {directoryStatus === 'loading' && 'Loading live directory…'}
          {directoryStatus === 'ready' && `${filtered.length} of ${receivers.length} receivers`}
          {directoryStatus === 'failed' && 'Live directory unavailable — showing built-in list'}
          {directoryStatus === 'idle' && `${filtered.length} receivers`}
        </span>
        <button
          className="refresh-btn"
          onClick={() => {
            setLimit(PAGE_SIZE);
            onRefresh();
          }}
          disabled={directoryStatus === 'loading'}
          title="Reload the public receiver directory"
        >
          ↻
        </button>
      </div>

      <div className="list-scroll">
        {visible.length === 0 && <div className="empty-note">No receivers match that search.</div>}

        {visible.map((r) => {
          const isActive = activeReceiver?.id === r.id;
          const isConnecting = isActive && connectionStatus === 'connecting';
          const streamable = r.type === 'kiwisdr';
          const full = r.maxUsers !== undefined && (r.users ?? 0) >= r.maxUsers;

          return (
            <div key={r.id} className={`rx-card ${isActive ? 'active' : ''}`}>
              <div className="rx-card-head">
                <span className="rx-card-name">{r.name}</span>
                <span className={`rx-type rx-type-${r.type}`}>{TYPE_LABEL[r.type]}</span>
              </div>

              <div className="rx-card-meta">
                {r.location}
                {r.country ? `, ${r.country}` : ''}
              </div>

              <div className="rx-card-meta dim">
                {r.bands}
                {r.antenna ? ` · ${r.antenna.slice(0, 30)}` : ''}
              </div>

              <div className="rx-card-actions">
                {streamable ? (
                  isActive && connectionStatus === 'connected' ? (
                    <button className="rx-btn danger" onClick={onDisconnect}>
                      Disconnect
                    </button>
                  ) : (
                    <button
                      className="rx-btn primary"
                      onClick={() => onConnect(r)}
                      disabled={isConnecting || full}
                    >
                      {isConnecting ? 'Connecting…' : full ? 'Full' : 'Connect'}
                    </button>
                  )
                ) : (
                  <button
                    className="rx-btn"
                    onClick={() => onConnect(r)}
                    title="Opens the receiver's own interface — this protocol has no client-facing audio API"
                  >
                    Open interface
                  </button>
                )}

                {r.maxUsers !== undefined && (
                  <span className={`slot-badge ${full ? 'full' : ''}`}>
                    {r.users ?? 0}/{r.maxUsers}
                  </span>
                )}
                {r.snr !== undefined && r.snr > 0 && (
                  <span className="snr-badge" title="Signal-to-noise ratio reported by the receiver">
                    {r.snr} dB
                  </span>
                )}
              </div>
            </div>
          );
        })}

        {filtered.length > visible.length && (
          <button className="load-more" onClick={() => setLimit(limit + PAGE_SIZE)}>
            Show {Math.min(PAGE_SIZE, filtered.length - visible.length)} more
          </button>
        )}
      </div>
    </div>
  );
}
