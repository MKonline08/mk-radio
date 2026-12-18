import { useStore } from '../store';
import type { DemodMode } from '../types';

interface Props {
  onTune: (frequency: number, mode: DemodMode) => void;
}

export function BookmarkPanel({ onTune }: Props) {
  const bookmarks = useStore((s) => s.bookmarks);
  const removeBookmark = useStore((s) => s.removeBookmark);
  // Most receivers come from the live directory, so the lookup has to run
  // against the loaded list rather than the three built-in entries.
  const receivers = useStore((s) => s.receivers);

  if (bookmarks.length === 0) {
    return (
      <div className="panel-body">
        <div className="empty-note">
          No bookmarks yet. Tune to a frequency and press <strong>★ Bookmark</strong> to save it.
        </div>
      </div>
    );
  }

  return (
    <div className="panel-body">
      <div className="list-count">{bookmarks.length} saved</div>
      <div className="list-scroll">
        {bookmarks.map((b) => {
          const rx = b.receiverId ? receivers.find((r) => r.id === b.receiverId) : undefined;
          return (
            <div key={b.id} className="bookmark-row">
              <button className="bookmark-main" onClick={() => onTune(b.frequency, b.mode)}>
                <div className="station-freq">
                  {b.frequency.toFixed(2)}
                  <span className="station-unit">kHz</span>
                </div>
                <div className="station-info">
                  <span className="station-name">{b.name}</span>
                  <span className="station-meta">
                    {b.mode.toUpperCase()}
                    {rx ? ` · ${rx.name}` : ''}
                  </span>
                </div>
              </button>
              <button
                className="bookmark-del"
                onClick={() => removeBookmark(b.id)}
                title="Remove bookmark"
              >
                ×
              </button>
            </div>
          );
        })}
      </div>
    </div>
  );
}
