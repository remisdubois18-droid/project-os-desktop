/**
 * Automatismes d'échéance (D-603) : vérifiés à l'ouverture, après un réglage, puis tous les quarts d'heure, donc aussi quand le jour change.
 * Le service ne fait jamais deux fois la même chose. Ne montre rien, sauf un échec.
 */
import { useEffect, useRef } from 'react';
import { call, onAppEvent, toApiError } from '../../api/client';
import { useToast } from '../../components/toast';

const EVERY_MS = 15 * 60_000;
const SETTLE_MS = 400;

export function DueFlows() {
  const toast = useToast();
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
    const check = () =>
      void call('flow.runDue', {}).then(
        (r) => r.failed > 0 && failed('Un automatisme n’a pas pu agir.', 'La raison est dans la rubrique « Automatismes » de son projet.'),
        (e: unknown) => failed('Les automatismes liés aux échéances n’ont pas pu être vérifiés.', toApiError(e).message),
      );
    check();
    const off = onAppEvent('data.changed', (notices) => {
      if (!notices.some((n) => n.entityKind === 'flow')) return;
      if (timer) clearTimeout(timer);
      timer = setTimeout(check, SETTLE_MS);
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
