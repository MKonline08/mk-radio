import { useMemo, useState } from 'react';
import { searchStations, stationDatabase } from '../data/stations';
import type { DemodMode, Station } from '../types';

const CATEGORIES: { id: Station['category'] | 'all'; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'numbers', label: 'Numbers' },
  { id: 'broadcast', label: 'Broadcast' },
  { id: 'time', label: 'Time' },
  { id: 'utility', label: 'Utility' },
  { id: 'amateur', label: 'Amateur' },
  { id: 'military', label: 'Military' },
];

interface Props {
  onTune: (frequency: number, mode: DemodMode) => void;
}

export function StationBrowser({ onTune }: Props) {
  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<Station['category'] | 'all'>('all');

  const results = useMemo(() => {
    const base = query.trim() ? searchStations(query) : stationDatabase;
    const filtered = category === 'all' ? base : base.filter((s) => s.category === category);
    return [...filtered].sort((a, b) => a.frequency - b.frequency);
  }, [query, category]);

  return (
    <div className="panel-body">
      <input
        className="search-input"
        placeholder="Search by name, frequency, country…"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />

      <div className="filter-row wrap">
        {CATEGORIES.map((c) => (
          <button
            key={c.id}
            className={`chip ${category === c.id ? 'active' : ''}`}
            onClick={() => setCategory(c.id)}
          >
            {c.label}
          </button>
        ))}
      </div>

      <div className="list-count">{results.length} stations</div>

      <div className="list-scroll">
        {results.map((s, i) => (
          <button
            key={`${s.name}-${s.frequency}-${i}`}
            className="station-row"
            onClick={() => onTune(s.frequency, s.mode)}
            title={s.notes ?? 'Tune to this station'}
          >
            <div className="station-freq">
              {s.frequency >= 1000 ? (s.frequency / 1000).toFixed(3) : s.frequency.toFixed(1)}
              <span className="station-unit">{s.frequency >= 1000 ? 'MHz' : 'kHz'}</span>
            </div>
            <div className="station-info">
              <span className="station-name">{s.name}</span>
              <span className="station-meta">
                {s.mode.toUpperCase()}
                {s.country ? ` · ${s.country}` : ''}
                {s.language ? ` · ${s.language}` : ''}
              </span>
            </div>
            <span className={`station-cat cat-${s.category}`}>{s.category.slice(0, 3)}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
