/**
 * Automatismes d'échéance (D-603) : vérifiés à l'ouverture, après un réglage, puis tous les quarts d'heure, donc aussi quand le jour change.
 * Le service ne fait jamais deux fois la même chose. Ne montre rien, sauf un échec et les suites d'un automatisme (`after-flows.ts`).
 */
import { useEffect, useRef } from 'react';
import { call, onAppEvent, toApiError } from '../../api/client';
import { useToast } from '../../components/toast';
import { useAfterFlows } from './after-flows';

const EVERY_MS = 15 * 60_000;
const SETTLE_MS = 400;
/** Un échange avec l'équipe est attendu : il passe toutes les cinq minutes au plus. */
const WAIT_MS = 60_000;

export function DueFlows() {
  const toast = useToast();
  useAfterFlows(toast);
  // Les notifications changent d'objet à chaque message : la dernière, sans relancer l'effet.
  const tell = useRef(toast);
  tell.current = toast;
  useEffect(() => {
    let live = true;
    let told = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const failed = (title: string, line: string) => {
      if (!live || told) return;
      told = true; // dit une fois, pas tous les quarts d'heure
      tell.current.error(title, [line]);
    };
    const later = (ms: number) => {
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, ms);
    };
    const check = () =>
      void call('flow.runDue', {}).then(
        (r) => {
          if (r.failed > 0) failed('Un automatisme n’a pas pu agir.', 'La raison est dans la rubrique « Automatismes » de son projet.');
          if (r.waiting && live) later(WAIT_MS);
        },
        (e: unknown) => failed('Les automatismes liés aux échéances n’ont pas pu être vérifiés.', toApiError(e).message),
      );
    check();
    const off = onAppEvent('data.changed', (notices) => {
      if (!notices.some((n) => n.entityKind === 'flow')) return;
      later(SETTLE_MS);
    });
    const every = setInterval(check, EVERY_MS);
    return () => {
      live = false;
      off();
      clearInterval(every);
      if (timer) clearTimeout(timer);
    };
  }, []);
  return null;
}
