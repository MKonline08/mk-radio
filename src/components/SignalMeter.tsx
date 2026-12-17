import { useEffect, useRef } from 'react';
import { useStore } from '../store';

/** S-units run S1..S9 at 6 dB steps, with S9 = -73 dBm, then "+dB over S9". */
function dbmToSUnit(dbm: number): string {
  if (dbm >= -73) return `S9+${Math.round(dbm + 73)}`;
  const s = Math.max(0, Math.round((dbm + 127) / 6));
  return `S${Math.min(9, s)}`;
}

export function SignalMeter() {
  const signalDbm = useStore((s) => s.signalDbm);
  const connectionStatus = useStore((s) => s.connectionStatus);
  const peakRef = useRef(-130);
  const barRef = useRef<HTMLDivElement>(null);
  const peakBarRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    peakRef.current = Math.max(peakRef.current * 0.998 - 0.05, signalDbm);
    const pct = (v: number) => Math.max(0, Math.min(100, ((v + 130) / 100) * 100));
    if (barRef.current) barRef.current.style.width = `${pct(signalDbm)}%`;
    if (peakBarRef.current) peakBarRef.current.style.left = `${pct(peakRef.current)}%`;
  }, [signalDbm]);

  const connected = connectionStatus === 'connected';

  return (
    <div className="signal-meter">
      <div className="meter-header">
        <span className="meter-title">Signal</span>
        <span className="meter-value">
          {connected ? `${signalDbm.toFixed(1)} dBm` : '—'}
        </span>
      </div>
      <div className="meter-track">
        <div className="meter-fill" ref={barRef} />
        <div className="meter-peak" ref={peakBarRef} />
        {[-120, -100, -80, -60, -40].map((d) => (
          <div key={d} className="meter-tick" style={{ left: `${((d + 130) / 100) * 100}%` }} />
        ))}
      </div>
      <div className="meter-scale">
        <span>S1</span>
        <span>S3</span>
        <span>S5</span>
        <span>S7</span>
        <span>S9</span>
        <span>+40</span>
      </div>
      <div className="meter-sunit">{connected ? dbmToSUnit(signalDbm) : 'No signal'}</div>
    </div>
  );
}
