/**
 * Tableau de bord arrangé par la personne (D-698, D-699) : lecture de son choix, brouillon pendant la composition, enregistrement pour ce
 * projet ou pour tous ceux de la méthode. Le brouillon se voit tout de suite et ne s'écrit qu'à « Enregistrer ».
 */
import { useState } from 'react';
import type { BlockSize } from '../../../../core/contracts/block-size';
import { applyOverlay, ownChartId, type AppliedOverlay } from '../../../../core/ui/dashboard';
import { projectDashboardScope, uiScopeSchema, type DashboardOverlay } from '../../../../core/ui/layout';
import { closeForm } from '../../../components/close-form';
import { useDirtyGuard } from '../../../components/leave-guard';
import { useToast } from '../../../components/toast';
import { typingSource } from '../../../components/undo/typing-source';
import { tracked, trackChange, trackStep, type History, type Tracked, type UndoStep } from '../../../components/undo/undo-history';
import { usePrefs } from '../../../shell/menu/usePreferences';
import type { ProjectContext } from '../../types';

/** D'où vient l'arrangement montré : ce projet, tous ceux de la méthode, ou la méthode elle-même. */
export type LayoutOrigin = 'project' | 'method' | 'none';

export interface DashboardEdit {
  overlay: DashboardOverlay | null;
  origin: LayoutOrigin;
  /** Un arrangement commun aux projets de la méthode existe. */
  hasCommon: boolean;
  editing: boolean;
  canSave: boolean;
  cannotSaveReason: string | null;
  busy: boolean;
  start: (methodIds: readonly string[]) => void;
  change: (patch: (draft: DashboardOverlay) => DashboardOverlay) => void;
  /** « Annuler » et « Rétablir » pendant la composition (D-1109). */
  history: History<unknown> | null;
  step: (step: UndoStep) => void;
  cancel: () => void;
  save: () => Promise<boolean>;
  /** Absent si le nom interne de la méthode est trop long pour porter un choix commun. */
  saveForMethod: (() => Promise<boolean>) | null;
  revert: () => void;
  /** « Compris » : la méthode a changé, l'arrangement reste. */
  acknowledge: (methodIds: readonly string[]) => Promise<boolean>;
}

/** Brouillon de départ : ce que l'écran montre, dans l'ordre où il le montre. */
export function draftOf(ctx: ProjectContext, overlay: DashboardOverlay | null, methodIds: readonly string[], applied: AppliedOverlay = applyOverlay(methodIds, overlay, ctx.method.version)): DashboardOverlay {
  return {
    format: 'project-os/ui-dashboard',
    version: 1,
    methodKey: ctx.method.key,
    seenMethodVersion: ctx.method.version,
    order: [...applied.shown, ...applied.hidden],
    hidden: applied.hidden,
    known: [...methodIds],
    ...(overlay?.sizes ? { sizes: overlay.sizes } : {}),
    ...(overlay?.charts ? { charts: overlay.charts } : {}),
  };
}

/** Nouvel ordre des encarts montrés ; les encarts retirés restent derrière. */
export const withOrder = (d: DashboardOverlay, shown: readonly string[]): DashboardOverlay => ({ ...d, order: [...shown, ...d.hidden] });
export const withSize = (d: DashboardOverlay, id: string, size: BlockSize): DashboardOverlay => ({ ...d, sizes: { ...d.sizes, [id]: size } });
/** Un encart de la méthode retiré se retrouve dans « Ajouter un encart » ; un graphique de la personne part pour de bon. */
export function withoutCard(d: DashboardOverlay, id: string): DashboardOverlay {
  const order = d.order.filter((x) => x !== id);
  if (!d.charts?.some((c) => ownChartId(c.id) === id)) return { ...d, order: [...order, id], hidden: [...d.hidden, id] };
  const { [id]: _gone, ...sizes } = d.sizes ?? {};
  return { ...d, order, sizes, charts: d.charts.filter((c) => ownChartId(c.id) !== id) };
}
export const withCard = (d: DashboardOverlay, id: string): DashboardOverlay => {
  const hidden = d.hidden.filter((x) => x !== id);
  return { ...d, hidden, order: [...d.order.filter((x) => x !== id && !hidden.includes(x)), id, ...hidden] };
};

