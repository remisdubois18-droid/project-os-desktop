/**
 * D-870 à D-873 (audit du 2026-12-29) : la recette du Cycle en V et de la Méthode par phases, l'encart « En retard », deux rubriques qui ne
 * portent plus le même nom, et le suivi des livrables de l'achat et des travaux. Chaque version nouvelle ne change que ce qui est annoncé.
 */
import { describe, expect, it } from 'vitest';
import { withRecommendedCompliance } from '../../src/core/compliance/recommended';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { deliverableMove } from '../../src/core/deliverables/follow-up';
import { resolveDeliverablesConfig } from '../../src/core/deliverables/config';
import { diffMethods } from '../../src/core/domain/method-diff';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { evaluateRules } from '../../src/core/domain/rules';
import { compareSemver } from '../../src/core/domain/semver';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { METHOD_LIBRARY } from '../../src/core/methods/library';
import { resolveQualityConfig } from '../../src/core/quality/config';
import { traceabilityMatrix } from '../../src/core/quality/traceability';
import { PROJECT_SPACES } from '../../src/core/spaces/catalog';
import { changeLines } from '../../src/core/studio/diff';
import { newerSettings } from '../../src/core/studio/newer-settings';
import { item } from '../fixtures/bao14/items';

const ALL = [...METHOD_LIBRARY.map((e) => e.definition), ...BUILTIN_METHODS];
const find = (key: string, version: string): MethodDefinition => ALL.find((d) => d.key === key && d.version === version)!;
const LATEST = [...new Set(ALL.map((d) => d.key))].map((key) => ALL.filter((d) => d.key === key).sort((a, b) => compareSemver(a.version, b.version)).at(-1)!);
const type = (d: MethodDefinition, key: string) => d.objectTypes.find((t) => t.key === key)!;

const RETARDS = ['~ Tableau de bord : modification'];
const MARCHE = '~ Type d’élément « Marché ou contrat » modifié : contrôles modifiés';
const DATES = ['~ Type d’élément « Vague » modifié : contrôles modifiés', '~ Type d’élément « Session de formation » modifié : contrôles modifiés'];
/** [clé, version d'avant, version nouvelle, tout ce qui change]. */
const PAIRES: [string, string, string, string[]][] = [
  ['pret.cycle_v', '2.5.0', '2.6.0', ['~ Réglages des modules : modification']],
  ['pret.agile', '1.6.0', '1.7.0', RETARDS],
  ['pret.iterations_courtes', '2.6.0', '2.7.0', RETARDS],
  ['pret.agilepm', '1.5.0', '1.6.0', RETARDS],
  ['pret.services', '2.5.0', '2.6.0', RETARDS],
  ['pret.safe', '1.5.0', '1.6.0', ['~ Vue « Dépendances entre équipes » renommée (avant « Dépendances »)', ...RETARDS]],
  [
    'pret.achat_materiel',
    '1.0.0',
    '1.1.0',
    [
      MARCHE,
      '~ Champ « Demandeur » modifié (type d’élément « Demande de matériel ») : description modifiée',
      '+ Statut « Remise, à confirmer » ajouté (statuts de « Suivi des demandes de matériel »)',
      '~ Validation « Achat accepté » modifiée (étape « Demandes et budget ») : 1 prérequis modifié',
      '~ Transitions de « Suivi des demandes de matériel » : modification',
      '~ Réglages des modules : modification',
    ],
  ],
  [
    'pret.travaux',
    '1.0.0',
    '1.1.0',
    [
      MARCHE,
      '~ Type d’élément « Preuve » modifié : contrôles modifiés',
      '+ Champ « Qui réceptionne » ajouté (type d’élément « Lot de travaux »)',
      '+ Champ « À vérifier à la réception » ajouté (type d’élément « Lot de travaux »)',
      '~ Réglages des modules : modification',
    ],
  ],
  ['pret.deploiement', '1.0.0', '1.1.0', [MARCHE, ...DATES]],
  ['pret.accompagnement', '1.0.0', '1.1.0', DATES],
  [
    'builtin.phases',
    '1.16.0',
    '1.17.0',
    ['+ Type d’élément « Exigence » ajouté', '+ Champ « Exigence vérifiée » ajouté (type d’élément « Cas de test »)', '+ Statuts de « Suivi des exigences » : ajout', '~ Réglages des modules : modification'],
  ],
];

