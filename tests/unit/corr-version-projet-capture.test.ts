/**
 * CORR-VERSION-PROJET, étape 2 (répartiteur seul) : la branche « même méthode, ajout seul de clés absentes » de
 * `declareJournal`. `projects.create` peut compléter ses paramètres journalisés par `methodVersion` et par rien d'autre ;
 * toute autre modification (clé hors liste fermée, valeur remplacée ou retirée, y compris imbriquée) est refusée, comme
 * la double déclaration, la déclaration après écriture, pendant un rejeu, depuis un appel imbriqué ou hors d'un appel.
 * Modèle : `dispatcher-journaliser-sous.test.ts`.
 */
import { describe, expect, it } from 'vitest';
import { ApiDispatcher } from '../../src/backend/api/dispatcher';
import type { ReplayRequest } from '../../src/backend/modules/types';
import { currentCall, journalUnder, type OperationState } from '../../src/backend/workspace/call-context';

const ID = '0192f3b0-0000-7000-8000-000000000001';
const base = (over: Record<string, unknown> = {}) => ({ name: 'Tableau récent', methodKey: 'builtin.board', ...over });

interface Ended {
  method: string;
  params: unknown;
  uncaptured: string | null;
}

/** Répartiteur dont le module `core` est déclaré ; `create` reçoit l'opération pour déclarer (puis écrire). */
function setup(create: (op: OperationState, params: Record<string, unknown>) => void, policy: { declared: string[] } = { declared: ['core'] }) {
  const d = new ApiDispatcher();
  d.setCapturePolicy({ declaredModules: policy.declared, uncaptured: [], external: [] });
  const ended: Ended[] = [];
  d.setOperationEnd((op) => ended.push({ method: op.method, params: op.params, uncaptured: op.uncaptured }));
  d.register(
    {
      'projects.create': (p: Record<string, unknown>) => {
        const op = currentCall()!.operation!;
        create(op, p);
        op.transactions += 1; // l'écriture vient après la déclaration ; la fin d'appel n'est signalée que si l'appel a écrit
        return null;
      },
      'projects.get': () => null,
    } as never,
    { module: 'core' },
  );
  return { d, ended };
}

/** Message de l'erreur levée par `fn`, ou `null`. */
const refusal = (fn: () => void): string | null => {
  try {
    fn();
    return null;
  } catch (e) {
    return (e as Error).message;
  }
};

describe('même méthode : ajout seul de methodVersion', () => {
  it('l’ajout de methodVersion est journalisé (méthode inchangée, capturable, autres clés identiques)', async () => {
    const { d, ended } = setup((_op, p) => journalUnder('projects.create', { ...p, methodVersion: '1.2.0' }));
    expect((await d.invoke('projects.create', base())).ok).toBe(true);
    expect(ended).toHaveLength(1);
    expect(ended[0]).toEqual({ method: 'projects.create', params: base({ methodVersion: '1.2.0' }), uncaptured: null });
  });

  it('les clés données par l’appelant (champs imbriqués compris) sont reprises à l’identique', async () => {
    const fields = { notes: 'texte', liste: ['a', 'b'], vide: null, nombre: 3 };
    const { d, ended } = setup((_op, p) => journalUnder('projects.create', { ...p, methodVersion: '1.0.0' }));
    expect((await d.invoke('projects.create', base({ fields, code: 'T-1', description: 'Une description' }))).ok).toBe(true);
    expect(ended[0]!.params).toEqual(base({ fields, code: 'T-1', description: 'Une description', methodVersion: '1.0.0' }));
  });

  it('sans déclaration, les paramètres journalisés sont ceux de l’appel (comportement inchangé)', async () => {
    const { d, ended } = setup(() => undefined);
    expect((await d.invoke('projects.create', base())).ok).toBe(true);
    expect(ended[0]).toEqual({ method: 'projects.create', params: base(), uncaptured: null });
  });
});

