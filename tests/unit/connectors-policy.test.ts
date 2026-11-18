/**
 * Chantier M — politique d'écriture d'une connexion (RC-01, RC-04 ; `src/core/connectors/policy.ts`) : ce qui peut
 * s'appliquer sans confirmation, et les opérations sensibles toujours renvoyées à la confirmation. Catalogue des
 * connecteurs : un connecteur non testé n'est jamais choisi.
 */
import { describe, expect, it } from 'vitest';
import { plural } from '../../src/core/domain/text';
import { CONNECTOR_CATALOG, CONNECTOR_SENSITIVE_ORDER, connectorActivatable, connectorStatusLabel, policyVerdict, sensitiveOperationsOf } from '../../src/core/connectors';
import { MINIMUM_SENSITIVE_OPERATION_CATEGORIES, SENSITIVE_OPERATION_CATEGORY_IDS } from '../../src/core/contracts/sensitive-operations';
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
    expect(policyVerdict(toProject, { ...policy, toProject: false }, ctx).reasons[0]).toMatch(/ligne modifierait le projet/);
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
      if (c.status !== 'designed') expect(c.evidence).toMatch(/^tests\/integration\/(connectors|conn-)/);
      expect(c.status).not.toBe('verified');
    }
    expect(connectorStatusLabel({ status: 'simulated', transport: 'file' })).toBe('testé (tests automatisés du dépôt)');
    expect(connectorStatusLabel({ status: 'simulated', transport: 'network' })).toBe('testé sur serveur simulé');
    expect(connectorActivatable('inconnu')).toBe(false);
  });
});

/**
 * Mission 3, point 5 (D3-4) : adoption de la liste commune des opérations sensibles. Le comportement de
 * `policyVerdict` est comparé à l'implémentation d'avant l'adoption (copiée ici, figée) sur toutes les combinaisons.
 */
function legacyPolicyVerdict(a: ReturnType<typeof analysis>, p: Parameters<typeof policyVerdict>[1], opts: { network: boolean; scopeCurrent: boolean }) {
  const reasons: string[] = [];
  if (p.mode !== 'policy') return { allowed: false, reasons: ['Aucune politique d’application : chaque synchronisation est confirmée après analyse.'] };
  if (a.problems.length) return { allowed: false, reasons: a.problems };
  if (!opts.scopeCurrent) reasons.push('Le périmètre de la connexion (fichier, type, correspondances ou serveur) a changé depuis la politique : reconfirmez la politique ou confirmez cette synchronisation.');
  if (a.first) reasons.push(opts.network ? 'Première synchronisation : premier envoi de données hors du poste, à confirmer.' : 'Première synchronisation : premier rapprochement du fichier et des objets, à confirmer.');
  if (a.counts.conflicts > 0) reasons.push(`${plural(a.counts.conflicts, 'conflit', 'conflits')} : une valeur modifiée des deux côtés n’est jamais écrasée sans votre choix.`);
  if (a.decisionsTaken > 0) reasons.push(`${plural(a.decisionsTaken, 'décision arrive', 'décisions arrivent')} dans un état terminé : confirmation distincte nécessaire.`);
  const removals = a.rows.filter((r) => r.status === 'remove' || (r.decision !== null && ['delete_item', 'remove_row', 'unlink'].includes(r.decision)));
  if (removals.length) reasons.push(`${plural(removals.length, 'suppression ou retrait', 'suppressions ou retraits')} : à confirmer.`);
  const toProject = a.rows.filter((r) => r.status === 'update' && r.changes.some((c) => c.direction === 'to_project')).length;
  const creations = a.rows.filter((r) => r.status === 'create' && r.kind === 'new_in_file').length;
  const toFile = a.counts.toFile;
  if (!p.toProject && (toProject > 0 || creations > 0)) reasons.push(`${plural(toProject + creations, 'ligne modifierait', 'lignes modifieraient')} le projet : la politique ne l’autorise pas.`);
  if (p.toProject && !p.createItems && creations > 0) reasons.push(`${plural(creations, 'création d’objet', 'créations d’objet')} : la politique ne ${creations > 1 ? 'les autorise' : 'l’autorise'} pas.`);
  if (!p.toFile && toFile > 0) reasons.push(`${plural(toFile, 'ligne réécrirait', 'lignes réécriraient')} le fichier : la politique ne l’autorise pas.`);
  if (!reasons.length && a.nothingToDo) return { allowed: false, reasons: ['Rien à synchroniser.'] };
  return { allowed: reasons.length === 0, reasons };
}

