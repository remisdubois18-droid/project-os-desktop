/** D-799, D-800 : couverture d'une exigence, validité et suite des preuves, contrôles, rappels, exemple du Studio. Aujourd'hui : lundi 28/12/2026. */
import { describe, expect, it } from 'vitest';
import { checkFields, complianceDeadlines, complianceOverview, heldText, proofPreset, renewalPreset, resolveComplianceConfig, validateComplianceBlock, validateComplianceConfig, withRecommendedCompliance, type ComplianceConfig } from '../../src/core/compliance';
import type { FieldValues, Item } from '../../src/core/contracts/entities';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { phasesMethod, simpleMethod } from '../../src/core/methods/builtin';
import { teamTabNote } from '../../src/core/domain/team-tabs';
import { insertQuality, resolveQualityConfig } from '../../src/core/quality';
import { TEAM_RUBRICS } from '../../src/core/team/profiles';
import { computeReminders, departureCalendarOf } from '../../src/core/reminders/compute';

const TODAY = '2026-12-28';
const def: MethodDefinition = withRecommendedCompliance({ ...simpleMethod, key: 'test.exigences', version: '1.0.0' });
const config = resolveComplianceConfig(def).config!;
const item = (typeKey: string, ref: string, fields: FieldValues, state: string, extra: Partial<Item> = {}): Item => ({ id: `id-${ref}`, projectId: 'p1', typeKey, ref, title: `Titre ${ref}`, state, fields, phase: null, rev: 1, deletedAt: null, ...extra }) as unknown as Item;
const exi = (ref: string, fields: FieldValues = {}, state = 'a_satisfaire') => item('exigence', ref, fields, state);
const pr = (ref: string, fields: FieldValues = {}, state = 'acceptee') => item('preuve', ref, { exigences: ['id-EX-1'], ...fields }, state);
const run = (...items: Item[]) => complianceOverview(def, config, items, TODAY);
const cover = (...proofs: Item[]) => {
  const r = run(exi('EX-1'), ...proofs).requirements[0]!;
  return [r.cover, r.until];
};
const status = (ref: string, ...items: Item[]) => run(...items).proofs.find((p) => p.ref === ref)!.status;

/** D-1116 : une exigence qui demande plusieurs preuves valables en même temps. */
describe('plusieurs preuves pour une exigence', () => {
  const two = (...proofs: Item[]) => {
    const r = run(exi('EX-1', { preuves_demandees: 2 }), ...proofs).requirements[0]!;
    return [r.cover, r.until, heldText(r)];
  };
  it('compte les preuves valables aujourd’hui, et s’arrête à la fin de la deuxième', () => {
    expect(two()).toEqual(['none', null, '0 sur 2']);
    expect(two(pr('PR-1', { valable_au: '2027-12-31' }))).toEqual(['partial', null, '1 sur 2']);
    expect(two(pr('PR-1', { valable_au: '2027-12-31' }), pr('PR-2', { valable_au: '2027-06-30' }))).toEqual(['covered', '2027-06-30', '2 sur 2']);
    expect(two(pr('PR-1'), pr('PR-2', { valable_au: '2027-01-05' }), pr('PR-3', { valable_au: '2027-06-30' }))).toEqual(['covered', '2027-06-30', '2 sur 2']);
    expect(two(pr('PR-1'), pr('PR-2'))).toEqual(['covered', null, '2 sur 2']);
  });
  it('une preuve et son renouvellement ne comptent que pour une', () => {
    const now = pr('PR-1', { valable_au: '2027-03-31' });
    const next = pr('PR-2', { valable_du: '2026-12-01', valable_au: '2027-12-31', remplace: 'id-PR-1' });
    expect(two(now, next)).toEqual(['partial', null, '1 sur 2']);
    expect(two(now, next, pr('PR-3', { valable_au: '2027-09-30' }))).toEqual(['covered', '2027-09-30', '2 sur 2']);
  });
  it('incomplète, elle est comptée parmi les exigences non couvertes ; un nombre vide ou nul vaut une preuve', () => {
    expect(run(exi('EX-1', { preuves_demandees: 2 }), pr('PR-1')).counts).toMatchObject({ covered: 0, uncovered: 1 });
    for (const preuves_demandees of [null, 0]) expect(run(exi('EX-1', { preuves_demandees }), pr('PR-1')).requirements[0]).toMatchObject({ cover: 'covered', needed: 1 });
  });
  it('la preuve ajoutée ne remplace pas d’office celle qui finit : elle peut être celle qui manque', () => {
    const { proofs } = run(exi('EX-1', { preuves_demandees: 2 }), pr('PR-1', { valable_au: '2027-01-05' }));
    expect(proofPreset(def, config.proofs[0]!, 'id-EX-1', proofs, 2)!.fields).not.toHaveProperty('remplace');
    expect(proofPreset(def, config.proofs[0]!, 'id-EX-1', proofs, 1)!.fields).toHaveProperty('remplace');
  });
});

