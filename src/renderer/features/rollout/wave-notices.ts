/**
 * Une vague qui change de date ne déplace pas ses lignes : l'écran le dit, d'où que le geste vienne, et propose de les décaler d'autant (D-864).
 * Monté une fois, par la page de l'Espace de travail.
 */
import { useEffect, useRef } from 'react';
import type { MovedWave } from '../../../core/rollout/waves';
import { notSavedSentence, undoNotSavedSentence } from '../../api/atomic';
import { call, onAppEvent, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { plural } from '../../components/text';
import { useToast } from '../../components/toast';

export const wavesMovedText = (moved: readonly MovedWave[]): string => {
  const rows = moved.reduce((n, w) => n + w.rowIds.length, 0);
  return `${plural(rows, 'ligne garde ses dates', 'lignes gardent leurs dates')}, hors ${new Set(moved.map((w) => w.id)).size === 1 ? `de « ${moved[0]!.title} »` : 'de leur vague'}.`;
};

/** « Les décaler de 7 jours » ; plusieurs vagues : chacune du sien. */
export const shiftLabel = (moved: readonly MovedWave[]): string => {
  const days = new Set(moved.map((w) => w.days));
  const [n] = [...days];
  return days.size === 1 ? `${n! < 0 ? 'Avancer' : 'Reculer'} ces dates de ${plural(Math.abs(n!), 'jour', 'jours')}` : 'Décaler ces dates avec leur vague';
};

type Toast = ReturnType<typeof useToast>;

async function shift(toast: Toast, moved: readonly MovedWave[]): Promise<void> {
  const title = 'Aucune date n’a été décalée';
  try {
    // Chargé au clic : le démarrage n'attend pas l'écran du déploiement.
    const { shiftMovedWaves, shiftWords, undoShift } = await import('./shift-moved');
    const r = await shiftMovedWaves(moved);
    const left = [
      ...[...new Set(r.stale)].map((w) => `« ${w} » a encore changé de date : décalez ses lignes depuis « Déploiement ».`),
      ...(r.skipped.length > 0 ? [`${plural(r.skipped.length, 'ligne laissée de côté', 'lignes laissées de côté')} : ${r.skipped.slice(0, 3).map((s) => `${s.ref} (${s.why.replace(/\.$/, '')})`).join(', ')}${r.skipped.length > 3 ? '…' : '.'}`] : []),
    ];
    if (r.changed.length === 0) return void toast.error(title, left);
    const back = () =>
      void undoShift(r.undo).then(
        (u) => (u.restoredIds.length > 0 ? toast.success('C’est annulé.') : toast.error('Rien n’a été annulé', u.skipped.slice(0, 3).map((s) => `${s.ref} : ${s.why}`))),
        (e: unknown) => toast.error('Rien n’a été annulé', [undoNotSavedSentence(toApiError(e).message)]),
      );
    const same = new Set(moved.map((w) => w.days)).size === 1;
    const said = same ? shiftWords(moved[0]!.days, r.daysRead) : 'dates prévues décalées avec leur vague';
    toast.success([`${plural(r.changed.length, 'ligne', 'lignes')} : ${said}.`, ...left].join(' '), { actions: [{ label: 'Annuler', run: back }], about: r.changed.map((i) => i.id) });
  } catch (e) {
    const err = toApiError(e);
    toast.error(title, err.reasons.length > 0 ? err.reasons : [notSavedSentence(refusalText(err))]);
  }
}

export function useMovedWaves(): void {
  const toast = useToast();
  const now = useRef(toast);
  now.current = toast;
  useEffect(
    () =>
      onAppEvent('data.changed', (notices) => {
        if (!notices.some((n) => n.action === 'rollout.waveMoved')) return;
        call('rollout.takeMoved', {}).then(
          (moved) => {
            if (moved.length > 0) now.current.info(wavesMovedText(moved), { actions: [{ label: shiftLabel(moved), run: () => void shift(now.current, moved) }] });
          },
          () => undefined,
        );
      }),
    [],
  );
}
