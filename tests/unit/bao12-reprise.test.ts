/**
 * BAO-12, étape 4 — « Reprendre des parties prenantes d'un autre projet » : plan de copie pur. Seuls les champs de même clé et
 * de même sorte sont reprenables ; **par défaut seuls le titre et la personne sont repris** ; influence, intérêt, attentes et
 * les autres champs sont décochés et repris seulement sur choix explicite ; ce qui ne peut pas l'être est dit. Aucun lien RACI,
 * aucune ligne du plan n'est copié.
 */
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { cinqTemps_2_0_0 } from '../../src/core/methods/library/cinq-temps-2.0.0';
import { buildReuseCreations, planStakeholderReuse, resolveStakeholdersConfig, reuseSourceTypes, withRecommendedStakeholders } from '../../src/core/stakeholders';
import { NOMS, methodeEssai, partie } from '../fixtures/bao12/methode';

const def = methodeEssai();
const cfg = resolveStakeholdersConfig(def).config!.types[0]!;
const source = [
  partie(NOMS.claire, { personne: NOMS.claire, influence: 'forte', interet: 'fort', attentes: 'Valider chaque jalon', communication: 'Point mensuel' }, { state: 'associee' }),
  partie('Riverains du chantier', { influence: 'faible', interet: 'fort' }),
  partie(NOMS.octave, { personne: NOMS.octave, influence: 'moyenne' }),
  partie('Supprimée', { personne: 'X' }, { deletedAt: '2026-02-01T00:00:00Z' }),
  { ...partie('Une action'), typeKey: 'action' },
];
const plan = (target = def, targetItems = [] as ReturnType<typeof partie>[], sourceDef: MethodDefinition = def) =>
  planStakeholderReuse({ definition: sourceDef, config: resolveStakeholdersConfig(sourceDef).config!.types[0]!, items: source }, { definition: target, config: resolveStakeholdersConfig(target).config!.types[0]!, items: targetItems });

