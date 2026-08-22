import { useEffect, useRef } from 'react';

interface Options {
  /** Called with the scanned code when a scan is detected. */
  onScan: (code: string) => void;
  /** Minimum code length to count as a scan (filters stray keypresses). */
  minLength?: number;
  /** Max ms between keystrokes for the sequence to count as a scanner (a human
   *  types much slower). Default 50ms. */
  maxKeyIntervalMs?: number;
  /** Turn the listener off (e.g. when the scanner feature isn't licensed). */
  enabled?: boolean;
}

/**
 * useBarcodeScanner detects a hardware barcode scanner operating as a keyboard
 * (HID keyboard-wedge — how ~90% of scanners work). A scanner "types" the code
 * very fast and ends with Enter, so we tell it apart from a human by timing: if
 * every keystroke in the sequence arrived within maxKeyIntervalMs and it ends in
 * Enter, it's a scan. Human typing has larger gaps, so their Enter is ignored.
 *
 * Listening at document level (capture phase) means the cashier can scan from
 * anywhere in the POS without focusing a field first.
 */
export function useBarcodeScanner({
  onScan,
  minLength = 4,
  maxKeyIntervalMs = 50,
  enabled = true,
}: Options) {
  const buffer = useRef('');
  const lastTime = useRef(0);
  const maxGap = useRef(0);
  const fastRun = useRef(0); // consecutive keystrokes arriving faster than a human

  useEffect(() => {
    if (!enabled) return;

    const onKeyDown = (e: KeyboardEvent) => {
      // Key auto-repeat (holding a key fires events every ~30ms) looks exactly
      // like a scanner burst: it must neither count toward the fast run nor be
      // swallowed, or holding a digit fabricates fake scans and eats input.
      if (e.repeat) return;
      const now = Date.now();
      const gap = now - lastTime.current;
      lastTime.current = now;

      // A long pause starts a fresh sequence.
      if (gap > 500) {
        buffer.current = '';
        maxGap.current = 0;
        fastRun.current = 0;
      }

      if (e.key === 'Enter') {
        const code = buffer.current;
        const wasFast = maxGap.current <= maxKeyIntervalMs;
        buffer.current = '';
        maxGap.current = 0;
        fastRun.current = 0;
        if (code.length >= minLength && wasFast) {
          e.preventDefault(); // stop the Enter from submitting a focused form
          onScan(code);
        }
        return;
      }

      // Only accumulate printable single characters (digits/letters).
      if (e.key.length === 1) {
        if (buffer.current.length > 0) {
          maxGap.current = Math.max(maxGap.current, gap);
          fastRun.current = gap <= maxKeyIntervalMs ? fastRun.current + 1 : 0;
        } else {
          fastRun.current = 0;
        }
        buffer.current += e.key;
        // After a run of fast keys it's certainly a scanner (a human can't
        // sustain <50ms for several keys), so swallow the keystroke — otherwise
        // the scanned digits also land in whatever input happens to be focused.
        if (fastRun.current >= 2) e.preventDefault();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => document.removeEventListener('keydown', onKeyDown, true);
  }, [onScan, minLength, maxKeyIntervalMs, enabled]);
}
