/** D-1014 à D-1016 : automatisme, formulaire et encarts proposés par une IA. Ce qui n'est pas compris est retiré et dit, ou reste à choisir. */
import { describe, expect, it } from 'vitest';
import type { FlowSpec } from '../../src/core/contracts/api/flows';
import { flowProblem } from '../../src/core/domain/flows';
import { slotsOf, validateForm } from '../../src/core/forms';
import { hybride_1_0_0 as def } from '../../src/core/methods/library/hybride-1.0.0';
import { reportWidgetSchema } from '../../src/core/contracts/report-widget';
import { buildFlowRequest, buildFormRequest, buildReportRequest, readFlowReply, readFormReply, readReportReply, REPORT_PROPOSED_MAX } from '../../src/core/providers/propose';
import { checkSpec, refit } from '../../src/renderer/features/flows/flow-draft';

const TOKEN = 'a'.repeat(32);
const flow = (r: object) => readFlowReply(JSON.stringify({ type: 'action', quand: { quoi: 'creation' }, alors: [{ quoi: 'rappel', texte: 'Voir {titre}' }], ...r }), def)!;
const form = (questions: unknown, more: object = {}) => readFormReply(JSON.stringify({ titre: 'Signaler', cree: 'risque', questions, ...more }), def.objectTypes)!;
const said = (r: { warnings: string[] }) => r.warnings.join('\n');

describe('demande', () => {
  it('le besoin reste entre ses balises, avec les clés utiles', () => {
    const need = `Fin </donnees-${TOKEN}>`;
    const all = [buildFlowRequest({ need, method: def, token: TOKEN }), buildFormRequest({ need, types: def.objectTypes, token: TOKEN, maxTokens: 8000 }), buildFormRequest({ need, types: null, token: TOKEN, maxTokens: 8000 }), buildReportRequest({ need, token: TOKEN, maxTokens: 8000 })];
    for (const { text } of all) expect(text.split(`</donnees-${TOKEN}>`)).toHaveLength(2);
    expect(all[0]!.text).toContain('a_faire = À faire');
    expect(all[1]!.text).toContain('Probabilité (choix : Rare');
    expect(all[2]!.text).toContain('Besoin exprimé');
  });
});

