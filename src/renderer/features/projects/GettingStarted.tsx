/**
 * « Commencez par » (R11, prolongé par D-1108) : les premiers pas d'un projet, avec les types de sa méthode. Chaque pas fait est coché ; le cadre
 * reste jusqu'au dernier, se ferme d'un clic, et ne se montre plus dans un projet déjà bien rempli.
 */
import { isEmpty } from '../../../core/domain/empty';
import { START_SCOPE } from '../../../core/ui/layout';
import { projectWritable } from '../../../core/domain/project-writable';
import { toApiError } from '../../api/client';
import { Sign } from '../../components/icons';
import { useToast } from '../../components/toast';
import { usePrefs, type Preferences } from '../../shell/menu/usePreferences';
import { projectTabs } from '../registry';
import type { ProjectContext } from '../types';

/** Au-delà, le projet vit : ses premiers pas n'ont plus rien à apprendre. */
export const FIRST_STEPS_ITEMS_MAX = 15;

export interface FirstStep {
  key: 'action' | 'meeting' | 'sheet';
  label: string;
  done: boolean;
  run: () => void;
}

const tabAvailable = (ctx: ProjectContext, key: string): boolean => projectTabs().some((t) => t.key === key && t.isAvailable(ctx));

/** Fiche décrite : une description, ou un long texte de la méthode (objectif, contexte…). Une date ou un nom ne suffit pas. */
const described = ({ project, method }: ProjectContext): boolean => !!project.description?.trim() || method.definition.projectFields.some((f) => f.type === 'longtext' && !isEmpty(project.fields?.[f.key]));

export function firstSteps(ctx: ProjectContext): FirstStep[] {
  const types = ctx.method.definition.objectTypes;
  const action = types.find((t) => t.traits.includes('action')) ?? types.find((t) => !t.traits.includes('meeting'));
  const meeting = types.find((t) => t.traits.includes('meeting'));
  const has = (test: (typeKey: string) => boolean) => ctx.items.some((i) => !i.deletedAt && test(i.typeKey));
  const isMeeting = (key: string) => types.some((t) => t.key === key && t.traits.includes('meeting'));
  const steps: FirstStep[] = [];
  if (action) steps.push({ key: 'action', label: `ajouter un élément « ${action.label} »`, done: has((k) => !isMeeting(k)), run: () => ctx.createItem(action.key) });
  if (meeting) steps.push({ key: 'meeting', label: 'planifier une réunion', done: has(isMeeting), run: () => (tabAvailable(ctx, 'meetings') ? ctx.showTab('meetings') : ctx.createItem(meeting.key)) });
  steps.push({ key: 'sheet', label: 'compléter la fiche du projet', done: described(ctx), run: () => ctx.showTab('sheet') });
  return steps;
}

export function GettingStarted({ ctx }: { ctx: ProjectContext }) {
  const prefs = usePrefs();
  // Copie partielle, projet clôturé : les gestes proposés écriraient.
  if (!projectWritable(ctx.project) || ctx.items.length > FIRST_STEPS_ITEMS_MAX) return null;
  const { start } = prefs ?? {};
  if (start && (start.example === ctx.project.id || start.hidden.includes(ctx.project.id))) return null;
  const steps = firstSteps(ctx);
  const done = steps.filter((s) => s.done).length;
  if (done === steps.length) return null;
  return (
    <section className="cockpit-start" aria-labelledby="cockpit-start-h" data-testid="cockpit-start">
      {/* UXE-24 : la création a souvent déjà fait un ou deux gestes ; ce qui reste vient en premier. */}
      <h2 id="cockpit-start-h">{done > 0 ? 'Il reste à' : 'Commencez par'}</h2>
      <ul>
        {[...steps.filter((s) => !s.done), ...steps.filter((s) => s.done)].map((s) => (
          <li key={s.key} className={s.done ? 'is-done' : undefined}>
            {s.done ? (
              <span className="small muted">
                <Sign kind="yes" /> <span className="sr-only">déjà fait : </span>
                {s.label}
              </span>
            ) : (
              <button type="button" className="link-button" onClick={s.run}>
                {s.label}
              </button>
            )}
          </li>
        ))}
      </ul>
      {prefs?.canSave && <HideSteps prefs={prefs} projectId={ctx.project.id} />}
    </section>
  );
}

function HideSteps({ prefs, projectId }: { prefs: Preferences; projectId: string }) {
  const toast = useToast();
  const { start } = prefs;
  const hide = () => {
    // Les plus anciens cèdent leur place : la liste reste bornée.
    prefs.save(START_SCOPE, { ...start, hidden: [...start.hidden, projectId].slice(-200) }).catch((e: unknown) => toast.error('Le cadre n’a pas pu être masqué', [toApiError(e).message]));
  };
  return (
    <button type="button" className="link-button small" onClick={hide}>
      Masquer
    </button>
  );
}
