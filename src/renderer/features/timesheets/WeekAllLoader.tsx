/**
 * Chargement et gestes de la feuille de la semaine tous projets (BAO-4 étape 3, D-274) : monté **seulement** sur « Mon travail » par
 * `WeekAllProjectsPanel`. Semaine du jour local du poste ; la saisie en cours n'est gardée qu'ici, en mémoire de l'écran (aucun stockage
 * local d'une donnée personnelle) : changer de semaine, quitter « Mon travail » ou fermer l'application pose la question avant de la
 * perdre, comme la rubrique « Temps » d'un projet. État replié ou déplié non mémorisé.
 */
import { useCallback, useEffect, useId, useRef, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import type { TimesheetWeek } from '../../../core/contracts/api/timesheets';
import { onAppEvent } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadGenerations } from '../../api/load-generations';
import { ProjectCache } from '../../api/project-cache';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { ErrorBanner } from '../../components/ui';
import type { ModulePanelContext } from '../types';
import { draftsAfterSave, loadWeekAll, saveWeekAll, type Drafts, type SaveResult } from './week-all';
import { WeekAllView } from './WeekAllView';

export function WeekAllLoader({ openItem }: { openItem: ModulePanelContext['openItem'] }) {
  const ids = useId();
  const toast = useToast();
  const [weekOf, setWeekOf] = useState(() => toIsoDate(new Date()));
  const [open, setOpen] = useState(false);
  // La personne a déplié ou changé de semaine : le panneau reste affiché même si la semaine montrée n'a « rien à dire ».
  const [touched, setTouched] = useState(false);
  const [drafts, setDrafts] = useState<Drafts>(new Map());
  // Temps tapés et pas encore enregistrés, panneau replié compris : quitter, changer de semaine ou verrouiller l'espace demande.
  useDirtyGuard(drafts.size > 0);
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SaveResult[] | null>(null);
  // Un chargement dépassé (autre semaine, relecture) ou un écran quitté n'appelle plus rien.
  const generations = useRef(loadGenerations()).current;
  useEffect(() => () => generations.cancel(), [generations]);
  // Inscrit avant `useQuery` : un changement périme ce qui était gardé, puis la relecture part (D-621).
  const [cache] = useState(() => new ProjectCache<TimesheetWeek>());
  useEffect(() => onAppEvent('data.changed', (notices) => cache.changed(notices)), [cache]);
  const q = useQuery(() => loadWeekAll(weekOf, generations.start(), cache), [weekOf], undefined, { everyMs: 500 });
  const { reload } = q;
  const rereadAll = useCallback(() => {
    cache.forgetAll();
    reload();
  }, [cache, reload]);
  usePeopleChanged(rereadAll);

  // Panneau jamais ouvert : l'échec va à l'encart de la page.
  if (q.failed) return touched ? <ErrorBanner error={q.error} title="Impossible de lire vos temps de la semaine." /> : null;
  const data = q.data;
  if (!data) return null;

  const save = async () => {
    setBusy(true);
    try {
      const results = await saveWeekAll(data, drafts);
      setDrafts((d) => draftsAfterSave(d, results));
      setReport(results);
      const saved = results.filter((r) => r.ok).length;
      const failed = results.length - saved;
      if (failed === 0) toast.success(saved > 1 ? `Temps de la semaine enregistrés dans ${saved} projets` : 'Temps de la semaine enregistrés');
      else toast.error(`${failed > 1 ? `${failed} projets n’ont pas été enregistrés` : 'Un projet n’a pas été enregistré'} : le détail est dit sous la grille.`);
      q.reload();
    } finally {
      setBusy(false);
    }
  };

  return (
    <WeekAllView
      ids={ids}
      data={data}
      drafts={drafts}
      open={open}
      sticky={touched}
      busy={busy}
      report={report}
      onToggle={() => {
        setOpen((v) => !v);
        setTouched(true);
      }}
      onWeek={(day) =>
        // La saisie vaut pour les jours affichés : changer de semaine l'abandonne, après confirmation.
        afterLeaveGuards(() => {
          setDrafts(new Map());
          setReport(null);
          setTouched(true);
          setWeekOf(day);
        })
      }
      onDraft={(projectId, draft) =>
        setDrafts((prev) => {
          const next = new Map(prev);
          if (draft.size > 0) next.set(projectId, draft);
          else next.delete(projectId);
          return next;
        })
      }
      onSave={() => void save()}
      onCancel={() => {
        setDrafts(new Map());
        setReport(null);
      }}
      onOpenItem={openItem}
    />
  );
}
