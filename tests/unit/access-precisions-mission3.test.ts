/**
 * Précisions d'accès de la mission 3 de K (point 6 ; RC-03) : `documents.exportView` (L-7) et `packs.*` (G, demande 5),
 * méthode par méthode (aucun total : une méthode ajoutée ailleurs ne fait rien échouer). Propositions (P36-1, P36-2).
 */
import { describe, expect, it } from 'vitest';
import { API_MODULE_PARAMS } from '../../src/core/contracts/api';
import { buildRules, resolveTarget, type TargetLookup } from '../../src/core/access';
import type { FieldValues } from '../../src/core/contracts/entities';

const RULES = buildRules(API_MODULE_PARAMS);

describe('précisions de la mission 3', () => {
  it('nature, portée, sources, statut', () => {
    const expected: Record<string, [string, string, boolean, string[] | undefined]> = {
      'documents.exportView': ['read', 'project', false, undefined],
      'packs.list': ['read', 'workspace', true, undefined],
      'packs.get': ['read', 'workspace', true, undefined],
      'packs.resolveTemplates': ['read', 'workspace', true, undefined],
      'packs.read': ['read', 'workspace', true, ['path']],
      'packs.create': ['write', 'workspace', false, undefined],
      'packs.import': ['write', 'workspace', false, ['path']],
      'packs.export': ['read', 'workspace', false, undefined],
      // M, mission 3 (M-6 (1), M-7 (2)) :
      'recordings.setAutoRetention': ['admin', 'workspace', false, undefined],
      'recordings.startCapture': ['write', 'item', false, undefined],
      'recordings.appendCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.pauseCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.resumeCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.stopCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.abortCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.recoverCapture': ['write', 'moduleEntity', false, undefined],
      'recordings.captures': ['read', 'item', false, undefined],
      // N, mission 3 (N-8) : panneaux d'extension, portée du projet du panneau ou de l'espace.
      'extensions.panels': ['read', 'optionalProject', false, undefined],
      'extensions.panelAction': ['write', 'optionalProject', false, undefined],
      // L (vague 7, L-9) et R (R-6) : vérifiées quand les méthodes sont dans l'assemblage.
      'documents.converterStatus': ['read', 'workspace', true, undefined],
      'documents.exportPdf': ['read', 'item', false, undefined],
      'documents.previewFile': ['read', 'item', false, undefined],
      'documents.previewPdf': ['read', 'item', false, undefined],
      // O (vague 7, O-1) : point lancé sur ce poste.
      'hosting.localStatus': ['read', 'workspace', true, undefined],
      'hosting.createLocal': ['admin', 'workspace', false, undefined],
      'hosting.startLocal': ['admin', 'workspace', false, undefined],
      'hosting.stopLocal': ['admin', 'workspace', false, undefined],
      'hosting.renewBootstrapToken': ['admin', 'workspace', false, undefined],
      'hosting.forgetLocal': ['admin', 'workspace', false, undefined],
      'hosting.backupPoint': ['admin', 'workspace', false, undefined],
      'hosting.restorePoint': ['admin', 'workspace', false, ['path']],
      // K, mission 3 (revue M3-K-5) : inscription permise au titulaire d'un jeton de compte.
      'sync.register': ['write', 'workspace', false, undefined],
    };
    for (const [method, [nature, target, anyScope, sources]] of Object.entries(expected)) {
      const r = RULES.get(method);
      if (!r) continue; // méthode absente de l'assemblage : rien à vérifier
      expect(r.status, method).toBe(method === 'sync.register' ? 'always' : 'precise');
      expect([r.nature, r.target.kind, !!r.anyScope, r.sources], method).toEqual([nature, target, anyScope, sources]);
    }
    expect(RULES.get('proposals.accept')?.target).toEqual({ kind: 'proposal', param: 'id' });
    expect(RULES.get('proposals.reject')?.target).toEqual({ kind: 'proposal', param: 'id' });
    expect(RULES.get('proposals.create')?.target).toMatchObject({ kind: 'firstOf', rules: [{ kind: 'item', param: 'itemId' }, { kind: 'newItem' }] });
  });
});

