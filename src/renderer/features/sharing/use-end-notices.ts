/**
 * Messages de fin de prêt (F3B partie B) : lus **une fois par ouverture de l'espace**, en arrière-plan, après l'affichage (le
 * lancement n'attend jamais le dossier partagé). Le droit est lu sans trace avant l'appel (`callIfAllowed`) ; une erreur, un
 * dossier qui ne répond pas, un espace d'équipe : aucun message, rien n'est affiché. « Fermer » retire le message à l'écran tout
 * de suite et l'écrit aux réglages du poste ; si l'écriture échoue, le message reviendra au prochain lancement (sans autre effet).
 */
import { useCallback, useEffect, useState } from 'react';
import type { ProjectEndNotice } from '../../../core/contracts/api/projectfile';
import { callIfAllowed } from '../../components/permissions';
import { withoutNotice } from './end-notice-messages';

export interface EndNoticesState {
  notices: ProjectEndNotice[];
  dismiss(id: string): void;
}

export function useEndNotices(): EndNoticesState {
  const [notices, setNotices] = useState<ProjectEndNotice[]>([]);

  useEffect(() => {
    let cancelled = false;
    // Après l'affichage de l'espace : un tour de boucle de plus, jamais avant le premier rendu.
    const timer = setTimeout(() => {
      void (async () => {
        try {
          const r = await callIfAllowed('projectfile.endNotices', {});
          if (!cancelled && r) setNotices(r.notices);
        } catch {
          /* aucune erreur au lancement */
        }
      })();
    }, 0);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, []);

  const dismiss = useCallback((id: string) => {
    setNotices((all) => withoutNotice(all, id));
    void (async () => {
      try {
        await callIfAllowed('projectfile.dismissEndNotice', { id });
      } catch {
        /* le message reviendra une fois au prochain lancement */
      }
    })();
  }, []);

  return { notices, dismiss };
}