describe('liste commune des opérations sensibles (D3-4) : adoption par les connecteurs', () => {
  it('toutes les catégories de la liste commune ont une correspondance, dans l’ordre d’affichage', () => {
    expect([...CONNECTOR_SENSITIVE_ORDER].sort()).toEqual([...SENSITIVE_OPERATION_CATEGORY_IDS].sort());
    expect(MINIMUM_SENSITIVE_OPERATION_CATEGORIES.every((c) => CONNECTOR_SENSITIVE_ORDER.includes(c))).toBe(true);
  });

  it('équivalence de policyVerdict avant et après l’adoption, sur toutes les combinaisons', () => {
    const rowSets = [
      [],
      [row({ status: 'remove' })],
      [row({ decision: 'delete_item' })],
      [row({ decision: 'unlink' }), row({ decision: 'set_state' as never })],
      [row({ status: 'update', changes: [change('to_project')] })],
      [row({ status: 'create', kind: 'new_in_file' })],
      [row({ status: 'create', kind: 'new_in_file' }), row({ status: 'remove' }), row({ status: 'update', changes: [change('to_file')] })],
    ];
    const policies = [{ mode: 'confirm' as const }, ...[true, false].flatMap((toProject) => [true, false].flatMap((toFile) => [true, false].map((createItems) => ({ mode: 'policy' as const, toProject, toFile, createItems }))))];
    let n = 0;
    for (const rows of rowSets)
      for (const first of [false, true])
        for (const conflicts of [0, 2])
          for (const decisionsTaken of [0, 1])
            for (const toFile of [0, 3])
              for (const problems of [[], ['Fichier illisible.']])
                for (const nothingToDo of [false, true])
                  for (const p of policies)
                    for (const network of [false, true])
                      for (const scopeCurrent of [false, true]) {
                        const a = analysis({ rows, first, counts: { ...counts, conflicts, toFile }, decisionsTaken, problems, nothingToDo });
                        const o = { network, scopeCurrent };
                        expect(policyVerdict(a, p, o)).toEqual(legacyPolicyVerdict(a, p, o));
                        n++;
                      }
    expect(n).toBe(7 * 2 * 2 * 2 * 2 * 2 * 2 * 9 * 2 * 2);
  });

  it('catégories rendues par sensitiveOperationsOf (identifiants de la liste commune)', () => {
    const a = analysis({ first: true, counts: { ...counts, conflicts: 1 }, decisionsTaken: 1, rows: [row({ status: 'remove' })] });
    expect(sensitiveOperationsOf(a, { network: true, scopeCurrent: false }).map((x) => x.category)).toEqual(['scope_changed', 'first_synchronisation', 'overwrite_both_sides', 'terminal_state_decision', 'deletion']);
    expect(sensitiveOperationsOf(analysis({}), ctx)).toEqual([]);
  });
});

/**
 * Tranche CF-E1a (fiche `connecteurs-familles` v11, §2.11 R3 c, R3 d, R3 h, g et R9 b) : un rapprochement par référence ou
 * une création d'une référence de forme Project OS ne s'appliquent jamais par politique ; une création qui réécrirait un
 * identifiant non vide non plus ; quand rien n'est écrit, la raison compte les lignes signalées ou en erreur, sans les
 * citer. Les champs `replacingCreations` et `writes` du contexte sont facultatifs : absents, la règle d'avant (essai
 * d'équivalence ci-dessus, inchangé).
 */
