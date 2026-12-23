/**
 * Chargement et gestes de la feuille de la semaine tous projets (BAO-4 étape 3, D-274) : monté **seulement** sur « Mon travail » par
 * `WeekAllProjectsPanel`. Semaine du jour local du poste ; la saisie en cours n'est gardée qu'ici, en mémoire de l'écran — elle est
 * perdue en changeant de semaine, en quittant « Mon travail » ou en fermant
 * l'application (aucun stockage local d'une donnée personnelle). État replié ou déplié non mémorisé.
 */
import { useEffect, useId, useRef, useState } from 'react';
import { toIsoDate } from '../../../core/domain/dates';
import { useQuery } from '../../api/hooks';
import { loadGenerations } from '../../api/load-generations';
import { usePeopleChanged } from '../../components/people-context';
import { useToast } from '../../components/toast';
import { useLockGuard } from '../../components/leave-guard';
import { ErrorBanner } from '../../components/ui';
import type { ModulePanelContext } from '../types';
import { cellKey } from './model';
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
  // Verrouillage de l'espace (FDP-04) : temps tapés et pas encore enregistrés, panneau replié compris.
  useLockGuard(drafts.size > 0, 'copy');
  const [busy, setBusy] = useState(false);
  const [report, setReport] = useState<SaveResult[] | null>(null);
  // Un chargement dépassé (autre semaine, relecture) ou un écran quitté n'appelle plus rien.
  const generations = useRef(loadGenerations()).current;
  useEffect(() => () => generations.cancel(), [generations]);
  const q = useQuery(() => loadWeekAll(weekOf, generations.start()), [weekOf], undefined, { everyMs: 500 });
  usePeopleChanged(q.reload);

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
      onWeek={(day) => {
        // Changer de semaine abandonne la saisie non enregistrée (dit à l'écran) : elle vaut pour les jours affichés.
        setDrafts(new Map());
        setReport(null);
        setTouched(true);
        setWeekOf(day);
      }}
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