describe('D-870 à D-873 — versions nouvelles', () => {
  it.each(PAIRES)('%s %s → %s : valable, la plus récente, et rien d’autre que ce qui est annoncé', (key, avant, apres, attendu) => {
    const [a, b] = [find(key, avant), find(key, apres)];
    expect(validateMethodDefinition(b).issues).toEqual([]);
    // D-1110 à D-1116 ont ouvert une version de plus pour trois d'entre elles, D-1232 pour le Cycle en V, D-1377 pour les services.
    if (!['pret.deploiement', 'pret.travaux', 'pret.accompagnement', 'pret.cycle_v', 'pret.services'].includes(key)) expect(LATEST).toContain(b);
    expect(changeLines(diffMethods(a, b))).toEqual(attendu);
    const changed = Object.keys({ ...a.modules, ...b.modules }).filter((k) => JSON.stringify(a.modules?.[k]) !== JSON.stringify(b.modules?.[k]));
    expect(changed).toEqual(({ 'pret.cycle_v': ['quality'], 'builtin.phases': ['quality'], 'pret.achat_materiel': ['deliverables'], 'pret.travaux': ['deliverables'] } as Record<string, string[]>)[key] ?? []);
  });
});

describe('D-870 — recette', () => {
  it('Cycle en V : exigences, cas de test et anomalies sont reliés dans la matrice', () => {
    const def = find('pret.cycle_v', '2.6.0');
    const { config, issues } = resolveQualityConfig(def);
    expect(issues).toEqual([]);
    const m = traceabilityMatrix(def, config!, [item('E1', 'exigence', 'validee'), item('E2', 'exigence', 'proposee'), item('T1', 'cas_test', 'reussi', { exigence: 'E1' })]);
    expect(m.rows.map((r) => [r.id, r.tests.map((t) => t.id)])).toEqual([
      ['E1', ['T1']],
      ['E2', []],
    ]);
  });

  it('Méthode par phases : l’exigence n’entre ni dans les livrables ni dans l’avancement, et se valide avec un critère', () => {
    const def = find('builtin.phases', '1.17.0');
    expect(type(def, 'exigence').traits).toEqual([]);
    expect(def.phases.flatMap((p) => p.deliverableTypes ?? [])).not.toContain('exigence');
    expect(resolveQualityConfig(def).config!.requirements).toEqual({ typeKey: 'exigence' });
    const valider = def.workflows.find((w) => w.key === 'exigence')!.transitions!.find((t) => t.to === 'validee')!;
    expect(valider.conditions).toMatchObject([{ op: 'filled', field: 'critere_verification' }]);
  });

  it('par phases : un cas « Validé » jamais exécuté reste « à exécuter » ; une exigence abandonnée n’a pas de ligne, un cas abandonné ne couvre rien', () => {
    const def = find('builtin.phases', '1.17.0');
    const m = traceabilityMatrix(def, resolveQualityConfig(def).config!, [
      item('E1', 'exigence', 'validee'),
      item('E2', 'exigence', 'abandonnee'),
      item('E3', 'exigence', 'validee'),
      item('T1', 'cas_de_test', 'valide', { exigence: 'E1' }),
      item('T3', 'cas_de_test', 'abandonne', { exigence: 'E3' }),
    ]);
    expect(m.rows.map((r) => [r.id, r.untested, r.tests.map((t) => t.last.outcome)])).toEqual([
      ['E1', false, ['todo']],
      ['E3', true, ['cancelled']],
    ]);
  });

  it('« Exigences et preuves » ajoutée à la Méthode par phases : l’exigence reprise a un responsable', () => {
    const t = type(withRecommendedCompliance(find('builtin.phases', '1.17.0')), 'exigence');
    expect(t.fields.find((f) => f.key === t.roles?.assignee)).toMatchObject({ label: 'Responsable', type: 'person' });
  });

  it('l’espace « Recette » ajouté à un projet en cours ne renvoie pas à une exigence absente', () => {
    const recette = PROJECT_SPACES.find((s) => s.id === 'quality')!;
    const out = recette.add(find('builtin.board', '1.2.0')) as MethodDefinition;
    expect(validateMethodDefinition(out).issues).toEqual([]);
    expect(out.objectTypes.some((t) => t.key === 'exigence')).toBe(false);
    expect(type(out, 'cas_de_test').fields.map((f) => f.key)).not.toContain('exigence');
    expect(resolveQualityConfig(out)).toMatchObject({ issues: [], config: { tests: { typeKey: 'cas_de_test' } } });
    expect(JSON.stringify(out.modules!.quality)).not.toContain('requirement');
  });

  it('un projet resté dans la version d’avant apprend ce que la nouvelle ajoute', () => {
    expect(newerSettings('quality', find('pret.cycle_v', '2.5.0'), find('pret.cycle_v', '2.6.0'))).toEqual(['la matrice de traçabilité', 'les anomalies']);
    expect(newerSettings('quality', find('builtin.phases', '1.16.0'), find('builtin.phases', '1.17.0'))).toEqual(['la matrice de traçabilité']);
    expect(newerSettings('quality', find('pret.cycle_v', '2.6.0'), find('pret.cycle_v', '2.6.0'))).toEqual([]);
  });
});