describe('couverture d’une exigence', () => {
  it('sans preuve acceptée, elle n’est pas couverte', () => {
    expect(cover()).toEqual(['none', null]);
    expect(cover(pr('PR-1', { valable_au: '2027-12-31' }, 'a_verifier'))).toEqual(['none', null]);
    expect(cover(pr('PR-1', { valable_au: '2027-12-31' }, 'refusee'))).toEqual(['none', null]);
    expect(cover(pr('PR-1', { valable_du: '2027-01-05' }))).toEqual(['none', null]);
  });
  it('le dernier jour compte encore ; le lendemain, la preuve est échue', () => {
    expect(cover(pr('PR-1', { valable_au: TODAY }))).toEqual(['soon', TODAY]);
    expect(cover(pr('PR-1', { valable_au: '2026-12-27' }))).toEqual(['expired', null]);
  });
  it('le préavis de la preuve l’emporte sur celui de la méthode (30 jours)', () => {
    expect(cover(pr('PR-1', { valable_au: '2027-01-27' }))[0]).toBe('soon');
    expect(cover(pr('PR-1', { valable_au: '2027-01-28' }))[0]).toBe('covered');
    expect(cover(pr('PR-1', { valable_au: '2027-01-28', preavis_jours: 60 }))[0]).toBe('soon');
    expect(cover(pr('PR-1', { valable_au: '2027-01-10', preavis_jours: 0 }))[0]).toBe('covered');
  });
  it('des preuves qui se suivent prolongent la couverture ; un jour manquant l’arrête', () => {
    const now = pr('PR-1', { valable_au: '2027-01-10' });
    expect(cover(now, pr('PR-2', { valable_du: '2027-01-11', valable_au: '2027-12-31' }))).toEqual(['covered', '2027-12-31']);
    expect(cover(now, pr('PR-2', { valable_du: '2027-01-12', valable_au: '2027-12-31' }))).toEqual(['soon', '2027-01-10']);
    expect(cover(now, pr('PR-2', {}))).toEqual(['covered', null]);
  });
  it('une exigence sans objet n’est pas comptée, et ses seules preuves non plus', () => {
    const o = run(exi('EX-1', { prochain_controle: '2026-01-01' }, 'sans_objet'), pr('PR-1', { valable_au: '2026-01-01' }));
    expect(o.requirements[0]).toMatchObject({ cover: 'dropped', check: 'none' });
    expect(o.proofs[0]!.status).toBe('dropped');
    expect(o.counts).toEqual({ requirements: 0, covered: 0, uncovered: 0, soon: 0, expired: 0, checksDue: 0 });
  });
  it('un élément supprimé ne couvre rien', () => {
    expect(cover({ ...pr('PR-1'), deletedAt: '2026-12-01T00:00:00Z' })).toEqual(['none', null]);
  });
});

