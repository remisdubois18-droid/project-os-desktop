/**
 * Variantes du planning (D-1050, UC-16) : essayer d'autres dates et d'autres dépendances sur tout le planning, comparer au projet, reprendre ce qui convient. Le
 * Gantt est le même ; seul l'endroit où il écrit change (`use-variant-desk.ts`).
 */
import { useState, type ReactNode } from 'react';
import { formatDateFr, toIsoDate } from '../../../../core/domain/dates';
import { leafPauses, withPauses } from '../../../../core/domain/task-pauses';
import { plannedFinish } from '../../../../core/domain/wbs-rollup';
import { EMPTY_VARIANT, STUDY_NAME_MAX, type VariantStudy } from '../../../../core/whatif/model';
import { LINK_KIND, variantChanges, withChanges, withoutChanges, type VariantChange } from '../../../../core/whatif/variant';
import { unheldAfterAdopt } from '../../../../core/whatif/variant-holds';
import { assigneeOf } from '../../../../core/reminders/compute';
import { call, toApiError, withBatch } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { ConfirmDialog } from '../../../components/confirm-dialog';
import { MenuButton } from '../../../components/Menu';
import { plural } from '../../../components/text';
import { useToast } from '../../../components/toast';
import { Button, FormField, Modal } from '../../../components/ui';
import type { ProjectContext } from '../../types';
import { rowDaysOf } from '../gantt/gantt-row-days';
import type { Atomic, GanttCall } from '../gantt/gantt-write';
import { loadDueDays } from './use-automations';
import { loadTeamCalendar } from './use-plan-days';
import { VARIANT_READONLY, type PlanDesk } from './variant-calls';
import { useVariantDesk } from './use-variant-desk';
import { adoptChanges, undoAdopted } from './variant-adopt';
import { gapText, VariantCompareDialog } from './VariantCompareDialog';
import './plan-variants.css';

export const VARIANTS = 'Variantes';

const realBatch = withBatch as unknown as Atomic<GanttCall>;
const messageOf = (e: unknown): string => {
  const err = toApiError(e);
  return err.reasons?.[0] ?? err.message;
};

export function useVariants(projectId: string, active: boolean) {
  return useQuery(
    async () => (active ? ((await call('study.list', { projectId, kind: 'variant' })) as VariantStudy[] | null) : null),
    [projectId, active],
    (n) => n.some((x) => x.projectId === projectId || x.projectId === null),
  );
}

/** Bouton « Variantes » : en ouvrir une, en créer une. */
export function VariantsMenu({ variants, current, canCreate, onOpen, onNew }: { variants: readonly VariantStudy[]; current: string | null; canCreate: boolean; onOpen: (id: string | null) => void; onNew: () => void }) {
  if (variants.length === 0 && !canCreate) return null;
  return (
    <MenuButton
      size="sm"
      floating
      label={VARIANTS}
      testId="plan-variants"
      entries={[
        ...(current ? [{ key: 'project', label: 'Revenir au planning du projet', onSelect: () => onOpen(null) }] : []),
        ...variants.filter((v) => v.id !== current).map((v) => ({ key: v.id, label: v.name, onSelect: () => onOpen(v.id) })),
        ...(canCreate ? [{ key: 'new', label: 'Nouvelle variante…', testId: 'plan-variant-new', separatorBefore: variants.length > 0, onSelect: onNew }] : []),
      ]}
    />
  );
}

export function VariantNameDialog({ title, initial, action, onSave, onClose }: { title: string; initial: string; action: string; onSave: (name: string) => Promise<void>; onClose: () => void }) {
  const [name, setName] = useState(initial);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const save = async () => {
    if (busy) return;
    if (!name.trim()) return setError('Donnez un nom à la variante.');
    setBusy(true);
    try {
      await onSave(name.trim());
      onClose();
    } catch (e) {
      setError(messageOf(e));
      setBusy(false);
    }
  };
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy} onClick={() => void save()} data-testid="variant-name-save">
            {action}
          </Button>
        </>
      }
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          void save();
        }}
      >
        <FormField label="Nom de la variante" htmlFor="variant-name">
          <input id="variant-name" value={name} maxLength={STUDY_NAME_MAX} autoComplete="off" data-autofocus onChange={(e) => setName(e.target.value)} />
        </FormField>
        <p className="small muted">Vous y essayez d’autres dates et d’autres dépendances. Le projet ne change pas tant que vous ne reprenez rien.</p>
        {error && (
          <p className="field-error" role="alert">
            {error}
          </p>
        )}
      </form>
    </Modal>
  );
}

export async function createVariant(projectId: string, name: string): Promise<string> {
  return (await call('study.create', { projectId, kind: 'variant', name, content: EMPTY_VARIANT })).id;
}

export interface VariantPlanningProps {
  study: VariantStudy;
  ctx: ProjectContext;
  /** Droit de changer la variante, puis raison qui empêche de reprendre dans le projet. */
  canManage: boolean;
  refusal: string | null;
  onClose: () => void;
  children: (ctx: ProjectContext, desk: PlanDesk) => ReactNode;
}