describe('même méthode : tout le reste est refusé', () => {
  const attempts: Array<[string, Record<string, unknown>, (p: Record<string, unknown>) => unknown]> = [
    ['une clé hors de la liste fermée (description) est refusée', base(), (p) => ({ ...p, description: 'ajoutée' })],
    ['l’ajout de code est refusé', base(), (p) => ({ ...p, code: 'FORGE-1' })],
    ['l’ajout de fields est refusé', base(), (p) => ({ ...p, fields: { notes: 'forgé' } })],
    ['l’ajout d’un identifiant de projet est refusé', base(), (p) => ({ ...p, projectId: ID })],
    ['une clé inconnue du schéma est refusée', base(), (p) => ({ ...p, methodVersion: '1.2.0', autre: 1 })],
    ['une version qui ne passe pas le schéma (trop longue) est refusée', base(), (p) => ({ ...p, methodVersion: 'x'.repeat(33) })],
    ['une version vide est refusée', base(), (p) => ({ ...p, methodVersion: '' })],
    ['remplacer le nom est refusé', base(), (p) => ({ ...p, name: 'Autre nom', methodVersion: '1.2.0' })],
    ['remplacer la clé de méthode est refusé', base(), (p) => ({ ...p, methodKey: 'builtin.simple', methodVersion: '1.2.0' })],
    ['retirer une clé donnée (description) est refusé', base({ description: 'donnée' }), (p) => ({ name: p.name, methodKey: p.methodKey, methodVersion: '1.2.0' })],
    ['retirer le code donné est refusé', base({ code: 'T-1' }), (p) => ({ name: p.name, methodKey: p.methodKey, methodVersion: '1.2.0' })],
    ['modifier une valeur imbriquée de fields est refusé', base({ fields: { notes: 'a', liste: ['x', 'y'] } }), (p) => ({ ...p, fields: { notes: 'a', liste: ['x', 'z'] }, methodVersion: '1.2.0' })],
    ['retirer une clé imbriquée de fields est refusé', base({ fields: { notes: 'a', autre: 'b' } }), (p) => ({ ...p, fields: { notes: 'a' }, methodVersion: '1.2.0' })],
    ['ajouter une clé imbriquée à fields est refusé', base({ fields: { notes: 'a' } }), (p) => ({ ...p, fields: { notes: 'a', glisse: 'b' }, methodVersion: '1.2.0' })],
    ['changer le type d’une valeur imbriquée est refusé', base({ fields: { nombre: 3 } }), (p) => ({ ...p, fields: { nombre: '3' }, methodVersion: '1.2.0' })],
  ];
  for (const [title, original, change] of attempts) {
    it(title, async () => {
      let message: string | null = null;
      const { d, ended } = setup((_op, p) => {
        message = refusal(() => journalUnder('projects.create', change(p)));
      });
      expect((await d.invoke('projects.create', original)).ok).toBe(true);
      expect(message, 'la déclaration doit lever une erreur').not.toBeNull();
      expect(ended[0]!.params, 'les paramètres journalisés restent ceux de l’appel').toEqual(original);
    });
  }

  it('une méthode sans entrée dans la liste fermée garde le refus « autre méthode » (même méthode refusée)', async () => {
    let message: string | null = null;
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['core'], uncaptured: [], external: [] });
    d.register(
      {
        'projects.update': () => {
          message = refusal(() => journalUnder('projects.update', { id: ID, rev: 1, name: 'x', description: 'ajoutée' }));
          currentCall()!.operation!.transactions += 1;
          return null;
        },
      } as never,
      { module: 'core' },
    );
    await d.invoke('projects.update', { id: ID, rev: 1, name: 'x' });
    expect(message).toMatch(/autre méthode du même module/);
  });

  it('la garde « autre méthode » existante est intacte : une méthode du même module différente reste acceptée, un autre module refusé', async () => {
    let other: string | null = 'non appelé';
    let cross: string | null = 'non appelé';
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['core'], uncaptured: [], external: [] });
    d.register(
      {
        'projects.create': () => {
          other = refusal(() => journalUnder('projects.update', { id: ID, rev: 1, name: 'x' }));
          currentCall()!.operation!.transactions += 1;
          return null;
        },
        'projects.update': () => null,
      } as never,
      { module: 'core' },
    );
    d.register({ 'items.create': () => null } as never, { module: 'items' });
    d.register(
      {
        'projects.get': () => {
          cross = refusal(() => journalUnder('items.create', { projectId: ID, typeKey: 'action', title: 'x' }));
          return null;
        },
      } as never,
      { module: 'core2' },
    );
    await d.invoke('projects.create', base());
    await d.invoke('projects.get', { id: ID });
    expect(other).toBeNull();
    expect(cross).toMatch(/même module/);
  });
});