describe('D-871 et D-872 — tableau de bord et rubriques', () => {
  it('chaque méthode fournie, dans sa version la plus récente, montre « En retard » ; sauf le Tableau libre, dont les cartes ne sont jamais en retard (D-66)', () => {
    const sans = LATEST.filter((d) => d.dashboard?.cards.length && !d.dashboard.cards.some((c) => c.kind === 'builtin' && c.key === 'retards')).map((d) => d.key);
    expect(sans).toEqual(['builtin.board']);
  });

  it('aucune rubrique de vue ne porte le même nom qu’une autre ; SAFe distingue les dépendances entre équipes', () => {
    for (const d of LATEST) expect(new Set(d.views.map((v) => v.label)).size, d.key).toBe(d.views.length);
    const labels = find('pret.safe', '1.6.0').views.map((v) => v.label);
    expect(labels).toContain('Dépendances entre équipes');
    expect(labels).not.toContain('Dépendances');
  });
});

describe('D-873 — suivi des livrables et dates', () => {
  it.each([
    ['pret.achat_materiel', 'demande_materiel', 'retenue', 'demandeur'],
    ['pret.travaux', 'lot_travaux', 'en_travaux', 'receptionne_par'],
  ])('%s : la remise, l’acceptation et le retour sont réglés et permis par les statuts', (key, typeKey, debut, personne) => {
    const def = find(key, '1.1.0');
    const { config, issues } = resolveDeliverablesConfig(def);
    expect(issues).toEqual([]);
    const cfg = config!.types.find((t) => t.typeKey === typeKey)!;
    expect(cfg.acceptorField).toBe(personne);
    const move = (from: string, to: string) => deliverableMove(def, item('X', typeKey, from), to);
    expect(move(debut, cfg.submittedState!)).not.toBe('none');
    expect(move(cfg.submittedState!, cfg.acceptedState!)).not.toBe('none');
    expect(move(cfg.submittedState!, cfg.reworkState!)).not.toBe('none');
  });

  it.each([
    ['pret.deploiement', 'vague_deploiement', 'debut', 'fin', 'La fin de la vague ne peut pas précéder son début.'],
    ['pret.accompagnement', 'vague_deploiement', 'debut', 'fin', 'La fin de la vague ne peut pas précéder son début.'],
    ['pret.deploiement', 'session_formation', 'date_session', 'dernier_jour', 'Le dernier jour de la session ne peut pas précéder sa date.'],
    ['pret.accompagnement', 'session_formation', 'date_session', 'dernier_jour', 'Le dernier jour de la session ne peut pas précéder sa date.'],
    ...['pret.achat_materiel', 'pret.travaux', 'pret.deploiement'].map((k) => [k, 'marche', 'date_debut', 'date_fin', 'La date de fin du marché ne peut pas précéder sa date de début.']),
    ['pret.travaux', 'preuve', 'valable_du', 'valable_au', 'La fin de validité ne peut pas précéder son début.'],
  ])('%s, %s : une fin avant le début est refusée ; le même jour ou une date seule passe', (key, typeKey, debut, fin, message) => {
    const t = type(find(key, '1.1.0'), typeKey);
    const errors = (fields: Record<string, string>) => evaluateRules(t, { title: 'x', state: 's', fields }).errors.map((e) => e.message);
    expect(errors({ [debut]: '2027-03-10', [fin]: '2027-03-09' })).toEqual([message]);
    expect(errors({ [debut]: '2027-03-10', [fin]: '2027-03-10' })).toEqual([]);
    expect(errors({ [fin]: '2027-03-09' })).toEqual([]);
    expect(errors({ [debut]: '2027-03-10' })).toEqual([]);
  });
});