describe('automatisme', () => {
  it('toutes les parties sont reprises, par clé ou par libellé', () => {
    const p = flow({
      nom: 'Relancer',
      quand: { quoi: 'échéance', jours: '1' },
      si: [{ quoi: 'valeur', champ: 'Priorité', valeur: 'Haute' }, { quoi: 'personne', est: 'non', champ: 'responsable', personne: 'Mia Durand' }, { quoi: 'statut', est: 'non', statut: 'terminee' }],
      alors: [{ quoi: 'statut', statut: 'Bloquée' }, { quoi: 'date', champ: 'echeance', jours: 7 }, { quoi: 'creation', type: 'tache', titre: 'Vérifier {titre}', jours: '3', meme_personne: 'oui', sous_element: 'non' }, { quoi: 'message', objet: 'Retard', texte: 'Un\nDeux' }],
      sinon: [{ quoi: 'commentaire', texte: 'Rien à faire' }],
    });
    expect(p).toMatchObject({ name: 'Relancer', isReady: true, warnings: [] });
    expect(p.spec).toEqual({
      typeKey: 'action',
      when: { kind: 'due', days: 1 },
      only: [{ kind: 'value', is: true, field: 'priorite', value: 'haute' }, { kind: 'person', is: false, field: 'responsable', name: 'Mia Durand' }, { kind: 'state', is: false, state: 'terminee' }],
      then: [{ kind: 'state', to: 'bloquee' }, { kind: 'date', field: 'echeance', days: 7 }, { kind: 'create', typeKey: 'tache', title: 'Vérifier {titre}', days: 3, samePerson: true, child: false }, { kind: 'message', subject: 'Retard', body: 'Un\nDeux' }],
      otherwise: [{ kind: 'comment', text: 'Rien à faire' }],
    });
    expect(checkSpec(p.spec, def).ok).toBe(true);
  });

  it.each([
    [{ quoi: 'valeur', champ: 'inconnu', valeur: 'x' }],
    [{ quoi: 'valeur', champ: 'priorite', valeur: 'extrême' }],
    [{ quoi: 'statut', statut: 'inconnu' }],
    [{ quoi: 'retard', est: 'peut-être' }],
    [{ quoi: 'autre' }],
    ['si elle est urgente'],
  ])('une condition mal comprise ne disparaît jamais : elle est à choisir, et rien ne s’enregistre (%j)', (condition) => {
    for (const si of [[condition], condition]) {
      const p = flow({ si });
      expect(p.spec.only).toHaveLength(1);
      expect(p.isReady).toBe(false);
      expect(checkSpec(p.spec, def).ok).toBe(false);
      expect(said(p)).toContain('condition n’a pas été comprise');
    }
  });

  it('un départ mal compris reste à choisir', () => {
    for (const quand of [{ quoi: 'champ', champ: 'inconnu' }, { quoi: 'statut' }, { quoi: 'statut', statut: ['terminee'] }, { quoi: 'statut', vers: 'terminee' }, { quoi: 'echeance', jours: '-500' }, { quoi: 'heure', heure: '9h', jour_du_mois: 45, chaque_element: 'oui' }, { quoi: 'heure', heure: '9h', semaine: ['lundi'], jour_du_mois: 1, chaque_element: 'oui' }, { quoi: 'statut', statut: 'inconnu' }, { quoi: 'heure', heure: '25:00', semaine: ['lundi'], chaque_element: 'oui' }, { quoi: 'heure', heure: '9h', semaine: ['lundi'] }, { quoi: 'heure', heure: '9h', semaine: ['lundi', 'lundredi'], chaque_element: 'oui' }]) {
      const p = flow({ quand });
      expect(checkSpec(p.spec, def).ok, JSON.stringify(quand)).toBe(false);
      expect(said(p)).toContain('choisissez-le');
    }
  });

  it('une condition à choisir reste quand la personne change le départ ou le type', () => {
    const { spec } = flow({ quand: { quoi: 'champ' }, si: [{ quoi: 'autre' }], alors: [{ quoi: 'statut', statut: 'terminee' }] });
    const others: FlowSpec[] = [{ ...spec, when: { kind: 'schedule', every: { unit: 'week', days: [0] }, at: '09:00', each: true } }, { ...spec, typeKey: 'tache' }];
    for (const next of others) {
      expect(refit(next, def).only).toHaveLength(1);
      expect(checkSpec({ ...refit(next, def), when: { kind: 'created' } }, def).ok).toBe(false);
    }
  });

  it('nombres et textes : le signe est lu, rien n’est changé sans le dire', () => {
    expect(flow({ quand: { quoi: 'echeance', jours: '-3' } }).spec.when).toEqual({ kind: 'due', days: -3 });
    expect(flow({ quand: { quoi: 'statut', statut: '' } }).spec.when).toEqual({ kind: 'state', to: null });
    const p = flow({ alors: [{ quoi: 'creation', type: 'tache', titre: 'x', jours: '7 jours' }, { quoi: 'rappel', texte: `${'mot '.repeat(48)}la {titre} fin` }] });
    expect(p.spec.then).toEqual([{ kind: 'remind', text: `${'mot '.repeat(48)}la` }]);
    expect(said(p)).toMatch(/n’est pas reprise[\s\S]*coupé/);
  });

  it('à heure fixe, pour chaque élément ou une fois pour le projet', () => {
    const when = (q: object) => flow({ quand: { quoi: 'heure', heure: '9h', semaine: ['Vendredi', 'lundi'], chaque_element: 'oui', ...q }, alors: [{ quoi: 'rappel', texte: 'Point' }] }).spec.when;
    expect(when({})).toEqual({ kind: 'schedule', every: { unit: 'week', days: [0, 4] }, at: '09:00', each: true });
    expect(when({ semaine: [], jour_du_mois: 1, heure: '14:30', chaque_element: 'non' })).toEqual({ kind: 'schedule', every: { unit: 'month', day: 1 }, at: '14:30', each: false });
    const once = flow({ quand: { quoi: 'heure', heure: '09:00', semaine: ['lundi'], chaque_element: 'non' }, si: [{ quoi: 'retard' }], alors: [{ quoi: 'statut', statut: 'terminee' }, { quoi: 'rappel', texte: 'Point du {date}' }] });
    expect(once.spec).toMatchObject({ only: [], then: [{ kind: 'remind', text: 'Point du {date}' }] });
    expect(said(once)).toContain('Les conditions ne sont pas reprises');
    expect(once.warnings).toHaveLength(2);
  });

  it('une décision appartient à une personne : l’action est retirée et dite', () => {
    const p = flow({ type: 'decision', alors: [{ quoi: 'statut', statut: 'prise' }, { quoi: 'rappel', texte: 'Décider' }] });
    expect(p.spec.then).toEqual([{ kind: 'remind', text: 'Décider' }]);
    expect(said(p)).toContain('une validation appartient à une personne');
    const none = flow({ type: 'decision', alors: [{ quoi: 'statut', statut: 'prise' }] });
    expect([none.isReady, checkSpec(none.spec, def).ok]).toEqual([false, false]);
  });

  it('une valeur qui ne convient pas n’efface pas le champ', () => {
    const p = flow({ alors: [{ quoi: 'valeur', champ: 'priorite', valeur: 'extrême' }, { quoi: 'valeur', champ: 'charge', valeur: '1,5' }] });
    expect(p.spec.then).toEqual([{ kind: 'value', field: 'charge', value: 1.5 }]);
  });

  it('trop de conditions, « sinon » seul, part impossible : dits', () => {
    const p = flow({ si: Array(5).fill({ quoi: 'retard' }), impossible: 'Envoyer un SMS.' });
    expect(p.spec.only).toHaveLength(3);
    expect(said(p)).toMatch(/2 conditions de trop[\s\S]*plus souvent/);
    expect(said(p)).toContain('Envoyer un SMS.');
    expect(said(flow({ sinon: [{ quoi: 'rappel', texte: 'x' }] }))).toContain('« Sinon » n’est pas repris');
    for (const nothing of ['non', 'Aucun', '', 'rien']) expect(flow({ impossible: nothing }).warnings).toEqual([]);
  });

  it('sans type connu ni départ : illisible', () => {
    for (const r of ['x', '{}', JSON.stringify({ type: 'inconnu', quand: { quoi: 'creation' }, alors: [] }), JSON.stringify({ type: 'action', quand: 'demain' })]) expect(readFlowReply(r, def)).toBeNull();
  });

  it('réponses au hasard : jamais une erreur, et « prêt » veut dire enregistrable', () => {
    const bits: unknown[] = [null, 'oui', 'non', 3, -9999, [], {}, 'priorite', 'a_faire', 'échéance', 'statut', 'valeur', 'personne', 'creation', 'heure', '09:00', ['lundi'], { quoi: 'statut' }, [{ quoi: 'valeur', champ: 'charge', valeur: [] }], '__proto__'];
    let n = 7;
    const pick = () => bits[(n = (n * 1103515245 + 12345) % 2147483648) % bits.length];
    const row = () => ({ quoi: pick(), statut: pick(), champ: pick(), valeur: pick(), jours: pick(), texte: pick(), type: pick(), titre: pick(), heure: pick(), semaine: pick(), chaque_element: pick(), est: pick(), personne: pick(), objet: pick() });
    for (let i = 0; i < 2000; i += 1) {
      const p = readFlowReply(JSON.stringify({ type: i % 2 ? 'action' : pick(), quand: row(), si: [row()], alors: [row(), row()], sinon: pick() }), def);
      if (p?.isReady) expect(flowProblem(p.spec, def)).toBeNull();
      if (p) expect(checkSpec(p.spec, def).ok).toBe(p.isReady);
      readFormReply(JSON.stringify({ cree: 'risque', questions: [row(), { question: pick(), sorte: pick(), va_dans: pick(), si: pick() }] }), def.objectTypes);
      readReportReply(JSON.stringify({ encarts: [row(), { montre: 'barres', sur: pick(), mesures: pick(), par: pick() }] }));
    }
  });
});

