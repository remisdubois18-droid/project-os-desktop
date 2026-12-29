/**
 * Déroulés : une étape de la personne qui approche s'annonce, à l'écran et sur le poste (D-832) ; un déroulé déplacé avec sa vague se dit, d'où que
 * le geste vienne (D-833). Montés une fois, avec le bouton « Rappels ».
 */
import { useEffect, useRef, useState } from 'react';
import { REMINDER_COUNT_MAX } from '../../../core/contracts/api/shell';
import { formatDateFr } from '../../../core/domain/dates';
import { clockIn } from '../../../core/meetings/order';
import type { MovedRunsheet } from '../../../core/runsheets/follow';
import { nextStepNotice, stepNoticeKey, stepsToTell, type UpcomingStep } from '../../../core/runsheets/upcoming';
import { call, onAppEvent } from '../../api/client';
import { stepHour, stepRoute, type RunsheetSteps } from '../../components/runsheet-steps';
import { useToast } from '../../components/toast';
import type { Route } from '../../shell/navigation';

const TICK_MS = 15_000;
/** Étapes déjà annoncées depuis le lancement : verrouiller puis rouvrir l'Espace de travail ne les annonce pas une seconde fois. */
const told = new Set<string>();

export const stepsToldText = (steps: readonly UpcomingStep[], today: string): string =>
  steps.length === 1 ? `Étape de déroulé bientôt : ${stepHour(steps[0]!, today)}, « ${steps[0]!.title} ».` : `${steps.length} étapes de déroulé à faire bientôt, dont « ${steps[0]!.title} ».`;

export function useStepNotices({ mine, today, known }: Pick<RunsheetSteps, 'mine' | 'today' | 'known'>, onOpen: (route: Route) => void): void {
  const toast = useToast();
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), TICK_MS);
    return () => clearInterval(timer);
  }, []);
  const open = useRef(onOpen);
  open.current = onOpen;
  useEffect(() => {
    const fresh = stepsToTell(mine, now).filter((s) => !told.has(stepNoticeKey(s)));
    if (fresh.length === 0) return;
    for (const s of fresh) told.add(stepNoticeKey(s));
    toast.info(stepsToldText(fresh, today), { actions: [{ label: 'Ouvrir', run: () => open.current(stepRoute(fresh[0]!)) }] });
    // Poste sans notification, ou interrupteur coupé : le message à l'écran suffit.
    call('shell.notifySteps', { count: Math.min(REMINDER_COUNT_MAX, fresh.length) }).catch(() => undefined);
  }, [mine, today, now, toast]);
  // Espace de travail verrouillé, l'écran ne peut plus prévenir : le poste garde l'heure de la prochaine annonce, rien d'autre.
  const next = nextStepNotice(mine.filter((s) => !told.has(stepNoticeKey(s))), now);
  useEffect(() => {
    if (known) call('shell.expectStep', { at: next }).catch(() => undefined);
  }, [known, next]);
}

const sheetRoute = (r: MovedRunsheet): Route => ({ kind: 'project', projectId: r.projectId, tab: 'tab:runsheets', anchor: r.id });

export function movedText(moved: readonly MovedRunsheet[]): string {
  if (moved.length > 1) return `${moved.length} déroulés déplacés avec leur vague.`;
  const { date, time } = clockIn(new Date(moved[0]!.startAt));
  return `Déroulé déplacé avec sa vague : « ${moved[0]!.title} », le ${formatDateFr(date)} à ${time}.`;
}

export function useMovedRunsheets(onOpen: (route: Route) => void): void {
  const toast = useToast();
  const now = useRef({ toast, onOpen });
  now.current = { toast, onOpen };
  useEffect(
    () =>
      onAppEvent('data.changed', (notices) => {
        // Déplacé par un collègue, le déroulé donne le même événement : seuls ceux d'ici sont rendus.
        if (!notices.some((n) => n.action === 'runsheet.moved')) return;
        call('runsheet.takeMoved', {}).then(
          (moved) => {
            if (moved.length > 0) now.current.toast.info(movedText(moved), { actions: [{ label: 'Voir', run: () => now.current.onOpen(sheetRoute(moved[0]!)) }] });
          },
          () => undefined,
        );
      }),
    [],
  );
}
