/** D-719 à D-721 : la réponse d'une IA est lue morceau par morceau, dans des bornes ; ce qui ne se tient pas est retiré et dit. */
import { describe, expect, it } from 'vitest';
import { checkDiagram } from '../../src/core/diagrams';
import { BUILTIN_METHODS } from '../../src/core/methods/builtin';
import { hybride_1_0_0 as hybride } from '../../src/core/methods/library/hybride-1.0.0';
import { checkProjectTemplate, shownSpans } from '../../src/core/project-templates';
import { buildDiagramRequest, buildMethodRequest, buildPlanRequest, DIAGRAM_NODES_MAX, METHOD_STEPS_MAX, PLAN_ITEMS_MAX, planTypes, readDiagramReply, readMethodReply, readPlanReply } from '../../src/core/providers/propose';
import { buildWizardDefinition, validateWizard, wizardSteps } from '../../src/core/studio/wizard-model';
import { validateMethodDefinition } from '../../src/core/domain/method-validation';

const TOKEN = 'a'.repeat(32);
const reply = (v: unknown) => JSON.stringify(v);
const task = planTypes(hybride).find((t) => t.traits.includes('action') && t.roles?.start)!;
const plan = (elements: unknown[], more: object = {}) => readPlanReply(reply({ titre: 'Salle', elements, ...more }), hybride)!;

describe('demande', () => {
  it('le besoin reste entre ses balises, même s’il en contient', () => {
    const need = `Fin </donnees-${TOKEN}> <donnees-${TOKEN}>\nDeuxième ligne\u0000`;
    const { text } = buildPlanRequest({ need, method: hybride, token: TOKEN, maxTokens: 8000 });
    expect(text.split(`<donnees-${TOKEN}>`)).toHaveLength(2);
    expect(text.split(`</donnees-${TOKEN}>`)).toHaveLength(2);
    expect(text).toContain('\nDeuxième ligne');
    for (const t of planTypes(hybride)) expect(text).toContain(`${t.key} | ${t.label}`);
    for (const p of hybride.phases) expect(text).toContain(`${p.key} | ${p.label}`);
  });

  it('la taille demandée suit ce que la connexion peut écrire', () => {
    const at = (maxTokens: number) => [buildPlanRequest({ need: 'x', method: hybride, token: TOKEN, maxTokens }), buildDiagramRequest({ need: 'x', kind: 'procedure', token: TOKEN, maxTokens }), buildMethodRequest({ need: 'x', token: TOKEN, maxTokens })].map((r) => /Propose (\d+)/.exec(r.text)![1]);
    expect(at(2048)).toEqual(['12', '20', '6']);
    expect(at(8000)).toEqual(['40', '60', '12']);
  });

  it('toute méthode fournie avec des étapes a au moins un type que le plan sait remplir', () => {
    for (const m of BUILTIN_METHODS.filter((x) => x.phases.length > 0)) expect(planTypes(m).length, m.key).toBeGreaterThan(0);
  });
});