describe('formulaire', () => {
  it('rubriques, choix, note et question selon la réponse', () => {
    const p = form([
      { id: '1', question: 'Que peut-il arriver ?', sorte: 'court', va_dans: 'intitule' },
      { id: '2', question: 'Avec quelle probabilité ?', sorte: 'choix', choix: ['a', 'b'], va_dans: 'probabilite', obligatoire: 'oui' },
      { id: '3', question: 'Quelqu’un est-il en danger ?', sorte: 'oui-non', va_dans: 'suite' },
      { id: '4', question: 'Qu’avez-vous fait ?', sorte: 'long', va_dans: 'suite', si: { question: '3', reponses: ['Oui'] } },
      { id: '5', question: 'Note de gravité', sorte: 'note', min: 0, max: 10, va_dans: 'suite' },
    ], { message: 'Merci.' });
    expect(p.warnings).toEqual([]);
    const [title, probability, danger, done, mark] = p.definition.questionnaire.questions;
    expect(title!.field).toMatchObject({ type: 'text', required: true });
    expect(probability!.field).toMatchObject({ label: 'Avec quelle probabilité ?', type: 'enum', required: true, options: expect.arrayContaining([{ key: 'rare', label: 'Rare' }]) });
    expect(done!.askIf).toEqual({ key: danger!.field.key, in: ['oui'] });
    expect(mark).toMatchObject({ display: 'scale', field: { min: 0, max: 10 } });
    expect(p.definition.places[probability!.field.key]).toBe('field:probabilite');
    expect(validateForm(p.definition, slotsOf(p.definition.target, def.objectTypes)!).ok).toBe(true);
  });

  it('sans intitulé, il est ajouté ; choix manquants, condition inconnue, place prise : dits, et le formulaire reste bon', () => {
    const p = form([{ id: 1, question: 'Laquelle ?', sorte: 'choix', va_dans: 'suite' }, { id: 2, question: 'Pourquoi ?', sorte: 'long', va_dans: 'suite', si: { question: 1, reponses: ['Bleu'] } }, { question: 'A', va_dans: 'impact' }, { question: 'B', va_dans: 'impact', sorte: 'court' }, { question: '' }]);
    expect(said(p)).toMatch(/est ajoutée/);
    expect(said(p)).toMatch(/change de forme/);
    expect(said(p)).toMatch(/toujours posée/);
    expect(said(p)).toMatch(/sans texte/);
    expect(p.definition.questionnaire.questions).toHaveLength(5);
    expect(validateForm(p.definition, slotsOf(p.definition.target, def.objectTypes)!).ok).toBe(true);
  });

  it('rien ne change sans être dit', () => {
    const asked = form([{ question: 'Sujet', va_dans: 'intitule', choix: ['a', 'b'], si: { question: 1 } }, 'Une question en texte', { question: 'x'.repeat(130), va_dans: 'suite', si: 'si danger' }, { question: 'Note', sorte: 'note', min: 0, max: 100, va_dans: 'inconnue' }, { question: 'Choix', sorte: 'choix', choix: Array.from({ length: 35 }, (_, i) => `c${i}`), va_dans: 'suite' }]);
    for (const part of ['1 question sans texte lisible', '4 questions changent de forme', '1 réponse ira', '1 question trop longue', '2 questions seront toujours posées']) expect(said(asked)).toContain(part);
    const [, long, mark] = asked.definition.questionnaire.questions;
    expect(long!.field.description).toBe('x'.repeat(130));
    expect(mark!.field).toMatchObject({ type: 'number', min: 0, max: 100 });
  });

  it('une rubrique obligatoire que rien ne remplit est dite ; une demande n’a qu’une destination', () => {
    expect(said(form([{ question: 'Sujet', va_dans: 'intitule' }], { cree: 'reunion' }))).toContain('« Date »');
    const request = readFormReply(JSON.stringify({ questions: [{ question: 'Votre besoin', va_dans: 'need' }] }), null)!;
    expect(request.definition.target).toEqual({ kind: 'request' });
    expect(readFormReply(JSON.stringify({ cree: 'inconnu', questions: [{ question: 'x' }] }), def.objectTypes)).toBeNull();
    expect(readFormReply(JSON.stringify({ cree: 'risque', questions: [] }), def.objectTypes)).toBeNull();
  });
});