describe('suite d’une preuve', () => {
  const old = pr('PR-1', { valable_au: '2026-12-31' });
  it('remplacée dès que la suivante est acceptée et commencée', () => {
    expect(status('PR-1', old, pr('PR-2', { remplace: 'id-PR-1' }))).toBe('replaced');
    expect(status('PR-1', pr('PR-1', { valable_au: '2026-01-01' }), pr('PR-2', { remplace: 'id-PR-1', valable_du: '2026-12-01' }))).toBe('replaced');
  });
  it('la suivante, acceptée sans jour manquant, fait taire l’alerte ; avec un trou, non', () => {
    expect(status('PR-1', old, pr('PR-2', { remplace: 'id-PR-1', valable_du: '2027-01-01' }))).toBe('valid');
    expect(status('PR-1', old, pr('PR-2', { remplace: 'id-PR-1', valable_du: '2027-01-02' }))).toBe('soon');
  });
  it('en préparation, elle est dite mais ne remplace pas ; refusée, elle ne compte plus', () => {
    const o = run(old, pr('PR-2', { remplace: 'id-PR-1' }, 'a_obtenir'));
    expect(o.proofs[0]).toMatchObject({ status: 'soon', successor: null, renewal: { ref: 'PR-2' } });
    expect(run(old, pr('PR-2', { remplace: 'id-PR-1' }, 'refusee')).proofs[0]).toMatchObject({ status: 'soon', renewal: null });
  });
  it('deux preuves qui se remplacent l’une l’autre restent comptées toutes les deux', () => {
    const o = run(pr('PR-1', { valable_au: '2026-01-01', remplace: 'id-PR-2' }), pr('PR-2', { valable_au: '2026-01-01', remplace: 'id-PR-1' }), pr('PR-3', { valable_au: '2026-01-01', remplace: 'id-PR-3' }));
    expect(o.proofs.map((p) => p.status)).toEqual(['expired', 'expired', 'expired']);
  });
  it('« Renouveler » reprend les exigences et le responsable, et commence le lendemain', () => {
    const item = pr('PR-1', { valable_au: '2027-01-10', preavis_jours: 45, responsable: 'Alix Martin', fichier: ['x'] });
    expect(renewalPreset(def, config, item, TODAY)).toEqual({ title: 'Titre PR-1', fields: { exigences: ['id-EX-1'], preavis_jours: 45, responsable: 'Alix Martin', remplace: 'id-PR-1', valable_du: '2027-01-11', attendue_le: '2027-01-10' } });
    expect(renewalPreset(def, config, pr('PR-1', { valable_au: '2026-01-10' }), TODAY)!.fields).toMatchObject({ valable_du: TODAY, attendue_le: TODAY });
    expect(proofPreset(def, config.proofs[0]!, 'id-EX-1')).toEqual({ fields: { exigences: ['id-EX-1'] } });
  });
});

describe('contrôles', () => {
  const check = (fields: FieldValues) => {
    const r = run(exi('EX-1', fields)).requirements[0]!;
    return [r.check, r.nextCheck];
  };
  it('date écrite, sinon dernier contrôle et nombre de mois', () => {
    expect(check({})).toEqual(['none', null]);
    expect(check({ prochain_controle: '2026-12-27' })).toEqual(['late', '2026-12-27']);
    expect(check({ prochain_controle: TODAY })).toEqual(['soon', TODAY]);
    expect(check({ dernier_controle: '2026-08-31', controle_mois: 6 })).toEqual(['ok', '2027-02-28']);
    expect(check({ dernier_controle: '2026-08-31' })).toEqual(['none', null]);
  });
  it('« Contrôle fait » n’écrit que les champs réglés', () => {
    expect(checkFields(config, TODAY, '2027-12-28')).toEqual({ dernier_controle: TODAY, prochain_controle: '2027-12-28' });
    expect(checkFields({ ...config, requirements: { typeKey: 'exigence', nextCheckField: 'prochain_controle' } }, TODAY, null)).toEqual({ prochain_controle: null });
  });
});

describe('rappels', () => {
  it('preuves à renouveler et contrôles proches ou passés, une ligne par élément', () => {
    const items = [exi('EX-1', { prochain_controle: '2026-12-01' }), exi('EX-2', { prochain_controle: '2028-01-01' }), pr('PR-1', { valable_au: '2026-12-01' }), pr('PR-2', { valable_au: '2027-01-05' }), pr('PR-3', { valable_au: '2028-01-01' }), pr('PR-4', {}, 'a_obtenir')];
    expect(complianceDeadlines(def, items, TODAY, null).map((d) => [d.title, d.date])).toEqual([
      ['Preuve à renouveler : Titre PR-1', '2026-12-01'],
      ['Preuve à renouveler : Titre PR-2', '2027-01-05'],
      ['Contrôle à faire : Titre EX-1', '2026-12-01'],
    ]);
    const lines = computeReminders([{ id: 'p1', name: 'P', definition: def, items }], TODAY, departureCalendarOf).groups.find((g) => g.key === 'modules')!.lines;
    expect(lines.map((l) => l.ref)).toEqual(['EX-1', 'PR-1', 'PR-2']);
    expect(complianceDeadlines(simpleMethod, items, TODAY, null)).toEqual([]);
  });
});