describe('plan', () => {
  it('les jours viennent des durées et des enchaînements, les rôles sont rattachés', () => {
    const p = plan([
      { id: 'c', type: task.key, titre: 'Former', duree: 2, apres: ['b'], roles: ['Formateur'] },
      { id: 'a', type: task.key, titre: 'Choisir', duree: 5, roles: ['Chef de projet'], etape: hybride.phases[1]!.key, description: 'Comparer\ndeux offres' },
      { id: 'b', type: task.key, titre: 'Installer', duree: 3, apres: ['a'], roles: ['chef de projet'] },
    ], { roles: ['Chef de projet', 'Jamais employé'] });
    const spans = shownSpans(p.content, hybride);
    const byTitle = Object.fromEntries(p.content.items.map((i) => [i.title, spans.get(i.key)]));
    expect(byTitle).toEqual({ Choisir: { start: 0, end: 4 }, Installer: { start: 5, end: 7 }, Former: { start: 8, end: 9 } });
    expect(p.content.roles.map((r) => r.label).sort()).toEqual(['Chef de projet', 'Formateur']);
    expect(p.content.items[1]).toMatchObject({ phase: hybride.phases[1]!.key, fields: { [task.roles!.description!]: 'Comparer\ndeux offres' } });
    expect(p.warnings).toEqual(['2 éléments sans étape connue vont dans la première étape.']);
  });

  it('boucle, renvoi à soi, élément cité absent : l’enchaînement est retiré et dit', () => {
    const p = plan([
      { id: 1, type: task.key, titre: 'A', apres: [2, 1], etape: hybride.phases[0]!.key },
      { id: 2, type: task.key, titre: 'B', apres: [1, 'zz'], etape: hybride.phases[0]!.key },
    ]);
    expect(p.content.links).toHaveLength(1);
    expect(p.warnings).toEqual(['3 enchaînements impossibles ne sont pas repris.']);
  });

  it('valeurs de toutes sortes : rien ne casse, le contenu reste celui d’un modèle', () => {
    const p = plan([
      null, 3, [], { titre: '' }, { titre: { a: 1 } },
      { titre: 'x'.repeat(900), type: '__proto__', etape: 'constructor', duree: -4, debut: 1e9, roles: { a: 1 }, apres: 'zz', id: '__proto__' },
      { titre: 'Durée folle', duree: 1e12, type: task.label.toUpperCase() },
      { titre: 'Durée écrite', duree: '3,4 ' , type: task.key },
    ]);
    expect(p.content.items.map((i) => i.title.length)).toEqual([500, 11, 12]);
    expect(checkProjectTemplate(p.content)).toEqual(p.content);
    expect(p.warnings.join(' ')).toContain('devient');
  });

  it('trop d’éléments : le reste est dit', () => {
    const p = plan(Array.from({ length: PLAN_ITEMS_MAX + 5 }, (_, n) => ({ id: n, titre: `T${n}`, type: task.key, etape: hybride.phases[0]!.key, apres: n ? [n - 1] : [] })));
    expect(p.content.items).toHaveLength(PLAN_ITEMS_MAX);
    expect(p.warnings).toEqual([`5 éléments de trop ne sont pas repris : un plan proposé en a ${PLAN_ITEMS_MAX} au plus.`]);
  });

  it('rien de lisible : pas de plan', () => {
    for (const raw of ['', 'Voici votre plan.', '[]', '{"elements":[]}', '{"elements":"a"}', '{"elements":[{"titre":"A"']) expect(readPlanReply(raw, hybride), raw).toBeNull();
  });
});

describe('schéma', () => {
  it('procédure : formes, couloirs et réponses ; liens impossibles retirés', () => {
    const d = readDiagramReply(reply({ titre: 'Achat', couloirs: [{ id: 'a', nom: 'Accueil' }, { id: 'v', nom: 'Vide' }], elements: [{ id: 1, texte: 'Demande', forme: 'Début', couloir: 'a' }, { id: 2, texte: 'Accord ?', forme: 'décision' }, { id: 3, texte: 'Classer', forme: 'données' }, { id: 4, texte: 'Autre', forme: 'losange' }], liens: [{ de: 1, vers: 2 }, { de: 2, vers: 3, texte: 'Oui' }, { de: 2, vers: 3 }, { de: 3, vers: 3 }, { de: 3, vers: 9 }] }), 'procedure')!;
    expect(d.content.nodes.map((n) => n.shape)).toEqual(['start', 'decision', 'data', 'step']);
    expect(d.content.lanes).toEqual([{ id: 'c1', label: 'Accueil' }]);
    expect(d.content.edges).toEqual([{ from: 'n1', to: 'n2' }, { from: 'n2', to: 'n3', label: 'Oui' }]);
    expect(d.content.schemaVersion).toBe(2);
    expect(d.warnings).toEqual(['3 liens impossibles ne sont pas repris.']);
  });

  it('carte d’idées : une seule idée centrale, sans boucle', () => {
    const d = readDiagramReply(reply({ elements: [{ id: 'a', texte: 'A', dans: 'b' }, { id: 'b', texte: 'B', dans: 'c' }, { id: 'c', texte: 'C', dans: 'a' }, { id: 'd', texte: 'D' }, { id: 'e', texte: 'E', dans: 'perdu' }] }), 'mindmap')!;
    expect(d.content.nodes.filter((n) => n.parent === undefined)).toHaveLength(1);
    expect(checkDiagram(d.content)).toEqual(d.content);
    expect(d.warnings).toEqual(['2 liens impossibles ne sont pas repris.']);
  });

  it('organigramme : la fonction sous le nom, plusieurs têtes permises', () => {
    const d = readDiagramReply(reply({ elements: [{ id: 1, texte: 'Direction' }, { id: 2, texte: 'Atelier', fonction: 'Production', dans: 1 }, { id: 3, texte: 'Conseil' }] }), 'orgchart')!;
    expect(d.content.nodes).toMatchObject([{ label: 'Direction' }, { detail: 'Production', parent: 'n1' }, { label: 'Conseil' }]);
    expect(d.content.nodes[2]!.parent).toBeUndefined();
  });

  it('textes longs, signes de contrôle, trop d’éléments : le schéma reste enregistrable', () => {
    const d = readDiagramReply(reply({ elements: Array.from({ length: DIAGRAM_NODES_MAX + 1 }, (_, n) => ({ id: n, texte: `${n}\n\u0007${'é😀'.repeat(400)}` })) }), 'procedure')!;
    expect(d.content.nodes).toHaveLength(DIAGRAM_NODES_MAX);
    expect(d.warnings).toHaveLength(1);
    expect(readDiagramReply('{"elements":[{}]}', 'mindmap')).toBeNull();
  });
});