describe('plan de reprise', () => {
  it('candidats : les parties prenantes non supprimées du type d’origine, avec titre et personne seulement', () => {
    const p = plan();
    expect(p.candidates).toEqual([
      { id: source[0]!.id, ref: source[0]!.ref, title: NOMS.claire, person: NOMS.claire, alreadyThere: false },
      { id: source[1]!.id, ref: source[1]!.ref, title: 'Riverains du chantier', person: null, alreadyThere: false },
      { id: source[2]!.id, ref: source[2]!.ref, title: NOMS.octave, person: NOMS.octave, alreadyThere: false },
    ]);
    // Aucune appréciation dans ce que l'écran de reprise affiche des candidats.
    expect(JSON.stringify(p.candidates)).not.toMatch(/forte|fort|Valider/);
  });

  it('champs : la personne cochée par défaut ; influence, intérêt, attentes et le reste décochés (appréciations dites)', () => {
    expect(plan().fields).toEqual([
      { key: 'personne', label: 'Personne', role: 'person', reusable: true, byDefault: true },
      { key: 'influence', label: 'Influence', role: 'appraisal', reusable: true, byDefault: false },
      { key: 'interet', label: 'Intérêt', role: 'appraisal', reusable: true, byDefault: false },
      { key: 'attentes', label: 'Attentes', role: 'appraisal', reusable: true, byDefault: false },
      { key: 'communication', label: 'Façon de l’associer', role: 'other', reusable: true, byDefault: false },
    ]);
  });

  it('champ absent du projet courant, ou d’une autre sorte : non reprenable, et la raison est dite', () => {
    const target = structuredClone(def);
    const t = target.objectTypes.find((x) => x.key === 'partie_prenante')!;
    t.fields = t.fields.filter((f) => f.key !== 'communication');
    t.fields.find((f) => f.key === 'attentes')!.type = 'text';
    const fields = plan(target).fields;
    expect(fields.find((f) => f.key === 'communication')).toEqual({ key: 'communication', label: 'Façon de l’associer', role: 'other', reusable: false, byDefault: false, reason: 'ce champ n’existe pas dans le type « Partie prenante » de ce projet' });
    expect(fields.find((f) => f.key === 'attentes')).toMatchObject({ reusable: false, reason: 'le champ n’est pas de la même sorte dans ce projet (« Texte court » ici, « Texte long » dans le projet d’origine)' });
  });

  it('une référence (elle désignerait un élément de l’autre projet) ou un champ calculé n’est jamais reprenable, même de même clé et de même sorte', () => {
    const avec = structuredClone(def);
    const t = avec.objectTypes.find((x) => x.key === 'partie_prenante')!;
    t.fields.push({ key: 'relais', label: 'Relais', type: 'reference', refType: 'partie_prenante' });
    t.fields.push({ key: 'poids', label: 'Poids', type: 'number', formula: { op: 'lookup', field: 'influence', table: { faible: 1, moyenne: 2, forte: 3 } } });
    const p = planStakeholderReuse(
      { definition: avec, config: resolveStakeholdersConfig(avec).config!.types[0]!, items: [partie('Avec relais', { relais: source[0]!.id, poids: 3 })] },
      { definition: avec, config: resolveStakeholdersConfig(avec).config!.types[0]!, items: [] },
    );
    expect(p.fields.find((f) => f.key === 'relais')).toEqual({ key: 'relais', label: 'Relais', role: 'other', reusable: false, byDefault: false, reason: 'il désigne un élément de l’autre projet' });
    expect(p.fields.find((f) => f.key === 'poids')).toMatchObject({ reusable: false, reason: 'champ calculé' });
    expect(buildReuseCreations(p, { itemIds: p.candidates.map((c) => c.id), fieldKeys: ['relais', 'poids'] }).creations[0]!.fields).toEqual({});
  });

  it('personne sans champ « personne » de même clé dans le projet courant : dite non reprenable', () => {
    const target = structuredClone(def);
    const t = target.objectTypes.find((x) => x.key === 'partie_prenante')!;
    t.fields = t.fields.filter((f) => f.key !== 'personne');
    delete (target.modules!.stakeholders as { types: { personField?: string }[] }).types[0]!.personField;
    expect(plan(target).fields[0]).toMatchObject({ key: 'personne', role: 'person', reusable: false, byDefault: false });
  });

  it('déjà présente dans le projet courant (même personne, ou même titre à la casse et aux accents près) : signalée', () => {
    const p = plan(def, [partie('Mme Vasselin', { personne: NOMS.claire.toUpperCase() }), partie('riverains du CHANTIER')]);
    expect(p.candidates.map((c) => c.alreadyThere)).toEqual([true, true, false]);
  });

  it('méthode d’origine différente (« Cinq temps » + exemple) : mêmes clés, mêmes sortes → reprenables', () => {
    const autre = withRecommendedStakeholders({ ...structuredClone(cinqTemps_2_0_0), key: 'test.cinq', version: '1.0.0' });
    const p = plan(def, [], autre);
    expect(p.fields.filter((f) => f.reusable).map((f) => f.key).sort()).toEqual(['attentes', 'communication', 'influence', 'interet', 'personne']);
  });
});

