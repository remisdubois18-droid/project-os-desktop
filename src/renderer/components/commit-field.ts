/**
 * Champ qui s'enregistre quand on le quitte (budget d'un essai, nom d'un rapport, direction d'un projet). Une saisie valable s'enregistre
 * de toute façon : au clic ailleurs, au changement d'écran par le clavier, à la fermeture de l'application. Une saisie qui ne peut pas
 * s'enregistrer (illisible, refusée) ne part pas sans question. Rend le geste à brancher sur la sortie du champ et sur Entrée.
 */
import { useEffect, useRef } from 'react';
import { registerBeforeClose } from './before-close';
import { useDirtyGuard } from './leave-guard';

export function useCommitField({ pending, valid, commit }: { pending: boolean; valid: boolean; commit: () => unknown }): () => void {
  useDirtyGuard(pending && !valid);
  const latest = useRef({ ready: false, commit });
  latest.current = { ready: pending && valid, commit };
  useEffect(() => {
    const flush = () => {
      if (!latest.current.ready) return undefined;
      latest.current.ready = false;
      return latest.current.commit();
    };
    const release = registerBeforeClose(flush);
    return () => {
      release();
      void flush();
    };
  }, []);
  return () => {
    latest.current.ready = false;
    void commit();
  };
}
