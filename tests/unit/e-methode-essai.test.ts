/**
 * E1-METHODE-GUIDEE, étape 3a — le noyau de l'essai d'une méthode avant publication (`core/studio/trial.ts`) : un projet d'essai
 * jetable, en mémoire, qui joue les vraies règles (fonctions pures du noyau). Preuve : unitaire (fonctions pures). La parité avec le
 * vrai moteur se prouve à part (`tests/integration/e-methode-essai-parite.test.ts`).
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { boardMethod_1_0_0, simpleMethod_1_6_0 } from '../../src/core/methods/builtin';
import {
  addTrialCard,
  addTrialColumns,
  moveTrialCard,
  newTrialProject,
  placeTrialCard,
  trialBoards,
  trialColumns,
  trialOptions,
  trialSummary,
  type TrialProject,
} from '../../src/core/studio/trial';

const TODAY = '2026-10-28';
const simple = () => newTrialProject(simpleMethod_1_6_0);

function added(p: TrialProject, typeKey: string, title: string, fields: Record<string, unknown> = {}): { project: TrialProject; id: string } {
  const r = addTrialCard(p, { typeKey, title, fields });
  if (!r.ok) throw new Error(`création refusée : ${JSON.stringify(r)}`);
  return { project: r.project, id: r.card.id };
}

describe('addTrialCard : mêmes contrôles qu’une création, même ordre', () => {
  it('référence par préfixe, état initial, valeurs initiales et calculées, identifiants locaux', () => {
    const a = added(simple(), 'action', 'Écrire le plan');
    const b = added(a.project, 'action', 'Relire');
    const d = added(b.project, 'decision', 'Choisir');
    const cards = d.project.cards;
    expect(cards.map((c) => [c.ref, c.state, c.id])).toEqual([
      ['A-1', 'a_faire', 'essai-1'],
      ['A-2', 'a_faire', 'essai-2'],
      ['D-1', 'a_instruire', 'essai-3'],
    ]);
    expect(cards[0]!.fields).toEqual({ priorite: 'normale' });
  });
  it('le projet reçu n’est jamais modifié', () => {
    const p = simple();
    const snapshot = JSON.stringify(p);
    added(p, 'action', 'Une carte');
    expect(JSON.stringify(p)).toBe(snapshot);
  });
  it('champ calculé saisi, titre vide, obligatoire manquant : tous les problèmes, dans l’ordre du moteur ; aucune référence consommée', () => {
    const p = simple();
    const bad = addTrialCard(p, { typeKey: 'reunion', title: '   ', fields: {} });
    expect(bad).toMatchObject({ ok: false, message: 'Certaines valeurs sont invalides.' });
    if (!bad.ok) expect(bad.issues?.map((i) => i.path)).toEqual(['title', 'fields.date_reunion']);
    const computed = addTrialCard(p, { typeKey: 'action', title: 'X', fields: { duree: 3 } });
    expect(computed).toMatchObject({ ok: false });
    if (!computed.ok) expect(computed.issues).toEqual([{ path: 'fields.duree', message: 'Le champ « Durée (jours calendaires) » est calculé automatiquement et ne se saisit pas.' }]);
    // Une création refusée ne consomme pas de référence.
    expect(added(p, 'action', 'Valide').project.cards[0]!.ref).toBe('A-1');
  });
  it('contrôle bloquant du type : évalué seulement sans autre problème', () => {
    const p = simple();
    const r = addTrialCard(p, { typeKey: 'action', title: 'Dates', fields: { debut: '2026-10-10', echeance: '2026-10-01' } });
    expect(r).toMatchObject({ ok: false });
    if (!r.ok) expect(r.issues).toEqual([{ path: 'rules.echeance_apres_debut', message: 'L’échéance ne peut pas précéder la date de début.' }]);
  });
  it('type inconnu', () => {
    expect(addTrialCard(simple(), { typeKey: 'inconnu', title: 'X' })).toMatchObject({ ok: false });
  });
});

describe('moveTrialCard : mêmes décisions qu’un passage', () => {
  it('flux libre : permis, puis « déjà au statut » refusé', () => {
    const a = added(simple(), 'action', 'Carte');
    const go = moveTrialCard(a.project, a.id, 'en_cours');
    expect(go).toMatchObject({ ok: true, linkedNotTried: false });
    if (!go.ok) return;
    expect(go.project.cards[0]!.state).toBe('en_cours');
    expect(a.project.cards[0]!.state).toBe('a_faire');
    expect(moveTrialCard(go.project, a.id, 'en_cours')).toMatchObject({ ok: false, message: 'L’élément est déjà au statut « En cours ».', derogable: false });
  });
  it('passage déclaré avec conditions : refus avec la raison du moteur, puis permis quand elles sont remplies', () => {
    const d = added(simple(), 'decision', 'Choisir le prestataire');
    const blocked = moveTrialCard(d.project, d.id, 'prise');
    expect(blocked).toMatchObject({ ok: false, derogable: false });
    if (blocked.ok) return;
    expect(blocked.reasons.length).toBeGreaterThan(0);
    expect(blocked.message).toBe(blocked.reasons[0]);
    const filled = added(simple(), 'decision', 'Choisir', { decideur: 'Alex', date_decision: '2026-10-01' });
    expect(moveTrialCard(filled.project, filled.id, 'prise')).toMatchObject({ ok: true });
  });
  it('commentaire obligatoire : refusé sans commentaire, permis avec', () => {
    const d = added(simple(), 'decision', 'À abandonner');
    expect(moveTrialCard(d.project, d.id, 'abandonnee')).toMatchObject({ ok: false, message: 'Un commentaire justifiant ce changement de statut est obligatoire.' });
    const ok = moveTrialCard(d.project, d.id, 'abandonnee', { comment: 'Plus utile' });
    expect(ok).toMatchObject({ ok: true, comment: 'Plus utile', derogation: null });
  });
  it('exception justifiée : passage dérogeable', () => {
    const def: MethodDefinition = structuredClone(simpleMethod_1_6_0);
    def.workflows.find((w) => w.key === 'decision')!.transitions!.find((t) => t.to === 'prise')!.derogable = true;
    const p = newTrialProject(def);
    const d = added(p, 'decision', 'Urgent');
    const refused = moveTrialCard(d.project, d.id, 'prise');
    expect(refused).toMatchObject({ ok: false, derogable: true });
    const ok = moveTrialCard(d.project, d.id, 'prise', { derogation: { reason: 'Décision en séance' } });
    expect(ok).toMatchObject({ ok: true, comment: 'Décision en séance', derogation: { reason: 'Décision en séance' } });
  });
  it('condition « objets liés » : dite non essayée, jamais franchie en silence', () => {
    const def: MethodDefinition = structuredClone(simpleMethod_1_6_0);
    def.workflows.find((w) => w.key === 'decision')!.transitions!.find((t) => t.to === 'prise')!.conditions!.push({ op: 'linked', typeKey: 'action', via: { link: 'produced_by' }, require: 'none' });
    const d = added(newTrialProject(def), 'decision', 'Liée', { decideur: 'Alex', date_decision: '2026-10-01' });
    const r = moveTrialCard(d.project, d.id, 'prise');
    expect(r).toMatchObject({ ok: false, linkedNotTried: true });
    if (!r.ok) expect(r.reasons[0]).toContain('Les éléments liés ne peuvent pas être vérifiés ici');
    const options = trialOptions(d.project, d.id);
    expect(options.find((o) => o.to === 'prise')).toMatchObject({ allowed: false, linkedNotTried: true });
    expect(options.find((o) => o.to === 'abandonnee')).toMatchObject({ linkedNotTried: false });
  });
  it('carte inconnue, ou type sans étapes', () => {
    expect(moveTrialCard(simple(), 'essai-9', 'en_cours')).toMatchObject({ ok: false });
    const free = added(newTrialProject(boardMethod_1_0_0), 'carte', 'Libre');
    expect(moveTrialCard(free.project, free.id, 'x')).toMatchObject({ ok: false });
    expect(trialOptions(free.project, free.id)).toEqual([]);
  });
});

describe('tableaux : colonnes de la méthode, ou colonnes libres', () => {
  it('tableau à étapes : les étapes de la méthode, les cartes suivent leur état', () => {
    const a = added(simple(), 'action', 'Carte');
    const moved = moveTrialCard(a.project, a.id, 'bloquee');
    expect(moved.ok).toBe(true);
    if (!moved.ok) return;
    const boards = trialBoards(moved.project.def);
    expect(boards.map((b) => [b.key, b.mode])).toEqual([['kanban', 'fixed']]);
    const cols = trialColumns(moved.project, boards[0]!);
    expect(cols.map((c) => c.label)).toEqual(['À faire', 'En cours', 'Bloquée', 'Terminée', 'Annulée']);
    expect(cols.map((c) => c.cardIds.length)).toEqual([0, 0, 1, 0, 0]);
  });
  it('sans vue Kanban : un tableau par type qui a des étapes', () => {
    const def: MethodDefinition = { ...structuredClone(simpleMethod_1_6_0), views: [] };
    expect(trialBoards(def).map((b) => b.key)).toEqual(['type:action', 'type:decision', 'type:reunion', 'type:document']);
  });
  it('tableau libre : colonne provisoire sans colonne, colonnes créées, carte placée, aucune étape ne change', () => {
    const a = added(newTrialProject(boardMethod_1_0_0), 'carte', 'Idée');
    const board = trialBoards(a.project.def)[0]!;
    expect(board.mode).toBe('free');
    expect(trialColumns(a.project, board)).toEqual([{ id: '', label: 'Cartes', provisional: true, cardIds: [a.id] }]);
    const cols = addTrialColumns(a.project, board.key, ['À voir', ' En cours ']);
    expect(cols).toMatchObject({ ok: true });
    if (!cols.ok) return;
    const shown = trialColumns(cols.project, board);
    expect(shown.map((c) => c.label)).toEqual(['À voir', 'En cours']);
    expect(shown[0]!.cardIds).toEqual([a.id]);
    const target = shown[1]!.id;
    const placed = placeTrialCard(cols.project, board.key, a.id, target);
    expect(placed).toMatchObject({ ok: true });
    if (!placed.ok) return;
    expect(trialColumns(placed.project, board)[1]!.cardIds).toEqual([a.id]);
    expect(placed.project.cards[0]!.state).toBeNull();
    expect(placed.project.cards[0]!.fields).toEqual(a.project.cards[0]!.fields);
    expect(placeTrialCard(cols.project, board.key, a.id, 'col-inconnue')).toMatchObject({ ok: false });
  });
  it('colonnes libres : les règles du noyau (nom, nombre) sont celles de board.ts, rien n’est réécrit', () => {
    const p = newTrialProject(boardMethod_1_0_0);
    const key = trialBoards(p.def)[0]!.key;
    const msg = (labels: string[], from: TrialProject = p) => {
      const r = addTrialColumns(from, key, labels);
      return r.ok ? null : r.message;
    };
    expect(msg([''])).toBe('Le nom de la colonne est obligatoire.');
    expect(msg(['x'.repeat(61)])).toBe('Le nom d’une colonne tient en 60 signes au plus.');
    expect(msg([])).toBe('Aucune colonne à ajouter.');
    expect(msg(Array.from({ length: 11 }, (_, i) => `C${i}`))).toBe('On ne crée pas plus de 10 colonnes à la fois.');
    let full = p;
    for (let n = 0; n < 3; n++) {
      const r = addTrialColumns(full, key, Array.from({ length: 10 }, (_, i) => `C${n}-${i}`));
      if (!r.ok) throw new Error(r.message);
      full = r.project;
    }
    expect(msg(['Une de trop'], full)).toBe('Un tableau compte 30 colonnes au plus.');
    // Un nom vide en cours de liste n'écrit aucune colonne : tout ou rien.
    expect(msg(['Bon', ' '])).toBe('Le nom de la colonne est obligatoire.');
    const source = readFileSync(new URL('../../src/core/studio/trial.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/BOARD_(LABEL|MAX|CREATE)|Le nom de la colonne|tient en|plus de \d+ colonnes/);
    expect(source).toMatch(/validateColumnLabel/);
    expect(source).toMatch(/validateNewColumns/);
  });
  it('tableau à étapes : on ne crée pas de colonne ni ne place de carte à la main', () => {
    const a = added(simple(), 'action', 'Carte');
    const board = trialBoards(a.project.def)[0]!;
    expect(addTrialColumns(a.project, board.key, ['Nouvelle'])).toMatchObject({ ok: false });
    expect(placeTrialCard(a.project, board.key, a.id, 'a_faire')).toMatchObject({ ok: false });
  });
});

describe('trialSummary : compteurs de sources nommées', () => {
  it('étapes : terminées, abandonnées et ouvertes (progress), en retard (overdue), bloquées (blocked), cartes par colonne', () => {
    let p = simple();
    const ids: string[] = [];
    for (const [title, fields] of [['Ouverte en retard', { echeance: '2020-01-01' }], ['À terminer', {}], ['À annuler', {}], ['Bloquée', {}]] as const) {
      const r = added(p, 'action', title, fields);
      p = r.project;
      ids.push(r.id);
    }
    const step = (id: string, to: string) => {
      const r = moveTrialCard(p, id, to);
      if (!r.ok) throw new Error(r.message);
      p = r.project;
    };
    step(ids[1]!, 'terminee');
    step(ids[2]!, 'annulee');
    step(ids[3]!, 'bloquee');
    const s = trialSummary(p, TODAY);
    expect(s.progress).toEqual([expect.objectContaining({ typeKey: 'action', total: 4, done: 1, cancelled: 1, open: 2 })]);
    expect(s.overdue.map((e) => e.ref)).toEqual(['A-1']);
    expect(s.blocked.map((e) => e.ref)).toEqual(['A-4']);
    const kanban = s.columns.find((c) => c.boardKey === 'kanban')!.columns;
    expect(kanban.map((c) => [c.label, c.count])).toEqual([['À faire', 1], ['En cours', 0], ['Bloquée', 1], ['Terminée', 1], ['Annulée', 1]]);
    expect(s.free).toBe(false);
  });
  it('tableau libre : seulement le nombre de cartes par colonne, aucun avancement ni retard', () => {
    let p = newTrialProject(boardMethod_1_0_0);
    p = added(p, 'carte', 'Une').project;
    p = added(p, 'carte', 'Deux').project;
    const s = trialSummary(p, TODAY);
    expect(s.free).toBe(true);
    expect(s.progress).toEqual([]);
    expect(s.overdue).toEqual([]);
    expect(s.blocked).toEqual([]);
    expect(s.columns).toEqual([{ boardKey: 'kanban', label: 'Kanban', columns: [{ id: '', label: 'Cartes', count: 2 }] }]);
  });
  it('une carte de tableau libre n’est jamais « en retard », même avec un champ date dans le passé', () => {
    const def: MethodDefinition = structuredClone(boardMethod_1_0_0);
    def.objectTypes[0]!.fields.push({ key: 'date_limite', label: 'Date limite', type: 'date' });
    const r = added(newTrialProject(def), 'carte', 'Ancienne', { date_limite: '2020-01-01' });
    expect(trialSummary(r.project, TODAY).overdue).toEqual([]);
  });
});

describe('l’essai n’écrit nulle part', () => {
  it('trial.ts n’importe ni client, ni pont, ni stockage, et ne crée aucun identifiant d’entité', () => {
    const source = readFileSync(new URL('../../src/core/studio/trial.ts', import.meta.url), 'utf8');
    expect(source).not.toMatch(/projectOs|localStorage|sessionStorage|newId|newEntityId|randomUUID|Math\.random|Date\.now|backend/);
    expect(source).not.toMatch(/from '\.\.\/\.\.\/(renderer|backend|main)/);
  });
});
