/**
 * Ce que l'assistant reçoit pour répondre juste : date du jour, retards comptés comme l'application, date limite d'une
 * décision, champs courts gardés sur le poste, compteurs lisibles, suite d'une conversation. Demandes réelles contre une IA
 * simulée, avec et sans masquage.
 */
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AskInput } from '../../src/core/contracts/api/providers';
import { messageOf, startIaStation, type IaStation } from '../helpers/ia-en-ligne';

const TODAY = '2026-12-24';
let ia: IaStation;
let app: BackendApp;

beforeAll(async () => {
  ia = await startIaStation();
});
afterAll(() => ia.stop());
beforeEach(async () => {
  app = await ia.open({ clock: () => new Date(`${TODAY}T10:00:00`) });
});
afterEach(() => ia.close());

const project = async (name: string, methodKey = 'builtin.simple') => (await app.call('projects.create', { name, methodKey })).id;
const item = (projectId: string, typeKey: string, title: string, fields: Record<string, string | number> = {}) => app.call('items.create', { projectId, typeKey, title, fields });
const ask = (configId: string, projectId: string, typeKeys: string[], question = 'Où en est le projet ?'): AskInput => ({ configId, assistant: 'project', task: 'project.question', projectId, perimeter: { typeKeys }, question });
const askAll = (configId: string, question: string, history?: unknown): AskInput => ({ configId, assistant: 'portfolio', task: 'portfolio.question', question, ...(history ? { history } : {}) }) as AskInput;
const sent = async (input: AskInput) => messageOf((await app.call('providers.askPreview', input)).request.body);
const lineOf = (text: string, title: string) => text.split('\n').find((l) => l.startsWith('[') && l.includes(title)) ?? '';

describe('assistant-5 : date du jour et retards', () => {
  it('« Projet » : la date du jour part, et « en retard » suit la règle de l’application', async () => {
    const p = await project('Refonte');
    await item(p, 'action', 'Relancer le devis', { echeance: '2026-12-01' });
    await item(p, 'action', 'Livrer ce jour', { echeance: TODAY });
    const done = await item(p, 'action', 'Clore le lot', { echeance: '2026-11-01' });
    await app.call('items.transition', { id: done.id, rev: done.rev, to: 'terminee' });
    const text = await sent(ask(await ia.connect(), p, ['action']));
    expect(text).toContain(`Date du jour : ${TODAY}`);
    expect(lineOf(text, 'Relancer le devis')).toContain('échéance : 2026-12-01 | en retard');
    expect(lineOf(text, 'Livrer ce jour')).not.toContain('en retard');
    expect(lineOf(text, 'Clore le lot')).not.toContain('en retard');
  });

  it('« Remplir un champ » : la date du jour part, jamais masquée', async () => {
    const p = await project('Refonte');
    const it1 = await item(p, 'action', 'Relancer le devis');
    const id = await ia.connect({ online: true });
    const preview = await app.call('assistantFill.preview', { configId: id, itemId: it1.id, fieldKey: 'echeance', instruction: 'dans deux semaines' });
    expect(messageOf(preview.request.body)).toContain(`Date du jour : ${TODAY}`);
  });
});

describe('assistant-18 : date limite d’une décision', () => {
  it('« Projet » et « Tous les projets » : la date limite part, « en retard » si elle est passée et la décision encore à prendre', async () => {
    const p = await project('Refonte');
    await item(p, 'decision', 'Choisir l’hébergeur', { date_limite: '2026-12-10' });
    await item(p, 'decision', 'Valider la charte', { date_limite: '2027-01-15' });
    const id = await ia.connect();
    const text = await sent(ask(id, p, ['decision']));
    expect(lineOf(text, 'hébergeur')).toContain('à décider avant le : 2026-12-10 | en retard');
    expect(lineOf(text, 'charte')).toContain('à décider avant le : 2027-01-15');
    expect(lineOf(text, 'charte')).not.toContain('en retard');
    const all = (await sent(askAll(id, 'Quel hébergeur ?'))).split('\n');
    const pending = all.find((l) => l.startsWith('[E-') && l.includes('hébergeur'))!;
    expect(pending).toContain('décision en attente, à décider avant le 2026-12-10');
    expect(pending.match(/en retard/g)).toHaveLength(1);
    const found = all.find((l) => l.startsWith('[T-') && l.includes('hébergeur'))!;
    expect(found).toContain('à décider avant le : 2026-12-10 | en retard');
  });
});

