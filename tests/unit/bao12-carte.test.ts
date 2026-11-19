/**
 * BAO-12, étape 1 — bloc `modules.stakeholders`, registre et carte influence × intérêt : calcul pur, valeurs écrites à la main.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';
import { simpleMethod_1_3_0 } from '../../src/core/methods/builtin';
import { STAKEHOLDER_LABEL_MAX, computeStakeholderRegister, resolveStakeholdersConfig, validateStakeholdersConfig } from '../../src/core/stakeholders';
import { NOMS, methodeEssai, partie } from '../fixtures/bao12/methode';

const def = methodeEssai();
const cfg = resolveStakeholdersConfig(def).config!.types[0]!;
const block = () => structuredClone(def.modules!.stakeholders) as { types: Record<string, unknown>[]; raci?: unknown; plan?: unknown };
const messages = (b: unknown, d: MethodDefinition = def) => validateStakeholdersConfig(b, d).issues.map((i) => `${i.path} : ${i.message}`);

describe('bloc modules.stakeholders', () => {
  it('la méthode d’essai est valide et son bloc aussi', () => {
    expect(validateMethodDefinition(def).issues).toEqual([]);
    expect(resolveStakeholdersConfig(def)).toMatchObject({ source: 'method', issues: [] });
    expect(cfg).toMatchObject({ typeKey: 'partie_prenante', personField: 'personne', influenceField: 'influence', interestField: 'interet' });
  });

  it('sans bloc : non configuré, sans problème', () => {
    expect(resolveStakeholdersConfig(simpleMethod_1_3_0)).toEqual({ config: null, source: 'none', issues: [] });
  });

  it('type absent, champ absent, champ de mauvaise sorte : problème nommé', () => {
    const b1 = block();
    b1.types[0]!.typeKey = 'inconnu';
    expect(messages(b1)).toEqual([
      'modules.stakeholders.types.0.typeKey : Type d’élément inconnu : inconnu.',
      // Le plan de communication de l'exemple vise ce type : il le dit aussi.
      'modules.stakeholders.plan.audienceField : Destinataire : le champ « Destinataire » doit désigner un type de partie prenante.',
    ]);
    const b2 = block();
    b2.types[0]!.influenceField = 'absent';
    expect(messages(b2)).toEqual(['modules.stakeholders.types.0.influenceField : Influence : champ « absent » inconnu dans le type « partie_prenante ».']);
    const b3 = block();
    b3.types[0]!.interestField = 'attentes';
    expect(messages(b3)).toEqual(['modules.stakeholders.types.0.interestField : Intérêt : le champ « Attentes » doit être de type enum (actuellement longtext).']);
    const b4 = block();
    b4.types[0]!.personField = 'influence';
    expect(messages(b4)).toEqual(['modules.stakeholders.types.0.personField : Personne : le champ « Influence » doit être de type person (actuellement enum).']);
  });

  it('influence et intérêt distincts ; type configuré une seule fois ; bloc vide refusé', () => {
    const b = block();
    b.types[0]!.interestField = 'influence';
    expect(messages(b)).toEqual(['modules.stakeholders.types.0.interestField : L’influence et l’intérêt doivent être deux champs distincts.']);
    const twice = block();
    twice.types.push(structuredClone(twice.types[0]!));
    expect(messages(twice)).toContain('modules.stakeholders.types.1.typeKey : Type de partie prenante configuré deux fois : partie_prenante.');
    expect(messages({ types: [] })).toEqual(['modules.stakeholders.types : Au moins un type de partie prenante.']);
    expect(validateStakeholdersConfig({ types: [] }).config).toBeNull();
  });

  it('libellés des cases : options connues, sans doublon, longueur bornée', () => {
    const b = block();
    b.types[0]!.cells = [{ influence: 'forte', interest: 'nul', label: 'À voir' }];
    expect(messages(b)).toEqual(['modules.stakeholders.types.0.cells.0.interest : Option « nul » inconnue dans le champ « Intérêt ».']);
    const dup = block();
    dup.types[0]!.cells = [
      { influence: 'forte', interest: 'fort', label: 'Un' },
      { influence: 'forte', interest: 'fort', label: 'Deux' },
    ];
    expect(messages(dup)).toEqual(['modules.stakeholders.types.0.cells.1 : Case décrite deux fois : forte × fort.']);
    const long = block();
    long.types[0]!.cells = [{ influence: 'forte', interest: 'fort', label: 'x'.repeat(STAKEHOLDER_LABEL_MAX + 1) }];
    expect(validateStakeholdersConfig(long, def).issues).toHaveLength(1);
    expect(validateStakeholdersConfig(long, def).issues[0]!.path).toBe('modules.stakeholders.types.0.cells.0.label');
    const ok = block();
    ok.types[0]!.cells = [{ influence: 'forte', interest: 'fort', label: 'x'.repeat(STAKEHOLDER_LABEL_MAX) }];
    expect(messages(ok)).toEqual([]);
  });

  it('propriété inconnue refusée (bloc strict)', () => {
    const b = block();
    b.types[0]!.courriel = 'x';
    expect(validateStakeholdersConfig(b, def).config).toBeNull();
  });
});

describe('registre et carte', () => {
  const a = partie(NOMS.claire, { personne: NOMS.claire, influence: 'forte', interet: 'fort', attentes: 'Être consultée avant chaque jalon' }, { state: 'associee' });
  const b = partie('Riverains du chantier', { influence: 'faible', interet: 'fort' });
  const c = partie(NOMS.octave, { personne: NOMS.octave, influence: 'forte' });
  const d = partie('Sans avis', {});
  const e = partie(NOMS.ines, { personne: NOMS.ines, influence: 'forte', interet: 'fort' });
  const f = partie('Ancienne option', { influence: 'tres_forte', interet: 'moyen' });
  const autre = { ...partie('Une action'), typeKey: 'action' };
  const supprime = partie('Supprimée', { influence: 'forte', interet: 'fort' }, { deletedAt: '2026-02-01T00:00:00Z' });
  const reg = computeStakeholderRegister(def, cfg, [a, b, c, d, e, f, autre, supprime]);

  it('registre : une ligne par partie prenante du type, dans l’ordre reçu, avec les libellés', () => {
    expect(reg.rows.map((r) => r.id)).toEqual([a.id, b.id, c.id, d.id, e.id, f.id]);
    expect(reg.rows[0]).toEqual({
      id: a.id,
      ref: a.ref,
      title: NOMS.claire,
      state: 'associee',
      person: NOMS.claire,
      influence: { key: 'forte', label: 'Forte' },
      interest: { key: 'fort', label: 'Fort' },
      expectations: 'Être consultée avant chaque jalon',
    });
    expect(reg.rows[1]).toMatchObject({ person: null, influence: { key: 'faible', label: 'Faible' }, expectations: null });
    expect(reg.personLabel).toBe('Personne');
    expect(reg.expectationsLabel).toBe('Attentes');
  });

  it('carte : lignes de la plus forte influence à la plus faible, colonnes du plus faible intérêt au plus fort', () => {
    expect(reg.map.influences.map((o) => o.key)).toEqual(['forte', 'moyenne', 'faible']);
    expect(reg.map.interests.map((o) => o.key)).toEqual(['faible', 'moyen', 'fort']);
    expect(reg.map.influenceLabel).toBe('Influence');
    expect(reg.map.interestLabel).toBe('Intérêt');
    expect(reg.map.cells).toHaveLength(9);
  });

  it('chaque partie prenante cotée est dans sa case, et dans une seule', () => {
    const cell = (i: string, n: string) => reg.map.cells.find((x) => x.influence === i && x.interest === n)!;
    expect(cell('forte', 'fort').itemIds).toEqual([a.id, e.id]);
    expect(cell('faible', 'fort').itemIds).toEqual([b.id]);
    expect(reg.map.cells.flatMap((x) => x.itemIds).sort()).toEqual([a.id, b.id, e.id].sort());
    expect(cell('moyenne', 'moyen').itemIds).toEqual([]);
  });

  it('libellés des cases de l’exemple, aucun libellé inventé ailleurs', () => {
    const cell = (i: string, n: string) => reg.map.cells.find((x) => x.influence === i && x.interest === n)!;
    expect(cell('forte', 'fort').label).toBe('Associer étroitement');
    expect(cell('forte', 'faible').label).toBe('Tenir satisfait');
    expect(cell('faible', 'fort').label).toBe('Tenir informé');
    expect(cell('faible', 'faible').label).toBe('Surveiller');
    expect(cell('moyenne', 'moyen').label).toBeNull();
  });

  it('sans influence ou sans intérêt, ou avec une option disparue : listée à part, jamais placée', () => {
    expect(reg.map.unplaced).toEqual([
      { id: c.id, reason: 'Intérêt non renseigné' },
      { id: d.id, reason: 'Influence et intérêt non renseignés' },
      { id: f.id, reason: 'Influence : valeur « tres_forte » inconnue' },
    ]);
  });

  it('échelle écrite de la plus forte à la plus faible (méthode « Cinq temps ») : même carte', () => {
    const inverse = structuredClone(def);
    const t = inverse.objectTypes.find((x) => x.key === 'partie_prenante')!;
    for (const k of ['influence', 'interet']) t.fields.find((x) => x.key === k)!.options!.reverse();
    (inverse.modules!.stakeholders as { types: { scale?: string }[] }).types[0]!.scale = 'descending';
    const cfg2 = resolveStakeholdersConfig(inverse).config!.types[0]!;
    const reg2 = computeStakeholderRegister(inverse, cfg2, [a, b]);
    expect(reg2.map.influences.map((o) => o.key)).toEqual(['forte', 'moyenne', 'faible']);
    expect(reg2.map.interests.map((o) => o.key)).toEqual(['faible', 'moyen', 'fort']);
  });

  it('échelles de sens différents (relance 1) : chaque axe suit son propre sens, la carte reste juste', () => {
    const mixte = structuredClone(def);
    const t = mixte.objectTypes.find((x) => x.key === 'partie_prenante')!;
    t.fields.find((x) => x.key === 'influence')!.options!.reverse(); // influence : forte → faible ; intérêt : faible → fort
    (mixte.modules!.stakeholders as { types: { influenceScale?: string }[] }).types[0]!.influenceScale = 'descending';
    const state = resolveStakeholdersConfig(mixte);
    expect(state.issues).toEqual([]);
    const reg2 = computeStakeholderRegister(mixte, state.config!.types[0]!, [a, b]);
    expect(reg2.map.influences.map((o) => o.key)).toEqual(['forte', 'moyenne', 'faible']);
    expect(reg2.map.interests.map((o) => o.key)).toEqual(['faible', 'moyen', 'fort']);
    // Le sens d'un axe l'emporte sur le sens commun.
    (mixte.modules!.stakeholders as { types: { scale?: string; interestScale?: string }[] }).types[0]!.scale = 'descending';
    (mixte.modules!.stakeholders as { types: { scale?: string; interestScale?: string }[] }).types[0]!.interestScale = 'ascending';
    const reg3 = computeStakeholderRegister(mixte, resolveStakeholdersConfig(mixte).config!.types[0]!, [a, b]);
    expect(reg3.map.influences.map((o) => o.key)).toEqual(['forte', 'moyenne', 'faible']);
    expect(reg3.map.interests.map((o) => o.key)).toEqual(['faible', 'moyen', 'fort']);
  });

  it('type sans champ « personne » configuré : personne absente, signalée par personLabel nul', () => {
    const sans = structuredClone(def);
    delete (sans.modules!.stakeholders as { types: { personField?: string }[] }).types[0]!.personField;
    const reg3 = computeStakeholderRegister(sans, resolveStakeholdersConfig(sans).config!.types[0]!, [a]);
    expect(reg3.personLabel).toBeNull();
    expect(reg3.rows[0]!.person).toBeNull();
  });
});
