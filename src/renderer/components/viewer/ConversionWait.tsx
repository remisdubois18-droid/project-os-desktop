/**
 * Attente d'une mise en pages par LibreOffice ou Office (D-1087). Ces logiciels ne disent pas où ils en sont : l'écran montre le temps
 * passé et la limite, jamais un pourcentage inventé. Un lecteur d'écran n'entend que les phrases, pas chaque seconde.
 */
import { useEffect, useState } from 'react';
import { conversionSaid, elapsedSaid, VIEWER_WAIT } from './viewer-text';

export function ConversionWait({ what = VIEWER_WAIT, converted = true }: { what?: string; converted?: boolean }) {
  const [seconds, setSeconds] = useState(0);
  useEffect(() => {
    if (!converted) return;
    const from = Date.now();
    const timer = setInterval(() => setSeconds(Math.floor((Date.now() - from) / 1000)), 1000);
    return () => clearInterval(timer);
  }, [converted]);
  return (
    <div className="conversion-wait" data-testid="conversion-wait">
      <div role="status" aria-live="polite">
        <p>{what}</p>
        {converted && <p className="small muted">{conversionSaid(seconds)}</p>}
      </div>
      {elapsedSaid(seconds) && <p className="small muted" aria-hidden="true" data-testid="conversion-elapsed">{elapsedSaid(seconds)}</p>}
    </div>
  );
}
