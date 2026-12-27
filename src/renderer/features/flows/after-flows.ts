/**
 * Suites d'un automatisme (D-603), dites ou menées par l'écran de l'ordinateur où il vient d'agir :
 * - il a terminé un élément qui se répète : la tâche suivante est créée, comme si la personne l'avait terminé (D-564) ; le geste annulé, elle repart.
 *   Fiche ouverte : c'est elle qui crée la suivante, et son propre « Annuler » qui la reprend ;
 * - la limite de l'heure a laissé des éléments de côté pendant un geste : dit une fois, avec leur nombre ;
 * - il a préparé un message : un bouton l'ouvre dans « Communications » (D-707) ;
 * - l'annulation d'un geste a dû laisser ce qui avait changé depuis.
 */
import { useEffect, useRef } from 'react';
import type { ChangeNotice } from '../../../core/contracts/entities';
import { FLOW_CAP } from '../../../core/domain/flows';
import type { Route } from '../../shell/navigation';
import { call, onAppEvent } from '../../api/client';
import { plural } from '../../components/text';
import type { ToastApi } from '../../components/toast';
import { isRepeatClaimed, publishStatusReached } from '../projects/status-repeat/status-events';
import type { StatusUndoInfo } from '../projects/status-repeat/status-repeat-run';
import { advanceStatus, undoStatus } from '../projects/status-repeat/status-repeat-screen';

/** Un geste en lot envoie plusieurs avis : une seule phrase pour tous. */
const GATHER_MS = 800;

export function afterFlows(tell: () => ToastApi, open: (route: Route) => void = () => undefined): { hear(notices: readonly ChangeNotice[]): void; stop(): void } {
  /** Tâches suivantes créées ici, pour les reprendre si le geste est annulé. */
  const made = new Map<string, Promise<StatusUndoInfo | null>>();
  const capped = new Map<string, Set<string>>();
  const messages = new Map<string, Set<string>>();
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  /** Dit une fois, quand les avis cessent d'arriver. */
  const gather = (into: Map<string, Set<string>>, what: string, projectId: string, id: string, say: () => Promise<void>) => {
    into.set(projectId, (into.get(projectId) ?? new Set()).add(id));
    clearTimeout(timers.get(what));
    timers.set(what, setTimeout(() => void say(), GATHER_MS));
  };
  const nameOf = (projectId: string) => call('projects.get', { id: projectId }).then((r) => r.project.name, () => null);

  const finished = async (projectId: string, itemId: string): Promise<StatusUndoInfo | null> => {
    if (isRepeatClaimed(itemId)) {
      // Sa fiche est ouverte : elle crée la suivante et le montre à sa place.
      const { state } = await call('items.get', { id: itemId });
      publishStatusReached({ projectId, itemId, state });
      return null;
    }
    const { method } = await call('projects.get', { id: projectId });
    const note = await advanceStatus({ projectId, def: method.definition }, itemId, () => true);
    if (!note) return null;
    const { undo } = note;
    tell().info(note.text, undo ? { actions: [{ label: 'Annuler la suivante', run: () => { made.delete(itemId); void undoStatus(projectId, undo).then((t) => tell().info(t)); } }] } : undefined);
    return undo;
  };
  const reopened = async (projectId: string, itemId: string) => {
    const undo = await made.get(itemId);
    made.delete(itemId);
    if (undo) tell().info(await undoStatus(projectId, undo));
  };
  const sayCapped = async () => {
    const all = [...capped];
    capped.clear();
    for (const [projectId, ids] of all) {
      const name = await nameOf(projectId);
      tell().error(`Les automatismes${name === null ? '' : ` de « ${name} »`} ont atteint leur limite`, [
        `${FLOW_CAP} passages par heure au plus : ${plural(ids.size, 'élément n’a pas été traité', 'éléments n’ont pas été traités')}.`,
        'Changez-les à la main, ou refaites le geste dans une heure.',
      ]);
    }
  };

  const sayMessages = async () => {
    const all = [...messages];
    messages.clear();
    for (const [projectId, ids] of all) {
      const name = await nameOf(projectId);
      const where = name === null ? '' : ` dans « ${name} »`;
      tell().info(ids.size === 1 ? `Un message est prêt${where}. Relisez-le avant de l’envoyer.` : `${ids.size} messages sont prêts${where}. Relisez-les avant de les envoyer.`, {
        actions: [{ label: 'Ouvrir', run: () => open({ kind: 'project', projectId, tab: 'tab:communications', anchor: [...ids].at(-1)! }) }],
      });
    }
  };

  return {
    hear: (notices) => {
      for (const { action, projectId, entityId } of notices) {
        if (!projectId) continue;
        // Un élément supprimé entre-temps, un projet fermé : rien à mener, le geste de la personne est déjà fait.
        if (action === 'flows.finished') made.set(entityId, finished(projectId, entityId).catch(() => null));
        else if (action === 'flows.reopened') void reopened(projectId, entityId).catch(() => undefined);
        else if (action === 'flows.capped') gather(capped, action, projectId, entityId, sayCapped);
        else if (action === 'flows.message') gather(messages, action, projectId, entityId, sayMessages);
      }
      if (notices.some((n) => n.action === 'flows.kept')) tell().info('Un automatisme avait agi avec ce geste. Une partie de ce qu’il a fait reste, parce qu’elle a changé depuis.');
    },
    stop: () => timers.forEach((t) => clearTimeout(t)),
  };
}

export function useAfterFlows(toast: ToastApi, open: (route: Route) => void): void {
  // Les notifications changent d'objet à chaque message : la dernière, sans relancer l'effet.
  const latest = useRef({ toast, open });
  latest.current = { toast, open };
  useEffect(() => {
    const after = afterFlows(() => latest.current.toast, (route) => latest.current.open(route));
    const off = onAppEvent('data.changed', after.hear);
    return () => {
      off();
      after.stop();
    };
  }, []);
}