describe('créations', () => {
  const p = plan();
  const ids = [source[0]!.id, source[1]!.id];

  it('par défaut : titre et personne seulement — aucune appréciation, aucun statut d’origine', () => {
    const { creations, dropped } = buildReuseCreations(p, { itemIds: ids, fieldKeys: p.fields.filter((f) => f.byDefault).map((f) => f.key) });
    expect(creations).toEqual([
      { sourceId: source[0]!.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } },
      { sourceId: source[1]!.id, typeKey: 'partie_prenante', title: 'Riverains du chantier', fields: {} },
    ]);
    expect(dropped).toEqual([]);
  });

  it('sans aucun champ choisi : le titre seul', () => {
    expect(buildReuseCreations(p, { itemIds: [source[0]!.id], fieldKeys: [] }).creations).toEqual([{ sourceId: source[0]!.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: {} }]);
  });

  it('appréciations sur choix explicite seulement', () => {
    const { creations } = buildReuseCreations(p, { itemIds: [source[0]!.id], fieldKeys: ['personne', 'influence', 'attentes'] });
    expect(creations[0]!.fields).toEqual({ personne: NOMS.claire, influence: 'forte', attentes: 'Valider chaque jalon' });
  });

  it('un champ non reprenable demandé quand même n’est jamais copié ; un identifiant inconnu est ignoré', () => {
    const target = structuredClone(def);
    target.objectTypes.find((x) => x.key === 'partie_prenante')!.fields.find((f) => f.key === 'attentes')!.type = 'text';
    const q = plan(target);
    const { creations } = buildReuseCreations(q, { itemIds: [source[0]!.id, 'inconnu', source[3]!.id, source[4]!.id], fieldKeys: ['attentes', 'personne'] });
    expect(creations).toEqual([{ sourceId: source[0]!.id, typeKey: 'partie_prenante', title: NOMS.claire, fields: { personne: NOMS.claire } }]);
  });

  it('valeur d’une liste absente des options du projet courant : non copiée, et dite', () => {
    const target = structuredClone(def);
    const influence = target.objectTypes.find((x) => x.key === 'partie_prenante')!.fields.find((f) => f.key === 'influence')!;
    influence.options = influence.options!.filter((o) => o.key !== 'moyenne');
    const q = plan(target);
    const { creations, dropped } = buildReuseCreations(q, { itemIds: [source[0]!.id, source[2]!.id], fieldKeys: ['influence'] });
    expect(creations.map((c) => c.fields)).toEqual([{ influence: 'forte' }, {}]);
    expect(dropped).toEqual([{ sourceId: source[2]!.id, title: NOMS.octave, fieldKey: 'influence', label: 'Influence', reason: 'sa valeur n’existe pas dans la liste de ce projet' }]);
    // La valeur d'origine (une appréciation) n'est pas écrite dans le message.
    expect(JSON.stringify(dropped)).not.toMatch(/moyenne/i);
  });
});

describe('types de partie prenante du projet d’origine (relance 1)', () => {
  it('tous les types du bloc d’origine sont proposés, avec leur libellé ; pas seulement le premier', () => {
    const deux = structuredClone(def);
    const second = structuredClone(deux.objectTypes.find((t) => t.key === 'partie_prenante')!);
    second.key = 'partenaire';
    second.label = 'Partenaire';
    second.pluralLabel = 'Partenaires';
    second.refPrefix = 'PA';
    deux.objectTypes.push(second);
    const block = deux.modules!.stakeholders as { types: Record<string, unknown>[] };
    block.types.push({ ...block.types[0]!, typeKey: 'partenaire' });
    expect(resolveStakeholdersConfig(deux).issues).toEqual([]);
    const types = reuseSourceTypes(deux);
    expect(types.map((t) => [t.typeKey, t.label])).toEqual([
      ['partie_prenante', 'Parties prenantes'],
      ['partenaire', 'Partenaires'],
    ]);
    // Le plan fait avec le second type ne propose que ses éléments.
    const items = [partie(NOMS.claire, { personne: NOMS.claire }), { ...partie('Association des riverains'), typeKey: 'partenaire' }];
    const p = planStakeholderReuse({ definition: deux, config: types[1]!.config, items }, { definition: def, config: cfg, items: [] });
    expect(p.candidates.map((c) => c.title)).toEqual(['Association des riverains']);
  });

  it('méthode sans parties prenantes configurées : aucun type', () => {
    const sans = structuredClone(def);
    delete sans.modules!.stakeholders;
    expect(reuseSourceTypes(sans)).toEqual([]);
  });
});

