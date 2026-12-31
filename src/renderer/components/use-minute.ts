/** L'instant présent, relu à chaque minute tant que `live` est vrai : « dans une heure » et le trait de l'heure restent justes sur un écran laissé ouvert. */
import { useEffect, useState } from 'react';

const TICK_MS = 10_000;

export function useMinute(live = true): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!live) return;
    const read = () => setNow((was) => (Math.floor(was / 60_000) === Math.floor(Date.now() / 60_000) ? was : Date.now()));
    read();
    const t = setInterval(read, TICK_MS);
    return () => clearInterval(t);
  }, [live]);
  return now;
}
