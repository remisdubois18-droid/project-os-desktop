/**
 * SM-11 — Répartiteur seul : `methods.createDraft` peut compléter ses paramètres journalisés par `methodUid` et par rien d'autre
 * (passage D-173, `JOURNAL_ADDABLE_KEYS`). Modèle : `corr-version-projet-capture.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import { currentCall, journalUnder, type OperationState } from '../../src/backend/workspace/call-context';

const UID = '0192f3b0-0000-7000-8000-0000000000aa';
const base = (over: Record<string, unknown> = {}) => ({ name: 'Ma méthode', ...over });

function setup(run: (op: OperationState, params: Record<string, unknown>) => void) {
  const d = new ApiDispatcher();
  d.setCapturePolicy({ declaredModules: ['core'], uncaptured: [], external: [] });
  const ended: Array<{ method: string; params: unknown }> = [];
  d.setOperationEnd((op) => ended.push({ method: op.method, params: op.params }));
  d.register(
    {
      'methods.createDraft': (p: Record<string, unknown>) => {
        const op = currentCall()!.operation!;
        run(op, p);
        op.transactions += 1;
        return null;
      },
      'methods.updateDraft': (p: Record<string, unknown>) => {
        const op = currentCall()!.operation!;
        run(op, p);
        op.transactions += 1;
        return null;
      },
      'projects.create': (p: Record<string, unknown>) => {
        const op = currentCall()!.operation!;
        run(op, p);
        op.transactions += 1;
        return null;
      },
    } as never,
    { module: 'core' },
  );
  return { d, ended };
}
const refusal = (fn: () => void): string | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

describe('même méthode : ajout seul de methodUid', () => {
  it('methods.createDraft complète ses paramètres journalisés par methodUid', async () => {
    const { d, ended } = setup((_op, p) => journalUnder('methods.createDraft', { ...p, methodUid: UID }));
    expect((await d.invoke('methods.createDraft', base())).ok).toBe(true);
    expect(ended[0]).toEqual({ method: 'methods.createDraft', params: base({ methodUid: UID }) });
  });

  it('refuse toute autre clé ajoutée', async () => {
    let message: string | null = null;
    const { d } = setup((_op, p) => {
      message = refusal(() => journalUnder('methods.createDraft', { ...p, methodUid: UID, appliesTo: 'x' }));
    });
    await d.invoke('methods.createDraft', base());
    expect(message).toMatch(/clés prévues/);
  });

  it('refuse une valeur changée ou retirée', async () => {
    const out: Array<string | null> = [];
    const { d } = setup((_op, p) => {
      out.push(refusal(() => journalUnder('methods.createDraft', { ...p, name: 'Autre', methodUid: UID })));
      out.push(refusal(() => journalUnder('methods.createDraft', { methodUid: UID })));
    });
    await d.invoke('methods.createDraft', base());
    expect(out.every((m) => m !== null && /clés prévues/.test(m))).toBe(true);
  });

  it('projects.create garde methodVersion seule', async () => {
    let message: string | null = null;
    const { d } = setup((_op, p) => {
      // `code` est valide pour le schéma de projects.create : seul la liste fermée peut le refuser (methodUid, lui, serait refusé par le schéma strict).
      message = refusal(() => journalUnder('projects.create', { ...p, code: 'CODE-1' }));
    });
    await d.invoke('projects.create', { name: 'P', methodKey: 'builtin.board' });
    expect(message).toMatch(/clés prévues/);
  });

  it('une autre méthode sans entrée garde le refus « autre méthode »', async () => {
    let message: string | null = null;
    const { d } = setup((_op, p) => {
      message = refusal(() => journalUnder('methods.updateDraft', { ...p, methodUid: UID }));
    });
    await d.invoke('methods.updateDraft', { key: 'a', version: '1.0.0', definition: {} });
    expect(message).toMatch(/autre méthode du même module/);
  });
});
