/**
 * Chargement et gestes de la feuille de la semaine tous projets (BAO-4 étape 3, D-274) : monté **seulement** sur « Mon travail » par
 * `WeekAllProjectsPanel`. Semaine du jour local du poste ; la saisie en cours n'est gardée qu'ici, en mémoire de l'écran (aucun stockage
 * local d'une donnée personnelle) : changer de semaine, quitter « Mon travail » ou fermer l'application pose la question avant de la
 * perdre, comme la rubrique « Temps » d'un projet. État replié ou déplié non mémorisé.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { loadGenerations } from '../../api/load-generations';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { ErrorBanner } from '../../components/ui';
import type { ModulePanelContext } from '../types';
import { cellKey } from './model';
import { anyChange, draftsAfterSave, loadWeekAll, saveWeekAll, type Drafts, type SaveResult } from './week-all';
import { WeekAllView } from './WeekAllView';

export function WeekAllLoader({ openItem }: { openItem: ModulePanelContext['openItem'] }) {
  const ids = useId();
  const toast = useToast();
  const [weekOf, setWeekOf] = useState(() => toIsoDate(new Date()));
  const [open, setOpen] = useState(false);
  // La personne a déplié ou changé de semaine : le panneau reste affiché même si la semaine montrée n'a « rien à dire ».
  const [touched, setTouched] = useState(false);
  const [drafts, setDrafts] = useState<Drafts>(new Map());
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SaveResult[] | null>(null);
  // Un chargement dépassé (autre semaine, relecture) ou un écran quitté n'appelle plus rien.
  const generations = useRef(loadGenerations()).current;
  useEffect(() => () => generations.cancel(), [generations]);
  const q = useQuery(() => loadWeekAll(weekOf, generations.start()), [weekOf], undefined, { everyMs: 500 });
  usePeopleChanged(q.reload);
  // Temps tapés et pas encore enregistrés, panneau replié compris ; une case remise comme avant n'en est pas une.
  useDirtyGuard(q.data ? anyChange(q.data.projects, drafts) : drafts.size > 0);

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
        // Changer de semaine abandonne la saisie non enregistrée, qui vaut pour les jours affichés : la personne le confirme.
        afterLeaveGuards(() => {
          setDrafts(new Map());
          setReport(null);
          setTouched(true);
          setWeekOf(day);
        })
      }
      onType={(projectId, itemId, day, text) =>
        setDrafts((prev) => {
          const next = new Map(prev);
          const draft = new Map(prev.get(projectId) ?? []);
          draft.set(cellKey(itemId, day), text);
          next.set(projectId, draft);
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
