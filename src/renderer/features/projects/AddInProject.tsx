/**
 * « + Action » et « + Réunion » des pages communes à tous les projets (D-1514) : le projet se choisit, le dernier ouvert d'avance, puis sa
 * fenêtre d'ajout s'ouvre. Un seul projet possible : elle s'ouvre tout de suite. Rien n'est écrit ici.
 */
import { useId, useState } from 'react';
import type { ProjectSummary } from '../../../core/contracts/entities';
import type { TeamRubric } from '../../../core/team/profiles';
import { projectWritable } from '../../../core/domain/project-writable';
import { call, toApiError } from '../../api/client';
import { refusalText } from '../../api/refusal';
import { useToast } from '../../components/toast';
import { Button, FormField, Modal } from '../../components/ui';
import { requestPlanning } from '../../shell/menu/meeting-request';
import { useNavigation, type Route } from '../../shell/navigation';
import { askAddItem, type CurrentProjectNav } from './current-project-nav';
import { navOf } from './recent-projects';

export type AddKind = 'task' | 'meeting';

const KINDS: Readonly<Record<AddKind, { button: string; title: string; missing: string; rubric: TeamRubric }>> = {
  task: { button: '+ Action', title: 'Ajouter une action', missing: 'Ce projet n’a pas de liste d’actions. Choisissez-en un autre.', rubric: 'taches' },
  meeting: { button: '+ Réunion', title: 'Planifier une réunion', missing: 'Ce projet n’a pas de rubrique « Réunions ». Choisissez-en un autre.', rubric: 'reunions' },
};

/** Où s'ouvre l'ajout dans ce projet ; `null` quand sa méthode ne le prévoit pas. */
export function addPlaceOf(kind: AddKind, nav: Pick<CurrentProjectNav, 'groups' | 'projectId'>): { route: Route; typeKey: string | null } | null {
  const tabs = nav.groups.flatMap((g) => g.tabs);
  const to = (tab: string): Route => ({ kind: 'project', projectId: nav.projectId, tab });
  if (kind === 'meeting') return tabs.some((t) => t.key === 'tab:meetings') ? { route: to('tab:meetings'), typeKey: null } : null;
  const list = tabs.find((t) => t.work?.view === 'list') ?? tabs.find((t) => t.work);
  return list?.work ? { route: to(list.key), typeKey: list.work.typeKey } : null;
}

/** Projets où l'on peut ajouter, les derniers ouverts d'abord. */
export function addTargets(kind: AddKind, projects: readonly ProjectSummary[], recent: readonly string[]): ProjectSummary[] {
  const rank = (p: ProjectSummary) => (recent.includes(p.id) ? recent.indexOf(p.id) : recent.length);
  return projects.filter((p) => !p.deletedAt && projectWritable(p, KINDS[kind].rubric)).sort((a, b) => rank(a) - rank(b) || a.name.localeCompare(b.name, 'fr'));
}

export function AddInProject({ kind }: { kind: AddKind }) {
  const words = KINDS[kind];
  const id = useId();
  const toast = useToast();
  const { navigate } = useNavigation();
  const [targets, setTargets] = useState<ProjectSummary[] | null>(null);
  const [chosen, setChosen] = useState('');
  const [error, setError] = useState<string>();
  const [busy, setBusy] = useState(false);

  /** `false` : le projet choisi ne le permet pas, le choix reste à faire. */
  const go = async (projectId: string): Promise<boolean> => {
    const nav = await navOf(projectId);
    const place = nav && addPlaceOf(kind, nav);
    if (!place) return false;
    setTargets(null);
    if (kind === 'meeting') requestPlanning(projectId);
    navigate(place.route);
    if (place.typeKey) askAddItem(projectId, place.typeKey);
    return true;
  };
  const run = async (what: () => Promise<void>) => {
    if (busy) return;
    setBusy(true);
    try {
      await what();
    } catch (e) {
      toast.error('La fenêtre d’ajout ne s’ouvre pas', [refusalText(toApiError(e))]);
    } finally {
      setBusy(false);
    }
  };
  const start = () =>
    run(async () => {
      const [prefs, projects] = await Promise.all([call('ui.getPreferences', undefined).catch(() => null), call('projects.list', { status: ['active'] })]);
      const entry = prefs?.entries.find((e) => e.scope === 'projects');
      const found = addTargets(kind, projects, entry?.scope === 'projects' ? entry.data.recent : []);
      if (found.length === 1 && (await go(found[0]!.id))) return;
      setError(undefined);
      setChosen(found[0]?.id ?? '');
      setTargets(found);
    });
  const confirm = () => run(async () => setError((await go(chosen)) ? undefined : words.missing));

  return (
    <>
      <Button variant="primary" data-shortcut="new" aria-keyshortcuts="Control+N" disabled={busy && !targets} onClick={() => void start()}>
        {words.button}
      </Button>
      {targets && (
        <Modal
          title={words.title}
          onClose={() => setTargets(null)}
          footer={
            <>
              <Button onClick={() => setTargets(null)}>Annuler</Button>
              <Button variant="primary" type="submit" form={`${id}-form`} disabled={busy || !chosen}>
                Continuer
              </Button>
            </>
          }
        >
          {targets.length === 0 ? (
            <p>Aucun projet actif où vous pouvez ajouter. Créez un projet dans « Projets ».</p>
          ) : (
            <form
              id={`${id}-form`}
              onSubmit={(e) => {
                e.preventDefault();
                void confirm();
              }}
            >
              <FormField label="Dans quel projet ?" htmlFor={`${id}-project`} error={error}>
                <select
                  id={`${id}-project`}
                  data-autofocus
                  value={chosen}
                  onChange={(e) => {
                    setChosen(e.target.value);
                    setError(undefined);
                  }}
                >
                  {targets.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </FormField>
            </form>
          )}
        </Modal>
      )}
    </>
  );
}