describe('assistant-19 : un champ court n’est pas un texte long', () => {
  it('« Textes longs » coché : l’extrait d’un texte long part, jamais celui d’un champ court ni du titre d’un point', async () => {
    const p = await project('Refonte');
    await item(p, 'decision', 'Choix technique', { personnes_consultees: 'Avis du service zirconium rendu lundi' });
    await item(p, 'action', 'Préparer la salle', { description: 'Prévoir le zirconium pour la démonstration' });
    const m = (await app.call('meetings.schedule', { projectId: p, title: 'Comité', date: '2026-12-20' })).meeting;
    await app.call('meetings.addAgendaPoint', { meetingId: m.id, title: 'Budget zirconium détaillé' });
    const id = await ia.connect({ classes: ['project.long-text'] });
    const text = await sent(askAll(id, 'zirconium'));
    const found = (title: string) => text.split('\n').find((l) => l.startsWith('[T-') && l.includes(title)) ?? 'absent';
    expect(found('Préparer la salle')).toContain('extrait : Prévoir le zirconium pour la démonstration');
    // Trouvés tous les deux, mais sans extrait.
    for (const title of ['Choix technique', 'Comité']) {
      expect(found(title)).toMatch(/^\[T-/);
      expect(found(title)).not.toContain('extrait');
    }
    expect(text).not.toContain('Avis du service');
    expect(text).not.toContain('Budget zirconium détaillé');
  });

  it('la recherche trouve et classe comme avant : champ court comme une description', async () => {
    const p = await project('Refonte');
    await item(p, 'decision', 'Choix technique', { personnes_consultees: 'Avis du service zirconium' });
    await item(p, 'action', 'Préparer la salle', { description: 'Prévoir le zirconium' });
    const r = await app.call('search.run', { query: 'zirconium' });
    expect(r.hits.map((h) => h.title).sort()).toEqual(['Choix technique', 'Préparer la salle']);
    expect(r.hits.find((h) => h.title === 'Choix technique')).toMatchObject({ snippet: 'Avis du service zirconium' });
  });
});

describe('assistant-4 : compteurs et zéros lisibles, montants masqués', () => {
  it('un zéro n’est pas un montant connu ; un compteur égal à un montant du projet reste lisible, ce montant reste masqué ailleurs', async () => {
    const p = await project('Refonte', 'builtin.phases');
    await item(p, 'ligne_budgetaire', 'Câbles à 3 euros, lot 3', { montant_prevu: 3, montant_engage: 0, montant_realise: 0 });
    for (const n of ['un', 'deux', 'trois']) await item(p, 'action', `Tâche ${n}`, { echeance: '2026-12-01' });
    await item(p, 'action', 'éléments en retard : 3 000 et éléments en retard : 35', {});
    await item(p, 'ligne_budgetaire', 'Autre lot', { montant_prevu: 35 });
    await item(p, 'ligne_budgetaire', 'Grand lot', { montant_prevu: 3000 });
    const text = await sent(askAll(await ia.connect({ online: true }), 'Où en est la tâche ? éléments en retard'));
    const line = text.split('\n').find((l) => l.startsWith('[P-1]'))!;
    expect(line).toContain('éléments en retard : 3');
    expect(line).toContain('éléments bloqués : 0');
    expect(line).toContain('décisions en attente : 0');
    expect(line).toMatch(/avancement : 0 % \(0 terminés sur \d+\)/);
    expect(line).toMatch(/étape 1 sur \d+ : /);
    expect(line).not.toContain('Montant');
    // Les mêmes nombres, écrits ailleurs, restent masqués.
    const titled = text.split('\n').filter((l) => l.includes('Câbles') || l.includes('et éléments en retard'));
    expect(titled.length).toBeGreaterThan(0);
    for (const l of titled) expect(l).not.toMatch(/\b3\b|3[ \u00A0]?000|\b35\b/);
  });

  it('« Projet » : le zéro d’une ligne de budget n’efface pas les zéros du texte', async () => {
    const p = await project('Refonte', 'builtin.phases');
    await item(p, 'ligne_budgetaire', 'Serveurs', { montant_prevu: 5000, montant_engage: 0 });
    await item(p, 'action', 'Atteindre 0 réserve avant le 5000e dossier et 5000 pages');
    const text = await sent(ask(await ia.connect({ online: true }), p, ['action']));
    expect(text).toContain('Atteindre 0 réserve');
    expect(text).not.toContain('5000 pages');
  });
});

describe('assistant-8 : suite d’une conversation avec « Tous les projets »', () => {
  const seed = async () => {
    const p = await project('Refonte');
    const copil = (await app.call('meetings.schedule', { projectId: p, title: 'Comité de pilotage', date: '2026-12-29' })).meeting;
    const mail = await item(p, 'action', 'Migrer la messagerie', { echeance: '2027-01-10' });
    return { p, copil, mail };
  };

  it('la question de suite cherche aussi avec les questions précédentes, après la question posée', async () => {
    await seed();
    const id = await ia.connect();
    const history = [{ question: 'Où en est le comité de pilotage ?', answer: 'Le comité est planifié [T-1].' }];
    const next = await sent(askAll(id, 'Et à quelle date se tient-il ?', history));
    expect(next.split('\n').find((l) => l.startsWith('[T-1]'))).toContain('Comité de pilotage');
    // Un autre sujet : ce qui répond à la question posée passe devant.
    const other = await sent(askAll(id, 'Qui migre la messagerie ?', history));
    expect(other.split('\n').find((l) => l.startsWith('[T-1]'))).toContain('Migrer la messagerie');
  });

  it('les repères d’une réponse passée deviennent la référence et le titre d’alors', async () => {
    await seed();
    const id = await ia.connect();
    const history = [{
      question: 'Où en est le comité de pilotage ?',
      answer: 'Voir T-1 et [P-1]. Rien pour [T-12] ni T-10.',
      sources: [{ ref: 'T-1', label: 'Refonte · R-1 Comité de pilotage' }, { ref: 'P-1', label: 'Refonte' }],
    }];
    const text = await sent(askAll(id, 'Qui migre la messagerie ?', history));
    const past = text.split('\n').find((l) => l.startsWith('Réponse précédente'))!;
    expect(past).toContain('Voir « Refonte · R-1 Comité de pilotage » et « Refonte ».');
    expect(past).not.toMatch(/\[?[TP]-\d+/);
    // Repère sans source connue : retiré, jamais laissé pour un autre élément.
    expect(past).toContain('Rien pour (élément cité plus tôt)');
  });

  it('vers une IA en ligne, les noms d’un titre repris dans l’historique restent masqués', async () => {
    await app.call('people.add', { name: 'Odile Vasseur' });
    await seed();
    const id = await ia.connect({ online: true });
    const text = await sent(askAll(id, 'Et ensuite ?', [{ question: 'Qui relance ?', answer: 'Voir T-1.', sources: [{ ref: 'T-1', label: 'Refonte · A-2 Rappeler Odile Vasseur' }] }]));
    expect(text).toContain('A-2 Rappeler Personne');
    expect(text).not.toContain('Vasseur');
  });
});

describe('assistant-20 : « Réunion — actions » compte les jours à partir d’une date dite', () => {
  const REPORT = 'Mia envoie le devis avant vendredi.';
  const meeting = async (projectId: string) => (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-18' })).meeting.id;
  const input = (configId: string, projectId: string, sourceItemId?: string) => ({ configId, projectId, assistant: 'meeting-actions' as const, targetTypeKey: 'action', text: REPORT, ...(sourceItemId ? { sourceItemId } : {}) });

  it('réunion choisie : sa date part avant le compte rendu, et l’aperçu la nomme', async () => {
    const p = await project('Refonte');
    const id = await ia.connect({ online: true, assistants: ['meeting-actions'] });
    const demand = input(id, p, await meeting(p));
    const preview = await app.call('providers.preview', demand);
    expect(messageOf(preview.request.body)).toBe(`Date de la réunion : 2026-12-18\n\nCompte rendu :\n\n${REPORT}`);
    expect(preview.dataSent).toContain('la date de la réunion choisie : 2026-12-18');
    const run = await app.call('providers.run', { ...demand, fingerprint: preview.fingerprint });
    expect(ia.bodies().at(-1)).toBe(preview.request.body);
    expect(run.run.outcome).toBeDefined();
  });

  it('aucune réunion choisie : la date du jour part, et l’aperçu la nomme', async () => {
    const p = await project('Refonte');
    const preview = await app.call('providers.preview', input(await ia.connect({ assistants: ['meeting-actions'] }), p));
    expect(messageOf(preview.request.body)).toBe(`Date du jour : ${TODAY}\n\nCompte rendu :\n\n${REPORT}`);
    expect(preview.dataSent).toContain(`la date du jour : ${TODAY}`);
  });

  it('accord donné avant l’ajout de cette date : elle ne part pas, et l’aperçu dit quoi faire', async () => {
    const p = await project('Refonte');
    const id = await ia.connect({ assistants: ['meeting-actions'] });
    const db = app.requireSession().db;
    const consent = JSON.parse(db.get<{ consent: string }>('SELECT consent FROM provider_configs WHERE id = ?', id)!.consent) as { kinds: string[] };
    db.run('UPDATE provider_configs SET consent = ? WHERE id = ?', JSON.stringify({ ...consent, kinds: ['meeting.text', 'meeting.transcription', 'instructions.fixed'] }), id);
    const preview = await app.call('providers.preview', input(id, p, await meeting(p)));
    expect(messageOf(preview.request.body)).not.toContain('2026-12-18');
    expect(preview.dataSent).toContain(`la date du jour : ${TODAY}`);
    expect(preview.dataSent.join(' ')).toContain('La date de la réunion ne part pas');
    expect(preview.dataSent.join(' ')).toContain('Renouvelez');
  });
});
