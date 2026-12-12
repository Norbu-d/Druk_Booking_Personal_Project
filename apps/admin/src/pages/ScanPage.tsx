import { useQuery } from '@tanstack/react-query';
import { ErrorCode, type TicketScanResult } from '@druk/shared';
import { type FormEvent, useCallback, useEffect, useRef, useState } from 'react';
import { ApiError } from '../lib/api';
import { scanTicket } from '../lib/tickets';
import { zonedTime } from '../lib/time';
import { getMyVenue } from '../lib/venues';
import { inputClass, primaryButton, quietButton } from './ui';
import { VENUE_QUERY } from './VenueProfilePage';

type Outcome = { ok: true; result: TicketScanResult; at: number } | { ok: false; title: string; detail: string; at: number };

const REASON: Record<string, string> = {
  [ErrorCode.TICKET_ALREADY_USED]: 'Already used',
  [ErrorCode.TICKET_NOT_VALID_NOW]: 'Show is over',
  [ErrorCode.TICKET_INVALID]: 'Not valid here',
};

/**
 * Venue staff admit customers. A QR scanner (USB/Bluetooth) types the token and presses Enter into the focused
 * field; phones with a camera QR reader in the browser can use the camera instead. Each ticket works once.
 */
export function ScanPage() {
  const venue = useQuery({ queryKey: VENUE_QUERY, queryFn: getMyVenue });
  const timezone = venue.data?.timezone ?? 'Asia/Thimphu';
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [history, setHistory] = useState<Outcome[]>([]);
  const input = useRef<HTMLInputElement>(null);

  const scan = useCallback(async (raw: string) => {
    const t = raw.trim();
    if (!t) return;
    setBusy(true);
    try {
      const result = await scanTicket(t);
      setHistory((h) => [{ ok: true as const, result, at: Date.now() }, ...h].slice(0, 10));
    } catch (e) {
      const err = e instanceof ApiError ? e : new ApiError('Could not reach the server. Try again.', 'NETWORK', 0);
      setHistory((h) => [{ ok: false as const, title: REASON[err.errorCode] ?? 'Not admitted', detail: err.message, at: Date.now() }, ...h].slice(0, 10));
    } finally {
      setBusy(false);
      setToken('');
      input.current?.focus();
    }
  }, []);

  const submit = (e: FormEvent) => {
    e.preventDefault();
    void scan(token);
  };
  const latest = history[0];

  return (
    <div className="space-y-6">
      <form onSubmit={submit} aria-label="Scan a ticket" className="space-y-3 rounded-xl border border-slate-200 bg-white p-5">
        <label className="block text-sm font-medium">
          Ticket code
          <input
            ref={input}
            autoFocus
            value={token}
            onChange={(e) => setToken(e.target.value)}
            placeholder="Scan the QR code or paste the ticket code"
            autoComplete="off"
            className={inputClass}
          />
        </label>
        <div className="flex flex-wrap items-center gap-3">
          <button type="submit" disabled={busy || !token.trim()} className={primaryButton}>
            {busy ? 'Checking…' : 'Admit'}
          </button>
          <CameraScanner onCode={scan} paused={busy} />
        </div>
      </form>

      {latest && <ResultCard outcome={latest} timezone={timezone} />}

      {history.length > 1 && (
        <section aria-label="Recent scans" className="rounded-xl border border-slate-200 bg-white p-5">
          <h3 className="mb-2 font-semibold">Recent scans</h3>
          <ul className="divide-y divide-slate-100 text-sm">
            {history.slice(1).map((o) => (
              <li key={o.at} className="flex justify-between py-1.5">
                <span>{o.ok ? `${o.result.customerName} · ${o.result.seats.join(', ')}` : o.title}</span>
                <span className={o.ok ? 'text-emerald-700' : 'text-red-700'}>{o.ok ? 'Admitted' : 'Refused'}</span>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

function ResultCard({ outcome, timezone }: { outcome: Outcome; timezone: string }) {
  if (!outcome.ok) {
    return (
      <section role="alert" aria-label="Scan result" className="rounded-xl border-2 border-red-400 bg-red-50 p-6">
        <p className="text-3xl font-bold text-red-800">✗ {outcome.title}</p>
        <p className="mt-2 text-red-900">{outcome.detail}</p>
      </section>
    );
  }
  const r = outcome.result;
  return (
    <section role="status" aria-label="Scan result" className="rounded-xl border-2 border-emerald-400 bg-emerald-50 p-6">
      <p className="text-3xl font-bold text-emerald-800">✓ Admit</p>
      <p className="mt-2 text-xl font-semibold">{r.customerName}</p>
      <p className="text-lg">Seats {r.seats.join(', ')}</p>
      <p className="text-slate-600">
        {r.title} · {zonedTime(r.startTime, timezone)}
      </p>
    </section>
  );
}

interface Detector {
  detect(source: CanvasImageSource): Promise<{ rawValue: string }[]>;
}
type DetectorCtor = new (opts: { formats: string[] }) => Detector;

/** Camera QR reading with the browser's BarcodeDetector (Chrome on Android); hidden where the browser lacks it. */
function CameraScanner({ onCode, paused }: { onCode: (code: string) => void; paused: boolean }) {
  const Ctor = (globalThis as { BarcodeDetector?: DetectorCtor }).BarcodeDetector;
  const [on, setOn] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const video = useRef<HTMLVideoElement>(null);
  const last = useRef<{ code: string; at: number } | null>(null);
  const pausedRef = useRef(paused);
  useEffect(() => {
    pausedRef.current = paused;
  }, [paused]);

  useEffect(() => {
    if (!on || !Ctor) return;
    let stream: MediaStream | undefined;
    let timer: ReturnType<typeof setInterval> | undefined;
    const detector = new Ctor({ formats: ['qr_code'] });
    navigator.mediaDevices
      .getUserMedia({ video: { facingMode: 'environment' } })
      .then(async (s) => {
        stream = s;
        if (!video.current) return;
        video.current.srcObject = s;
        await video.current.play();
        timer = setInterval(async () => {
          if (pausedRef.current || !video.current) return;
          const [code] = await detector.detect(video.current).catch(() => []);
          if (!code) return;
          // The same code stays in view for a while: read it once.
          if (last.current?.code === code.rawValue && Date.now() - last.current.at < 4000) return;
          last.current = { code: code.rawValue, at: Date.now() };
          onCode(code.rawValue);
        }, 300);
      })
      .catch(() => {
        setError('Camera not available. Allow camera access, or use a QR scanner or the code field.');
        setOn(false);
      });
    // Stop the camera when the page closes or the scanner is turned off.
    return () => {
      if (timer) clearInterval(timer);
      stream?.getTracks().forEach((t) => t.stop());
    };
  }, [on, Ctor, onCode]);

  if (!Ctor) return null;
  return (
    <>
      <button type="button" className={quietButton} onClick={() => setOn((v) => !v)}>
        {on ? 'Stop camera' : 'Use camera'}
      </button>
      {error && <span className="text-sm text-red-700">{error}</span>}
      {on && <video ref={video} muted playsInline className="mt-3 w-full max-w-md rounded-lg bg-black" />}
    </>
  );
}