describe('K24 : cible d’une proposition (P36-2), niveau pur', () => {
  const lookup: TargetLookup = {
    item: (id) => (id === 'objet' ? { projectId: 'p1', typeKey: 'action', subject: { title: 'Objet', state: 'ouvert', fields: {} } } : null),
    isProject: (id) => id === 'p1',
    projectOfEntity: (id) => (id === 'prop-u' || id === 'prop-c' ? 'p1' : null),
    proposal: (id) =>
      id === 'prop-u'
        ? { projectId: 'p1', kind: 'update', targetItemId: 'objet', targetTypeKey: 'action', title: 'Nouveau titre', fields: {} as FieldValues }
        : id === 'prop-c'
          ? { projectId: 'p1', kind: 'create', targetItemId: null, targetTypeKey: 'decision', title: 'À créer', fields: { a: 'x' } as FieldValues }
          : null,
  };
  it('modification : l’objet visé (objet courant) ; création : l’objet à créer ; inconnue : comme une entité', () => {
    const rule = RULES.get('proposals.accept')!.target;
    expect(resolveTarget(rule, { id: 'prop-u' }, lookup)).toEqual({ projectId: 'p1', typeKey: 'action', objectId: 'objet', subject: { title: 'Objet', state: 'ouvert', fields: {} } });
    expect(resolveTarget(rule, { id: 'prop-c' }, lookup)).toEqual({ projectId: 'p1', typeKey: 'decision', subject: { title: 'À créer', state: null, fields: { a: 'x' } } });
    expect(resolveTarget(rule, { id: 'inconnue' }, lookup)).toMatchObject({ projectId: null, unresolved: 'inconnue' });
  });
});

describe('précisions préparées pour des méthodes pas encore dans l’assemblage (vague 7 : O-1, L-9, R-6)', () => {
  it('écrites au catalogue, sans rien casser si la méthode manque ; shell.chooseSaveTarget comme shell.chooseSaveFile', async () => {
    const { CAPABILITY_PRECISIONS } = await import('../../src/core/access/catalog');
    for (const m of ['hosting.localStatus', 'hosting.restorePoint', 'documents.converterStatus', 'documents.exportPdf', 'documents.previewFile', 'documents.previewPdf', 'shell.chooseSaveTarget']) {
      expect(CAPABILITY_PRECISIONS[m], m).toBeDefined();
    }
    expect(CAPABILITY_PRECISIONS['shell.chooseSaveTarget']).toMatchObject({ nature: CAPABILITY_PRECISIONS['shell.chooseSaveFile']!.nature, always: CAPABILITY_PRECISIONS['shell.chooseSaveFile']!.always });
    expect(CAPABILITY_PRECISIONS['documents.exportPdf']!.target).toEqual(CAPABILITY_PRECISIONS['documents.pathToOpen']!.target);
  });
});

describe('M-10 : précisions d’accès de la messagerie (choix prudent de la coordination)', () => {
  it('lecture pour les comptes et les traces d’envoi ; administration pour lire une boîte, proposer, envoyer, régler', () => {
    const expected: Record<string, [string, string]> = {
      'connectors.mailAccounts': ['read', 'optionalProject'],
      'connectors.mailSends': ['read', 'entity'],
      'connectors.mailCreate': ['admin', 'project'],
      'connectors.mailArchive': ['admin', 'entity'],
      'connectors.mailSetSecret': ['admin', 'entity'],
      'connectors.mailTest': ['admin', 'entity'],
      'connectors.mailMessages': ['admin', 'entity'],
      'connectors.mailPropose': ['admin', 'entity'],
      'connectors.mailPreviewSend': ['admin', 'entity'],
      'connectors.mailSend': ['admin', 'entity'],
    };
    for (const [method, [nature, target]] of Object.entries(expected)) {
      const r = RULES.get(method);
      expect(r, method).toBeDefined();
      expect([r!.status, r!.nature, r!.target.kind, !!r!.anyScope, !!r!.always], method).toEqual(['precise', nature, target, false, false]);
    }
    // Aucune méthode de messagerie laissée à la règle par défaut.
    expect([...RULES.values()].filter((r) => r.method.startsWith('connectors.mail') && r.status !== 'precise').map((r) => r.method)).toEqual([]);
  });
});