describe('même méthode : mêmes garde-fous que « journaliser sous »', () => {
  it('une seconde déclaration est refusée, la première reste', async () => {
    let second: string | null = null;
    const { d, ended } = setup((_op, p) => {
      journalUnder('projects.create', { ...p, methodVersion: '1.2.0' });
      second = refusal(() => journalUnder('projects.create', { ...p, methodVersion: '1.0.0' }));
    });
    await d.invoke('projects.create', base());
    expect(second).not.toBeNull();
    expect(ended[0]!.params).toEqual(base({ methodVersion: '1.2.0' }));
  });

  it('après une écriture (transaction validée), la déclaration est refusée', async () => {
    let message: string | null = null;
    const { d, ended } = setup((op, p) => {
      op.transactions = 1;
      message = refusal(() => journalUnder('projects.create', { ...p, methodVersion: '1.2.0' }));
    });
    await d.invoke('projects.create', base());
    expect(message).toMatch(/avant la première écriture/);
    expect(ended[0]!.params).toEqual(base());
  });

  it('pendant un rejeu, la déclaration est refusée', async () => {
    let message: string | null = null;
    const { d } = setup((_op, p) => {
      message = refusal(() => journalUnder('projects.create', { ...p, methodVersion: '1.2.0' }));
    });
    const replay: ReplayRequest = { id: 'op-1', method: 'projects.create', params: base(), createdIds: [], accountId: 'c1', accountName: 'Camille' } as ReplayRequest;
    expect((await d.replay(replay)).ok).toBe(true);
    expect(message).toMatch(/rejeu/);
  });

  it('depuis un appel imbriqué, la déclaration est refusée', async () => {
    let message: string | null = null;
    const d = new ApiDispatcher();
    d.setCapturePolicy({ declaredModules: ['core'], uncaptured: [], external: [] });
    d.register(
      {
        'projects.create': async () => {
          await d.invoke('projects.get', { id: ID });
          return null;
        },
        'projects.get': () => {
          message = refusal(() => journalUnder('projects.create', base({ methodVersion: '1.2.0' })));
          return null;
        },
      } as never,
      { module: 'core' },
    );
    await d.invoke('projects.create', base());
    expect(message).not.toBeNull();
  });

  it('hors d’un appel d’API, la déclaration est refusée', () => {
    expect(refusal(() => journalUnder('projects.create', base({ methodVersion: '1.2.0' })))).not.toBeNull();
  });

  it('une méthode non capturable (module non déclaré) : opération non captée, déclaration sans effet, rien n’est ouvert', async () => {
    let message: string | null = 'non appelé';
    const { d, ended } = setup(
      (_op, p) => {
        message = refusal(() => journalUnder('projects.create', { ...p, methodVersion: '1.2.0' }));
      },
      { declared: [] },
    );
    expect((await d.invoke('projects.create', base())).ok).toBe(true);
    expect(message).toBeNull();
    expect(ended[0]).toEqual({ method: 'projects.create', params: base(), uncaptured: 'undeclared' });
  });
});