describe('réglage', () => {
  it('l’exemple rend une méthode valable, sans rien remplacer, et ne se pose qu’une fois', () => {
    for (const base of [simpleMethod, phasesMethod]) {
      const out = withRecommendedCompliance(base);
      expect(validateMethodDefinition(out).issues ?? []).toEqual([]);
      expect(resolveComplianceConfig(out).issues).toEqual([]);
      expect(out.objectTypes.slice(0, base.objectTypes.length).map((t) => t.key)).toEqual(base.objectTypes.map((t) => t.key));
      expect(withRecommendedCompliance(out)).toBe(out);
    }
  });
  it('le type d’exigences de la recette est repris, avec les champs de contrôle', () => {
    const own = { key: 'exigence_recette', label: 'Exigence', pluralLabel: 'Exigences', refPrefix: 'EXR', traits: [], fields: [] };
    const made = insertQuality({ ...simpleMethod, objectTypes: [...simpleMethod.objectTypes, own] }, { requirements: { typeKey: own.key }, reserves: 'example' });
    expect(made.issues).toEqual([]);
    const base = made.definition!;
    const known = resolveQualityConfig(base).config!.requirements!.typeKey;
    const out = withRecommendedCompliance(base);
    const found = resolveComplianceConfig(out).config!.requirements!;
    expect(found.typeKey).toBe(known);
    expect(out.objectTypes.filter((t) => t.label === 'Exigence')).toHaveLength(1);
    expect(out.objectTypes.find((t) => t.key === known)!.fields.map((f) => f.key)).toEqual(expect.arrayContaining([found.nextCheckField, found.lastCheckField, found.everyMonthsField]));
  });
  it('un type « preuve » déjà là garde sa place : l’exemple en ajoute un autre', () => {
    const out = withRecommendedCompliance({ ...simpleMethod, objectTypes: [...simpleMethod.objectTypes, { key: 'preuve', label: 'Preuve', pluralLabel: 'Preuves', refPrefix: 'PR', traits: [], fields: [] }] });
    expect(resolveComplianceConfig(out).config!.proofs[0]!.typeKey).toBe('preuve_2');
    expect(new Set(out.objectTypes.map((t) => t.refPrefix)).size).toBe(out.objectTypes.length);
  });
  it('réglages refusés, avec leur raison', () => {
    const bad = (patch: Partial<ComplianceConfig>) => validateComplianceConfig({ ...config, ...patch }, def).issues.map((i) => i.message);
    const p = config.proofs[0]!;
    expect(bad({ proofs: [{ ...p, endField: 'fichier' }] })[0]).toContain('doit être une date');
    expect(bad({ proofs: [{ ...p, endField: 'rien' }] })[0]).toContain('n’existe pas');
    expect(bad({ proofs: [p, p] })[0]).toContain('réglé deux fois');
    expect(bad({ proofs: [{ ...p, replacesField: 'exigences' }] })[0]).toContain('doit désigner');
    expect(bad({ proofs: [{ typeKey: 'exigence', endField: 'prochain_controle' }] })[0]).toContain('porte déjà les exigences');
    expect(validateComplianceConfig({ proofs: [p] }, def).issues[0]!.message).toContain('choisissez d’abord');
    expect(validateComplianceBlock({ proofs: [] })).toHaveLength(1);
    expect(validateComplianceBlock({ proofs: [{ typeKey: 'preuve', endField: 'valable_au' }] }, def)).toEqual([]);
  });
});

