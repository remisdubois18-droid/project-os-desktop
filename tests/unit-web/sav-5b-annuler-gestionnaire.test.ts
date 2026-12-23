/**
 * SAV-5b, T-C r1 (réserve 3 du moment C) — « Annuler » de la confirmation n'envoie aucun `backup.scheduleSet` : l'essai
 * actionne les **vrais gestionnaires de la carte** (`ScheduleCard` : « Enregistrer la programmation », puis « Annuler » ou
 * l'accord de la fenêtre qu'elle affiche), pas un `onCancel` simulé. Sans jsdom : la carte est appelée comme une fonction,
 * avec un petit état de crochets (`useState` par ordre d'appel, effets relevés sans être joués) ; les appels au noyau sont relevés.
 */
import { isValidElement, type ReactElement, type ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { ScheduleView } from '../../src/core/contracts/api/backup';

const H = vi.hoisted(() => ({ slots: [] as unknown[], i: 0, data: null as unknown, calls: [] as string[], beforeInput: [] as (() => void)[] }));

vi.mock('react', async (importOriginal) => {
  const real = await importOriginal<typeof import('react')>();
  const useState = (init: unknown) => {
    const k = H.i++;
    if (!(k in H.slots)) H.slots[k] = typeof init === 'function' ? (init as () => unknown)() : init;
    const setter = (v: unknown) => {
      H.slots[k] = typeof v === 'function' ? (v as (p: unknown) => unknown)(H.slots[k]) : v;
    };
    return [H.slots[k], setter];
  };
  return { ...real, useState, useEffect: () => undefined, useLayoutEffect: (fn: () => void) => void H.beforeInput.push(fn) };
});
vi.mock('../../src/renderer/api/hooks', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/api/hooks')>()),
  useQuery: () => ({ data: H.data, error: null, loading: false, reload: () => undefined }),
}));
vi.mock('../../src/renderer/components/toast', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../src/renderer/components/toast')>()),
  useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }),
}));
vi.mock('../../src/renderer/api/client', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../src/renderer/api/client')>();
  const record = async (method: string) => {
    H.calls.push(method);
    return {};
  };
  return { ...real, call: record };
});

const { ScheduleCard, KeepLoweringConfirm } = await import('../../src/renderer/features/backup/BackupPage');

type Props = { id?: string; onClick?: () => void; onChange?: (e: unknown) => void; onCancel?: () => void; onConfirm?: () => void; children?: ReactNode; footer?: ReactNode; lowering?: unknown };
type El = ReactElement<Props>;

/** Éléments d'un arbre (sans rendre les composants enfants). */
function elements(node: ReactNode, out: El[] = []): El[] {
  if (Array.isArray(node)) node.forEach((n) => elements(n, out));
  else if (isValidElement<Props>(node)) {
    out.push(node);
    elements(node.props.footer, out);
    elements(node.props.children, out);
  }
  return out;
}
const text = (e: El) => [e.props.children].flat().filter((x) => typeof x === 'string').join('');

/** Une passe de rendu de la carte (crochets rejoués dans le même ordre). */
function render(): El[] {
  H.i = 0;
  H.beforeInput = [];
  return elements(ScheduleCard({ busy: false, onRunning: () => undefined }) as ReactNode);
}
const byId = (els: El[], id: string) => els.find((e) => e.props.id === id)!;
const saveButton = (els: El[]) => els.find((e) => text(e) === 'Enregistrer la programmation')!;
const confirmWindow = (els: El[]) => els.find((e) => e.type === KeepLoweringConfirm);
const flush = () => new Promise((r) => setTimeout(r, 0));

const view = (keep: number | null, trackedCount?: number): ScheduleView => ({
  status: 'ready',
  statusMessage: null,
  settings: { destination: '/media/cle', rhythm: { kind: 'daily', time: '12:00' }, keep, configuredAt: '2026-12-01T10:00:00.000Z' },
  passwordSet: true,
  vault: 'usable',
  nextSlotAt: null,
  due: false,
  lastSuccessAt: null,
  lastAttemptAt: null,
  lastError: null,
  failureStreak: 0,
  lastFileName: null,
  ...(trackedCount === undefined ? {} : { trackedCount }),
  automatic: true,
  synced: null,
  localAlternative: null,
});

/** La personne choisit « garder `n` » dans le formulaire, puis clique « Enregistrer la programmation ». */
function lowerTo(n: number): El[] {
  let els = render();
  byId(els, 'backup-schedule-dir').props.onChange!({ target: { value: '/media/cle' } });
  const radios = els.filter((e) => e.type === 'input' && (e.props as { type?: string }).type === 'radio');
  radios[1]!.props.onChange!({});
  els.find((e) => (e.props as { 'aria-label'?: string })['aria-label'] === 'Nombre de sauvegardes programmées à garder')!.props.onChange!({ target: { value: String(n) } });
  els = render();
  saveButton(els).props.onClick!();
  return render();
}

beforeEach(() => {
  H.slots = [];
  H.calls = [];
});

describe('vrais gestionnaires de la carte (ScheduleCard)', () => {
  it('baisser N puis « Annuler » : la fenêtre se ferme, aucun scheduleSet n’est envoyé', async () => {
    H.data = view(null, 5);
    const els = lowerTo(2);
    const win = confirmWindow(els);
    expect(win).toBeDefined();
    expect(H.calls).toEqual([]);
    win!.props.onCancel!();
    await flush();
    expect(confirmWindow(render())).toBeUndefined();
    expect(H.calls).toEqual([]);
  });

  it('destination absente (nombre inconnu) : confirmation quand même, sans nombre ; « Annuler » n’envoie rien', async () => {
    H.data = view(5);
    const win = confirmWindow(lowerTo(2));
    expect(win?.props.lowering).toMatchObject({ from: 5, to: 2, tracked: null, toDelete: null });
    win!.props.onCancel!();
    await flush();
    expect(H.calls).toEqual([]);
  });

  it('l’accord ferme la fenêtre et envoie un seul scheduleSet', async () => {
    H.data = view(null, 5);
    confirmWindow(lowerTo(2))!.props.onConfirm!();
    await flush();
    expect(confirmWindow(render())).toBeUndefined();
    expect(H.calls).toEqual(['backup.scheduleSet']);
  });

  it('réglage pas encore lu : le formulaire attend, sinon la saisie serait effacée à l’arrivée du réglage', () => {
    const form = () => render().find((e) => (e.props as { className?: string }).className === 'backup-schedule-form')! as ReactElement<{ disabled?: boolean }>;
    H.data = undefined;
    expect(form().type).toBe('fieldset');
    expect(form().props.disabled).toBe(true);
    H.data = view(10, 0);
    expect(form().props.disabled).toBe(false);
  });

  it('réglage lu : les champs le reprennent avant de s’ouvrir à la saisie, jamais après elle', () => {
    H.data = view(3, 0);
    render();
    // Joués par React avant que la page ne reçoive un geste ; un `useEffect` n'y serait pas.
    H.beforeInput.forEach((fn) => fn());
    expect(byId(render(), 'backup-schedule-dir').props).toMatchObject({ value: '/media/cle' });
  });

  it('monter N : aucune fenêtre, envoi direct', async () => {
    H.data = view(2, 5);
    expect(confirmWindow(lowerTo(5))).toBeUndefined();
    await flush();
    expect(H.calls).toEqual(['backup.scheduleSet']);
  });
});