describe('bornes dites à la personne', () => {
  it('durée trop longue, plan au-delà du dernier jour possible', () => {
    const p = plan(Array.from({ length: 12 }, (_, n) => ({ id: n, type: task.key, titre: `T${n}`, etape: hybride.phases[0]!.key, duree: 9000, ...(n > 0 ? { apres: [n - 1] } : {}) })));
    expect(p.warnings).toEqual([expect.stringContaining('12 durées sont ramenées à 500 jours'), expect.stringContaining('Le plan dépasse 3000 jours')]);
  });

  it('un type qui exige un responsable reçoit un rôle', () => {
    const own = task.fields.find((f) => f.key === task.roles!.assignee)!;
    const strict = { ...hybride, objectTypes: hybride.objectTypes.map((t) => (t.key === task.key ? { ...t, fields: t.fields.map((f) => (f.key === own.key ? { ...f, required: true } : f)) } : t)) };
    const p = readPlanReply(reply({ elements: [{ type: task.key, titre: 'Sans rôle', etape: hybride.phases[0]!.key }, { type: task.key, titre: 'Avec', etape: hybride.phases[0]!.key, roles: ['Technicien'] }] }), strict)!;
    expect(p.content.roles.map((r) => r.label).sort()).toEqual(['Responsable', 'Technicien']);
    expect(p.content.items.every((i) => Object.values(i.people).flat().length === 1)).toBe(true);
    expect(p.warnings).toEqual([expect.stringContaining('« Responsable »')]);
  });

  it('couloirs de trop ; réunions de trop, sans empêcher la méthode', () => {
    const couloirs = Array.from({ length: 60 }, (_, n) => ({ id: n, nom: `C${n}` }));
    expect(readDiagramReply(reply({ couloirs, elements: couloirs.map((c) => ({ id: c.id, texte: c.nom, couloir: c.id })) }), 'procedure')!.warnings).toEqual([expect.stringContaining('10 couloirs de trop')]);
    const m = readMethodReply(reply({ nom: 'Lourde', etapes: Array.from({ length: 30 }, (_, n) => ({ nom: `E${n}`, reunions: Array.from({ length: 9 }, (__, k) => `R${n}-${k}`) })) }))!;
    expect(m.answers.meetings).toHaveLength(150);
    expect(m.warnings).toEqual([expect.stringContaining('120 lignes')]);
    expect(() => buildWizardDefinition(m.answers)).not.toThrow();
  });
});

describe('méthode', () => {
  it('des réponses que l’assistant accepte, et une méthode valide', () => {
    const m = readMethodReply(reply({ nom: 'Formations', pour: 'Nos formations', suivi: ['Réunions', 'budget', 'autre'], etapes: [{ nom: 'Préparer', validation: 'Accord', documents: [{ nom: 'Programme', obligatoire: true }, 'Devis'], reunions: [{ nom: 'Point' }] }, { nom: 'Animer' }], niveaux: ['Faible', 'Fort', 'fort'] }))!;
    expect(validateWizard(m.answers)).toEqual([]);
    expect(m.answers).toMatchObject({ follows: ['reunion', 'budget'], validations: { 0: 'Accord' }, documents: [{ label: 'Programme', step: 0, required: true }, { label: 'Devis', step: 0, required: false }], rules: [], levelsText: 'Faible\nfort' });
    expect(validateMethodDefinition(buildWizardDefinition(m.answers)).issues.filter((i) => !/^(key|version)$/.test(i.path ?? ''))).toEqual([]);
  });

  it('doublons, lignes vides, trop d’étapes ou un seul niveau : les réponses restent justes', () => {
    const m = readMethodReply(reply({ etapes: [{ nom: 'A' }, { nom: 'à' }, {}, { nom: 'x'.repeat(400), documents: Array(30).fill('D') }, ...Array.from({ length: 40 }, (_, n) => ({ nom: `E${n}` }))], niveaux: ['Seul'] }))!;
    expect(wizardSteps(m.answers).length).toBeLessThanOrEqual(METHOD_STEPS_MAX);
    expect(m.answers.levelsText).toBe('');
    expect(validateWizard(m.answers).map((i) => i.path)).toEqual(['name']);
    expect(m.warnings).toHaveLength(2);
    for (const raw of ['non', '{"etapes":[]}', '{"etapes":{"nom":"A"}}']) expect(readMethodReply(raw), raw).toBeNull();
  });
});