describe('relecture : cas limites', () => {
  it('une fin au dernier jour du calendrier vaut « sans limite », sans tourner en rond', () => {
    const end = pr('PR-1', { valable_au: '9999-12-31' });
    expect(cover(end)).toEqual(['covered', null]);
    expect(renewalPreset(def, config, end, TODAY)!.fields).toMatchObject({ valable_du: TODAY });
    expect(status('PR-1', end, pr('PR-2', { remplace: 'id-PR-1', valable_du: '9999-12-31' }))).toBe('valid');
  });
  it('un nombre de mois démesuré ne casse ni l’écran ni les rappels', () => {
    for (const controle_mois of [100_000, 1e15]) {
      const ex = exi('EX-1', { dernier_controle: '2026-01-01', controle_mois });
      expect(run(ex).requirements[0]).toMatchObject({ check: 'none', nextCheck: null });
    }
  });
  it('une preuve remplacée ne couvre plus, même si sa fin est plus lointaine', () => {
    const old = pr('PR-1', { valable_au: '2030-01-01' });
    expect(cover(old, pr('PR-2', { remplace: 'id-PR-1', valable_au: '2026-12-05' }))).toEqual(['expired', null]);
    expect(cover(old, pr('PR-2', { remplace: 'id-PR-1', exigences: [] }))).toEqual(['none', null]);
  });
  it('une suite trop courte se renouvelle avant même de commencer', () => {
    const o = run(pr('PR-1', { valable_au: '2026-12-31' }), pr('PR-2', { remplace: 'id-PR-1', valable_du: '2027-01-01', valable_au: '2027-01-10' }));
    expect(o.proofs.map((p) => p.status)).toEqual(['valid', 'soon']);
  });
  it('« Ajouter une preuve » propose de remplacer la seule preuve échue, si elle ne sert qu’à cette exigence', () => {
    const p = config.proofs[0]!;
    const of = (...proofs: Item[]) => proofPreset(def, p, 'id-EX-1', run(exi('EX-1'), exi('EX-2'), ...proofs).requirements[0]!.proofs)!.fields;
    const late = pr('PR-1', { valable_au: '2026-01-01' });
    expect(of(late)).toEqual({ exigences: ['id-EX-1'], remplace: 'id-PR-1' });
    expect(of(late, pr('PR-2', { valable_au: '2026-02-01' }))).toEqual({ exigences: ['id-EX-1'] });
    expect(of(pr('PR-1', { valable_au: '2026-01-01', exigences: ['id-EX-1', 'id-EX-2'] }))).toEqual({ exigences: ['id-EX-1'] });
  });
  it('« Renouveler » ne reprend pas une exigence supprimée', () => {
    const old = pr('PR-1', { exigences: ['id-EX-1', 'id-EX-2'], valable_au: TODAY });
    expect(renewalPreset(def, config, old, TODAY, (id) => id === 'id-EX-2')!.fields.exigences).toEqual(['id-EX-2']);
    expect(renewalPreset(def, config, old, TODAY, () => false)!.fields).not.toHaveProperty('exigences');
  });
  it('un statut inconnu ne vaut pas une acceptation', () => {
    expect(status('PR-1', pr('PR-1', {}, 'disparu'))).toBe('awaited');
  });
  it('un champ calculé est refusé là où l’application écrit', () => {
    const d = structuredClone(def);
    d.objectTypes.find((t) => t.key === 'exigence')!.fields.find((f) => f.key === 'prochain_controle')!.formula = 'x' as never;
    expect(validateComplianceConfig(config, d).issues[0]!.message).toContain('se calcule seul');
  });
  it('en équipe, l’onglet dit quand il se lit seulement', () => {
    const rights = (write: boolean) => ({ status: 'active' as const, teamRights: { owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, r === 'taches' || write ? 'edit' : 'read'])) as never } });
    expect(teamTabNote(rights(true), def, 'tab:compliance')).toBeNull();
    const only = { status: 'active' as const, teamRights: { owner: false, rights: Object.fromEntries(TEAM_RUBRICS.map((r) => [r, r === 'budget' ? 'edit' : 'read'])) as never } };
    expect(teamTabNote(only, def, 'tab:compliance')).toMatch(/en lecture pour vous/);
  });
});