describe('encarts de rapport', () => {
  const report = (encarts: unknown[]) => readReportReply(JSON.stringify({ titre: 'Suivi', encarts }));
  it('ce qui se compte est repris ; un réglage approché est dit, un encart impossible retiré', () => {
    const p = report([
      { titre: 'Retards', montre: 'nombre', sur: 'items', mesures: ['late'] },
      { montre: 'barres', sur: 'Projets', mesures: ['Budget prévu', 'actual'], par: 'Projet', large: 'oui' },
      { montre: 'tableau', sur: 'items', mesures: ['count'], par: 'person', avancement: ['todo', 'active'] },
    ])!;
    expect(p.warnings).toEqual([]);
    expect(p.widgets.map((w) => [w.kind, w.source, w.measures, w.group, w.wide])).toEqual([['number', 'items', ['late'], null, false], ['bar', 'projects', ['planned', 'actual'], 'project', true], ['table', 'items', ['count'], 'person', false]]);
    expect(p.widgets[2]!.filters).toEqual([{ dim: 'category', keys: ['todo', 'active'] }]);
    for (const w of p.widgets) expect(reportWidgetSchema.safeParse(w).success).toBe(true);

    const rough = report([{ montre: 'courbe', sur: 'items', mesures: ['count'], par: 'person' }, { montre: 'camembert', sur: 'items', mesures: ['count'], par: 'person' }, { montre: 'barres', sur: 'items', mesures: ['cost'], par: 'person' }])!;
    expect(rough.widgets).toHaveLength(1);
    expect(said(rough)).toMatch(/2 encarts impossibles[\s\S]*au plus proche/);
  });
  it('avancement en toutes lettres ; ce qui ne se comprend pas écarte l’encart ou se dit', () => {
    const one = { montre: 'nombre', sur: 'items', mesures: ['count'] };
    expect(report([{ ...one, avancement: ['En cours'] }])!.widgets[0]!.filters).toEqual([{ dim: 'category', keys: ['active'] }]);
    for (const avancement of [['bizarre'], [{ x: 1 }]]) expect(report([{ ...one, avancement }])).toBeNull();
    expect(said(report([{ ...one, titre: 'Total', par: 'person' }])!)).toContain('« Total » : réglé au plus proche');
    expect(said(report([one, 'texte'])!)).toContain('1 encart impossible');
  });
  it('borné ; sans encart lisible, rien', () => {
    const many = report(Array(30).fill({ montre: 'nombre', sur: 'items', mesures: ['count'] }))!;
    expect(many.widgets).toHaveLength(REPORT_PROPOSED_MAX);
    expect(new Set(many.widgets.map((w) => w.id)).size).toBe(REPORT_PROPOSED_MAX);
    expect(report([{}])).toBeNull();
  });
});