export function useDashboardEdit(ctx: ProjectContext): DashboardEdit | null {
  const prefs = usePrefs();
  const toast = useToast();
  const [draft, setDraft] = useState<({ base: DashboardOverlay } & Tracked<DashboardOverlay>) | null>(null);
  const [busy, setBusy] = useState(false);
  /** Ce qui vient d'être écrit, montré jusqu'à la relecture : l'ancien arrangement ne reparaît pas entre les deux. */
  const [written, setWritten] = useState<{ over: DashboardOverlay | null; now: DashboardOverlay | null } | null>(null);
  const own = projectDashboardScope(ctx.project.id);
  const common = `dashboard:${ctx.method.key}`;
  const dirty = draft !== null && JSON.stringify(draft.now) !== JSON.stringify(draft.base);

  const saved = prefs?.projectDashboard(ctx.project.id, ctx.method.key) ?? null;

  const attempt = async (work: () => Promise<unknown>, now: DashboardOverlay | null, done: string, failed: string): Promise<boolean> => {
    // Réglages pas encore lus : écrire effacerait un arrangement que personne n'a vu, même au verrouillage.
    if (!prefs?.canSave || busy) return false;
    setBusy(true);
    try {
      await work();
      toast.success(done);
      setWritten({ over: saved, now });
      setDraft(null);
      return true;
    } catch (e) {
      toast.error(failed, [String((e as Error).message)]);
      return false;
    } finally {
      setBusy(false);
    }
  };
  const NOT_SAVED = 'Impossible d’enregistrer le tableau de bord';
  const save = () => attempt(() => prefs!.save(own, draft!.now), draft!.now, 'Tableau de bord enregistré', NOT_SAVED);
  // Rangé à la souris : une copie des champs ne rendrait rien, le verrouillage enregistre donc le brouillon.
  useDirtyGuard(dirty, save, 'save');

  if (!prefs) return null;
  const origin: LayoutOrigin = prefs.hasOwnDashboard(ctx.project.id) ? 'project' : saved ? 'method' : 'none';
  const back = origin === 'project' ? own : common;
  const shown = written && written.over === saved ? written.now : saved;
  return {
    overlay: draft?.now ?? shown,
    origin,
    hasCommon: prefs.dashboard(ctx.method.key) !== null,
    editing: draft !== null,
    canSave: prefs.canSave,
    cannotSaveReason: prefs.cannotSaveReason,
    busy,
    start: (methodIds) => {
      const base = draftOf(ctx, shown, methodIds);
      setDraft({ base, ...tracked(base) });
    },
    // Pendant l'enregistrement, rien ne bouge : un geste de plus ne serait pas écrit.
    change: (patch) => {
      if (busy) return;
      const source = typingSource();
      const at = Date.now();
      setDraft((d) => d && { ...d, ...trackChange(d, patch(d.now), source, at) });
    },
    history: draft?.history ?? null,
    step: (step) => {
      if (!busy) setDraft((d) => d && { ...d, ...trackStep(d, step) });
    },
    cancel: () => closeForm(dirty, () => setDraft(null)),
    save,
    saveForMethod: uiScopeSchema.safeParse(common).success
      ? () =>
          attempt(
            async () => {
              await prefs.save(common, draft!.now);
              if (!prefs.hasOwnDashboard(ctx.project.id)) return;
              await prefs.reset(own).catch(() => {
                throw new Error('C’est enregistré pour vos autres projets. Ce projet garde encore son propre arrangement : recommencez.');
              });
            },
            draft!.now,
            'Tableau de bord enregistré pour vos projets de cette méthode. Un projet arrangé à part garde le sien.',
            NOT_SAVED,
          )
      : null,
    revert: () => closeForm(dirty, () => void attempt(() => prefs.reset(back), origin === 'project' ? prefs.dashboard(ctx.method.key) : null, 'Tableau de bord remis en place', 'Impossible de remettre le tableau de bord en place')),
    acknowledge: (methodIds) => {
      const now = { ...shown!, methodKey: ctx.method.key, seenMethodVersion: ctx.method.version, known: [...methodIds] };
      return attempt(() => prefs.save(back, now), now, 'C’est noté', NOT_SAVED);
    },
  };
}