describe('politique et rapprochement sûr (CF-E1a)', () => {
  const create = (o: Partial<ConnectorSyncRow> = {}) => row({ id: 'line:3', kind: 'new_in_file', line: 3, itemId: null, ref: null, status: 'create', decision: 'create', allowed: ['create', 'skip'], ...o });
  const open = { mode: 'policy' as const, toProject: true, toFile: true, createItems: true };
  const local = { network: false, scopeCurrent: true };

  it('Pol : un rapprochement par référence choisi hors première synchronisation est sensible ; « à revoir » ne l’est pas', () => {
    const linked = row({ kind: 'matched', line: 3, decision: 'link', allowed: ['keep', 'link'], changes: [change('to_project')] });
    const v = policyVerdict(analysis({ rows: [linked] }), open, local);
    expect(v).toEqual({ allowed: false, reasons: ['1 ligne sans lien reliée à un objet par sa référence : premier rapprochement, à confirmer.'] });
    expect(sensitiveOperationsOf(analysis({ rows: [linked] }), local).map((x) => x.category)).toEqual(['first_synchronisation']);
    const kept = row({ kind: 'matched', line: 3, status: 'signal', decision: 'keep', allowed: ['keep', 'link'] });
    expect(policyVerdict(analysis({ rows: [kept, row({ changes: [change('to_project')] })] }), open, local)).toEqual({ allowed: true, reasons: [] });
  });

  it('Pol7 : filet de R3 d ; lignes signalées comptées sans être citées ; « Rien à synchroniser. » sans ligne signalée', () => {
    const chosen = policyVerdict(analysis({ rows: [create({ allowed: ['keep', 'create'] })] }), open, { ...local, writes: 1 });
    expect(chosen).toEqual({ allowed: false, reasons: ['1 création pour une référence inconnue ici, de la forme des références Project OS : à confirmer.'] });
    const pending = policyVerdict(
      analysis({ nothingToDo: true, rows: [create({ status: 'signal', decision: 'keep', allowed: ['keep', 'create'] }), row({ id: 'item:b', kind: 'matched', line: 4, status: 'signal', decision: 'keep', allowed: ['keep', 'link'] })] }),
      open,
      { ...local, writes: 0 },
    );
    expect(pending).toEqual({ allowed: false, reasons: ['Rien n’est écrit : 2 lignes signalées ou en erreur attendent votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.'] });
    expect(pending.reasons.join(' ')).not.toMatch(/ligne \d/);
    expect(policyVerdict(analysis({ nothingToDo: true }), open, { ...local, writes: 0 })).toEqual({ allowed: false, reasons: ['Rien à synchroniser.'] });
    expect(policyVerdict(analysis({ rows: [create()] }), open, { ...local, writes: 1 })).toEqual({ allowed: true, reasons: [] });
  });

  it('Pol8 (R3 h) : une création à identifiant non vide remplacé est « à confirmer » ; une création à cellule vide est permise', () => {
    expect(policyVerdict(analysis({ rows: [create()] }), open, { ...local, replacingCreations: 1, writes: 1 })).toEqual({
      allowed: false,
      reasons: ['1 création avec un identifiant d’un autre outil ou d’une autre méthode, qui serait remplacé dans le fichier : à confirmer.'],
    });
    expect(policyVerdict(analysis({ rows: [create()] }), open, { ...local, replacingCreations: 0, writes: 1 })).toEqual({ allowed: true, reasons: [] });
    expect(policyVerdict(analysis({ rows: [create()] }), open, local)).toEqual({ allowed: true, reasons: [] });
  });

  it('Pol9 : `writes` décide de « rien n’est écrit » (une ligne en erreur rend `nothingToDo` faux) ; champ absent : règle d’avant', () => {
    const failed = row({ id: 'line:4', kind: 'new_in_file', line: 4, itemId: null, ref: null, status: 'error', errors: ['…'] });
    expect(policyVerdict(analysis({ rows: [failed] }), open, { ...local, writes: 0 })).toEqual({
      allowed: false,
      reasons: ['Rien n’est écrit : 1 ligne signalée ou en erreur attend votre choix ou une correction du fichier. Ouvrez « Analyser la synchronisation » pour choisir.'],
    });
    expect(policyVerdict(analysis({ rows: [failed, row({ changes: [change('to_project')] })] }), open, { ...local, writes: 1 })).toEqual({ allowed: true, reasons: [] });
    for (const nothingToDo of [false, true]) {
      const a = analysis({ nothingToDo, rows: [failed] });
      expect(policyVerdict(a, open, local)).toEqual(legacyPolicyVerdict(a, open, local));
    }
  });
});
