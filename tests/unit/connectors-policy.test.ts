/**
 * Chantier M — politique d'écriture d'une connexion (RC-01, RC-04 ; `src/core/connectors/policy.ts`) : ce qui peut
 * s'appliquer sans confirmation, et les opérations sensibles toujours renvoyées à la confirmation. Catalogue des
 * connecteurs : un connecteur non testé n'est jamais choisi.
 */
import { describe, expect, it } from 'vitest';
import { CONNECTOR_CATALOG, connectorActivatable, connectorStatusLabel, policyVerdict } from '../../src/core/connectors';
import type { ConnectorAnalysis, ConnectorSyncRow } from '../../src/core/contracts/api/connectors';

const row = (o: Partial<ConnectorSyncRow>): ConnectorSyncRow => ({
  id: 'item:1',
  kind: 'linked',
  line: 2,
  itemId: '1',
  ref: 'A-1',
  title: 'A',
  status: 'update',
  changes: [],
  state: null,
  decision: null,
  allowed: [],
  errors: [],
  warnings: [],
  decisionTaken: false,
  ...o,
});
const counts = { toProject: 0, toFile: 0, unchanged: 0, conflicts: 0, unresolved: 0, errors: 0, signals: 0 };
const analysis = (o: Partial<ConnectorAnalysis>): Pick<ConnectorAnalysis, 'first' | 'rows' | 'counts' | 'decisionsTaken' | 'problems' | 'nothingToDo'> => ({
  first: false,
  rows: [],
  counts,
  decisionsTaken: 0,
  problems: [],
  nothingToDo: false,
  ...o,
});
const policy = { mode: 'policy' as const, toProject: true, toFile: true, createItems: false };
const ctx = { network: true, scopeCurrent: true };
const change = (direction: 'to_project' | 'to_file' | 'conflict') => ({ target: 'title', label: 'Titre', master: 'file' as const, base: null, project: '', file: '', result: '', direction, conflictId: null, resolution: null, note: null });

describe('politique d’écriture', () => {
  it('sans politique : rien sans confirmation', () => {
    expect(policyVerdict(analysis({}), { mode: 'confirm' }, ctx)).toMatchObject({ allowed: false, reasons: [expect.stringMatching(/Aucune politique/)] });
  });

  it('mise à jour ordinaire dans le périmètre : permise', () => {
    const a = analysis({ rows: [row({ changes: [change('to_project')] })], counts: { ...counts, toProject: 1, toFile: 1 } });
    expect(policyVerdict(a, policy, ctx)).toEqual({ allowed: true, reasons: [] });
  });

  it('opérations sensibles : première synchronisation, conflit, décision terminée, suppression, périmètre modifié', () => {
    expect(policyVerdict(analysis({ first: true }), policy, ctx).reasons[0]).toMatch(/premier envoi de données hors du poste/);
    expect(policyVerdict(analysis({ first: true }), policy, { ...ctx, network: false }).reasons[0]).toMatch(/premier rapprochement/);
    expect(policyVerdict(analysis({ counts: { ...counts, conflicts: 1 } }), policy, ctx).reasons[0]).toMatch(/jamais écrasée/);
    expect(policyVerdict(analysis({ decisionsTaken: 2 }), policy, ctx).reasons[0]).toMatch(/état terminé/);
    expect(policyVerdict(analysis({ rows: [row({ status: 'remove', decision: 'delete_item' })] }), policy, ctx).reasons[0]).toMatch(/suppression/);
    expect(policyVerdict(analysis({ rows: [row({ status: 'skip', decision: 'unlink' })] }), policy, ctx).reasons[0]).toMatch(/retrait/);
    expect(policyVerdict(analysis({}), policy, { ...ctx, scopeCurrent: false }).reasons[0]).toMatch(/périmètre/);
  });

  it('hors du périmètre accordé : sens et créations', () => {
    const creation = analysis({ rows: [row({ kind: 'new_in_file', status: 'create', itemId: null })] });
    expect(policyVerdict(creation, policy, ctx).reasons[0]).toMatch(/création/);
    expect(policyVerdict(creation, { ...policy, createItems: true }, ctx).allowed).toBe(true);
    const toProject = analysis({ rows: [row({ changes: [change('to_project')] })] });
    expect(policyVerdict(toProject, { ...policy, toProject: false }, ctx).reasons[0]).toMatch(/modifieraient le projet/);
    expect(policyVerdict(analysis({ counts: { ...counts, toFile: 3 } }), { ...policy, toFile: false }, ctx).reasons[0]).toMatch(/réécriraient le fichier/);
  });

  it('problème bloquant rendu tel quel ; rien à faire', () => {
    expect(policyVerdict(analysis({ problems: ['Serveur injoignable'] }), policy, ctx)).toEqual({ allowed: false, reasons: ['Serveur injoignable'] });
    expect(policyVerdict(analysis({ nothingToDo: true }), policy, ctx)).toEqual({ allowed: false, reasons: ['Rien à synchroniser.'] });
  });
});

describe('catalogue des connecteurs', () => {
  it('familles du catalogue initial présentes ; seuls les connecteurs testés sont choisis ; chaque état testé cite son test', () => {
    const families = new Set(CONNECTOR_CATALOG.map((c) => c.family));
    for (const f of ['Messagerie', 'Agendas', 'Fichiers', 'Connaissance', 'Gestion de projet', 'Développement']) expect(families.has(f as never)).toBe(true);
    for (const c of CONNECTOR_CATALOG) {
      expect(connectorActivatable(c.id)).toBe(c.status !== 'designed');
      if (c.status !== 'designed') expect(c.evidence).toMatch(/^tests\/integration\/connectors/);
      expect(c.status).not.toBe('verified');
    }
    expect(connectorStatusLabel({ status: 'simulated', transport: 'file' })).toBe('testé (tests automatisés du dépôt)');
    expect(connectorStatusLabel({ status: 'simulated', transport: 'network' })).toBe('testé sur serveur simulé');
    expect(connectorActivatable('inconnu')).toBe(false);
  });
});