export function VariantPlanning({ study, ctx, canManage, refusal, onClose, children }: VariantPlanningProps) {
  const projectId = ctx.project.id;
  const def = ctx.method.definition;
  const toast = useToast();
  const { desk, content, items, edit } = useVariantDesk(study, ctx.items, def, canManage);
  const links = useQuery(() => call('links.list', { projectId, kind: LINK_KIND, includeIncoming: true }), [projectId], (n) => n.some((x) => x.projectId === projectId || x.projectId === null));
  const [tool, setTool] = useState<'compare' | 'rename' | 'remove' | null>(null);
  const comparing = tool === 'compare';
  const days = useQuery(
    async () => (comparing ? { team: await loadTeamCalendar(projectId), of: await loadDueDays(toIsoDate(new Date()), projectId) } : null),
    [projectId, comparing],
    (n) => n.some((x) => x.action.startsWith('workcal.')),
  );
  const unheldWith = (chosen: readonly VariantChange[]) => {
    const team = days.data?.team;
    if (!team || !links.data) return [];
    const pausesOf = leafPauses(ctx.items);
    return unheldAfterAdopt({ def, items: ctx.items, links: links.data, chosen, calendarOf: (item) => withPauses(rowDaysOf(assigneeOf(def, item), days.data!.of, team).calendar ?? team.calendar, pausesOf(item.id)) });
  };
  const changes = variantChanges(def, ctx.items, links.data ?? [], content);
  const ends = { from: plannedFinish(def, ctx.items), to: plannedFinish(def, items) };
  const itemOf = (id: string) => ctx.items.find((i) => i.id === id);
  const refOf = (id: string) => itemOf(id)?.ref ?? 'un élément d’un autre projet';

  const adopt = async (chosen: VariantChange[]): Promise<string | null> => {
    const r = await adoptChanges(realBatch, projectId, chosen, refOf);
    if (!r.ok) return r.why;
    setTool(null);
    // Repris : la variante n'a plus à les porter. Un échec ici ne se voit pas : ce qui est comme dans le projet n'est plus un écart.
    await edit((now) => withoutChanges(now, chosen)).catch(() => undefined);
    toast.success(`${plural(chosen.length, 'changement repris', 'changements repris')} dans le projet.`, {
      actions: [
        {
          label: 'Annuler',
          run: () =>
            void (async () => {
              const undone = await undoAdopted(realBatch, r.undos, refOf);
              if (!undone.ok) return toast.error('La reprise n’est pas annulée.', [undone.why]);
              try {
                await edit((now) => withChanges(now, chosen, undone.relinked));
              } catch (e) {
                return toast.error('Le projet est comme avant, mais la variante n’a pas retrouvé ces changements.', [messageOf(e)]);
              }
              toast.success('Reprise annulée : le projet est comme avant.');
            })(),
        },
      ],
    });
    return null;
  };

  return (
    <>
      <div className="variant-bar" role="region" aria-label={`Variante ${study.name}`} data-testid="variant-bar">
        <p>
          <strong>Variante « {study.name} ».</strong> {canManage ? 'Vos gestes ne changent pas le projet. Une fiche ouverte d’ici reste celle du projet.' : VARIANT_READONLY}{' '}
          <span data-testid="variant-summary">
            {changes.length === 0 ? 'Aucun changement pour l’instant.' : `${plural(changes.length, 'changement', 'changements')}.`}
            {ends.from && ends.to && changes.length > 0 ? ` Fin du planning : ${formatDateFr(ends.to)}, ${gapText(ends.from, ends.to)}.` : ''}
          </span>
        </p>
        <Button size="sm" variant="primary" disabled={!links.data} onClick={() => setTool('compare')} data-testid="variant-open-compare">
          Comparer et reprendre…
        </Button>
        {canManage && <Button size="sm" onClick={() => setTool('rename')}>Renommer…</Button>}
        {canManage && <Button size="sm" onClick={() => setTool('remove')} data-testid="variant-remove">Supprimer…</Button>}
        <Button size="sm" onClick={onClose} data-testid="variant-close">
          Revenir au projet
        </Button>
      </div>
      {children({ ...ctx, items }, desk)}
      {tool === 'compare' && <VariantCompareDialog name={study.name} changes={changes} ends={ends} itemOf={itemOf} unheldWith={unheldWith} refusal={refusal} onAdopt={adopt} onClose={() => setTool(null)} />}
      {tool === 'rename' && (
        <VariantNameDialog title="Renommer la variante" initial={study.name} action="Renommer" onSave={async (name) => void (await call('study.update', { id: study.id, rev: study.rev, name }))} onClose={() => setTool(null)} />
      )}
      {tool === 'remove' && (
        <ConfirmDialog
          request={{ title: 'Supprimer la variante ?', message: `« ${study.name} » et ses ${plural(changes.length, 'changement', 'changements')} seront effacés. Le projet ne change pas.`, confirmLabel: 'Supprimer la variante', cancelLabel: 'Garder' }}
          onCancel={() => setTool(null)}
          onConfirm={() =>
            void call('study.remove', { id: study.id }).then(onClose, (e: unknown) => {
              setTool(null);
              toast.error('La variante n’est pas supprimée.', [messageOf(e)]);
            })
          }
        />
      )}
    </>
  );
}
