/**
 * FDP-04 (audit du 2026-12-21, D-465) — ce que l'écran met à l'abri avant que l'espace se verrouille : registre des champs touchés
 * (`TypingLedger`) et déroulé (`shelterTyping`), avec de faux champs. Le branchement à la page est prouvé dans l'application par
 * `tests/e2e/fdp04-verrouillage.spec.ts`.
 */
import type { UnsavedAboutRef } from '../../src/core/contracts/api/ui';
import { describe, expect, it } from 'vitest';
import type { DirtyGuard } from '../../src/renderer/components/leave-guard';
import { labelText } from '../../src/renderer/components/typing-fields';
import { INCOMPLETE_INPUT, nextRank, TypingLedger, type FieldKind, type FieldSaving, type KeptField, type TrackedField } from '../../src/renderer/components/typing-ledger';
import { shelterTyping, type ShelterSteps } from '../../src/renderer/components/typing-shelter';

class FakeField implements TrackedField {
  shown = true;
  /** Fenêtre du champ encore ouverte. */
  dialogShown = true;
  /** L'écran attend un bouton « Enregistrer ». */
  button = false;
  constructor(readonly name: string, public value: string | null = '', readonly kind: FieldKind = 'text', readonly inDialog = false, readonly id = name) {}
  label = () => this.name;
  /** Fiche où est le champ (V-13). */
  record: UnsavedAboutRef | null = null;
  about = () => this.record;
  connected = () => this.shown;
  present = () => this.shown || (this.inDialog && this.dialogShown);
  awaitsButton = () => this.button;
  /** Écran qui enregistre chaque champ seul : ce qu'il dit de la valeur. */
  state: FieldSaving | null = null;
  saving = () => this.state;
  read = () => this.value;
}

function type(ledger: TypingLedger, f: FakeField, value: string): FakeField {
  ledger.visit(f, () => f);
  f.value = value;
  ledger.touch(f, () => f);
  return f;
}
const kept = (ledger: TypingLedger, since: number | null = null): KeptField[] => ledger.collect(since).flatMap((s) => s.fields);

describe('registre des champs touchés', () => {
  it('garde un texte modifié, pas un champ visité, ni revenu à sa valeur de départ', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Note'), 'Rappeler la banque');
    const seen = new FakeField('Objet', 'Budget');
    l.visit(seen, () => seen);
    type(l, new FakeField('Lieu', 'Salle 2'), 'Salle 2');
    expect(kept(l)).toEqual([{ label: 'Note', value: 'Rappeler la banque' }]);
  });

  it('texte enregistré : plus rien à garder ; une frappe ensuite est de nouveau à garder', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Note'), 'Rappeler la banque');
    l.saved({ itemId: 'x', fields: { note: 'Rappeler la banque' } }, 'write');
    expect(kept(l)).toEqual([]);
    type(l, f, 'Rappeler la banque demain');
    expect(kept(l)).toEqual([{ label: 'Note', value: 'Rappeler la banque demain' }]);
  });

  it('coupures-12 : « 35 min » tapé, 35 envoyé : parti ; une quantité absente de l’envoi reste gardée', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Durée'), '35 min');
    l.saved({ itemId: 'x', minutes: 35 }, 'write');
    expect(kept(l)).toEqual([]);
    type(l, new FakeField('Quantité'), ' 3');
    l.saved({ note: 30 }, 'write');
    expect(kept(l).map((f) => f.label)).toEqual(['Quantité']);
  });

  it('l’envoi d’un autre texte ne fait pas passer la saisie pour enregistrée', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Durée'), '1');
    l.saved({ rev: 12, note: 'Il reste 1 point' }, 'write');
    expect(kept(l)).toEqual([{ label: 'Durée', value: '1' }]);
  });

  it('mot de passe : signalé, jamais recopié', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Mot de passe', '', 'secret', true), '•');
    expect(kept(l)).toEqual([{ label: 'Mot de passe', value: null }]);
  });

  it('formulaire modifié : tous ses champs touchés, étape précédente et choix compris', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Avant le formulaire'), 'ancien').shown = false;
    const since = nextRank();
    type(l, new FakeField('Titre'), 'Étape 1').shown = false;
    type(l, new FakeField('Priorité', 'Basse', 'choice'), 'Haute');
    expect(kept(l, since)).toEqual([{ label: 'Titre', value: 'Étape 1' }, { label: 'Priorité', value: 'Haute' }]);
    expect(l.knows(since)).toBe(true);
    // Sans formulaire modifié : la fenêtre a été enregistrée ou abandonnée.
    expect(kept(l)).toEqual([]);
  });

  it('valeurs ajoutées une à une dans une liste : toutes gardées', () => {
    const l = new TypingLedger();
    const since = nextRank();
    const f = type(l, new FakeField('Destinataires'), 'Alice');
    f.value = '';
    type(l, f, 'Benoît');
    f.value = '';
    expect(kept(l, since).map((x) => x.value)).toEqual(['Alice', 'Benoît']);
  });

  it('texte riche redessiné : une frappe ; le même texte réaffiché après l’enregistrement : non', () => {
    const l = new TypingLedger();
    const f = new FakeField('Description', '', 'rich', true);
    l.visit(f, () => f);
    f.value = 'Première ligne';
    l.redrawn(f);
    expect(kept(l)).toEqual([{ label: 'Description', value: 'Première ligne' }]);
    l.saved({ description: 'Première ligne' }, 'write');
    l.redrawn(f);
    expect(kept(l)).toEqual([]);
    f.value = 'Première ligne, suite';
    l.redrawn(f);
    expect(kept(l)).toEqual([{ label: 'Description', value: 'Première ligne, suite' }]);
  });

  it('même identifiant, autre nom (note d’une autre case) : les deux saisies sont gardées', () => {
    const l = new TypingLedger();
    const since = nextRank();
    type(l, new FakeField('Note de lundi', '', 'text', false, 'note'), 'Première note').shown = false;
    type(l, new FakeField('Note de mardi', '', 'text', false, 'note'), 'Seconde note');
    expect(kept(l, since).map((x) => x.value)).toEqual(['Première note', 'Seconde note']);
  });

  it('choix d’une page : gardé s’il attend un bouton et qu’aucune écriture ne l’a suivi ; un tri ou un filtre, non', () => {
    const l = new TypingLedger();
    const choice = new FakeField('Priorité', 'Basse', 'choice');
    choice.button = true;
    type(l, choice, 'Haute');
    type(l, new FakeField('Trier par', 'Date', 'choice'), 'Titre');
    expect(kept(l)).toEqual([{ label: 'Priorité', value: 'Haute' }]);
    l.saved({ priority: 'high' }, 'write', nextRank());
    expect(kept(l)).toEqual([]);
  });

  it('écran qui enregistre chaque champ seul : son mot suffit, champ par champ', () => {
    const l = new TypingLedger();
    const since = nextRank();
    // Un choix enregistré n'a pas dans l'envoi le texte montré à l'écran : le registre ne peut pas le reconnaître seul.
    const choice = type(l, new FakeField('Priorité', 'Basse', 'choice', true), 'Haute');
    // Échéance refusée, remise à sa valeur de départ alors qu'une autre a été enregistrée entre-temps : à garder quand même.
    const due = type(l, new FakeField('Échéance', '2027-01-22', 'text', true), '2027-03-01');
    l.saved({ fields: { echeance: '2027-03-01' } }, 'write');
    type(l, due, '2027-01-22');
    // Saisie à part dans le même cadre : l'écran n'en dit rien, elle suit la règle des autres champs.
    type(l, new FakeField('Nom de la nouvelle personne', '', 'text', true), 'Martin');
    choice.state = 'saved';
    due.state = 'waiting';
    const expected = [{ label: 'Échéance', value: '2027-01-22' }, { label: 'Nom de la nouvelle personne', value: 'Martin' }];
    expect(kept(l)).toEqual(expected);
    expect(kept(l, since)).toEqual(expected);
    due.state = 'saved';
    expect(kept(l)).toEqual([expected[1]]);
  });

  it('écran qui enregistre chaque champ seul : date à moitié tapée dite, même sans frappe vue ; éditeur remplacé et fenêtre fermée oubliés', () => {
    const l = new TypingLedger();
    const since = nextRank();
    // Chromium n'annonce pas la frappe d'une date incomplète dans un champ vide : le champ est seulement visité.
    const date = new FakeField('Début', '', 'text', true);
    l.visit(date, () => date);
    expect(l.knows(since)).toBe(false);
    date.state = 'unreadable';
    expect(l.knows(since)).toBe(true);
    expect(kept(l, since)).toEqual([{ label: 'Début', value: INCOMPLETE_INPUT }]);
    date.state = 'saved';
    // Description mise en forme, puis reprise avec ses marques dans un autre contrôle.
    const before = type(l, new FakeField('Description', '', 'rich', true, 'item-f-description'), 'Deux postes');
    before.shown = false;
    before.state = 'waiting';
    expect(kept(l)).toEqual([{ label: 'Description', value: 'Deux postes' }]);
    const after = type(l, new FakeField('Description', 'Deux postes', 'text', true, 'item-f-description'), 'Deux **postes**');
    after.state = 'waiting';
    expect(kept(l)).toEqual([{ label: 'Description', value: 'Deux **postes**' }]);
    before.state = 'saved';
    expect(l.isKept(before)).toBe(true);
    after.shown = false;
    after.dialogShown = before.dialogShown = false;
    expect(kept(l)).toEqual([]);
  });

  it('étape précédente d’une fenêtre ouverte : gardée ; fenêtre fermée : non', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Nom', '', 'text', true), 'Étape 1');
    f.shown = false;
    l.prune(false);
    expect(kept(l)).toEqual([{ label: 'Nom', value: 'Étape 1' }]);
    f.dialogShown = false;
    l.prune(false);
    expect(kept(l)).toEqual([]);
  });

  it('champ rempli par un bouton : gardé avec son formulaire modifié, et suffit à le connaître', () => {
    const l = new TypingLedger();
    const since = nextRank();
    const f = new FakeField('Fichier');
    l.visit(f, () => f);
    expect(l.knows(since)).toBe(false);
    f.value = 'C:\\Suivi.xlsx';
    expect(l.knows(since)).toBe(true);
    expect(kept(l, since)).toEqual([{ label: 'Fichier', value: 'C:\\Suivi.xlsx' }]);
    expect(kept(l)).toEqual([]);
  });

  it('envoi parti avant la dernière frappe, ou texte seulement voisin : la saisie reste à garder', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Réponse'), 'Accord du client');
    const sentAt = nextRank();
    type(l, f, 'Accord du client');
    l.saved({ text: 'Accord du client' }, 'write', sentAt);
    l.saved({ text: 'Rappel : Accord du client attendu' }, 'write', nextRank());
    expect(kept(l)).toEqual([{ label: 'Réponse', value: 'Accord du client' }]);
  });

  it('champ redessiné sous le même nom : seule la version la plus récente', () => {
    const l = new TypingLedger();
    const since = nextRank();
    type(l, new FakeField('Titre', '', 'text', true, 'titre'), 'Ancien').shown = false;
    type(l, new FakeField('Titre', 'Ancien', 'text', true, 'titre'), 'Nouveau');
    expect(kept(l, since)).toEqual([{ label: 'Titre', value: 'Nouveau' }]);
  });
});

describe('déroulé de la mise à l’abri', () => {
  function setup(over: Partial<ShelterSteps> = {}) {
    const ledger = new TypingLedger();
    const log: string[] = [];
    const guards: DirtyGuard[] = [];
    const copies: KeptField[][] = [];
    const steps: ShelterSteps = {
      ledger,
      guards: () => guards.filter((g) => g.dirty()),
      refuses: () => false,
      leaveField: () => void log.push('sortie'),
      quiet: async () => true,
      flush: async () => void log.push('secours'),
      keep: async (fields) => (copies.push(fields), log.push('copie'), `c${copies.length}`),
      ...over,
    };
    return { ledger, log, guards, copies, run: () => shelterTyping(steps) };
  }

  it('rien en cours : à l’abri, sans copie', async () => {
    const s = setup();
    expect(await s.run()).toMatchObject({ answer: 'ok', copyIds: [], onlyTrace: false });
    expect(s.copies).toEqual([]);
  });

  it('saisie en cours : une copie, après la sortie du champ et les copies de secours', async () => {
    const s = setup();
    type(s.ledger, new FakeField('Titre', '', 'text', true), 'Commande');
    expect(await s.run()).toMatchObject({ answer: 'ok', copyIds: ['c1'], onlyTrace: false });
    expect(s.log).toEqual(['sortie', 'secours', 'copie']);
    expect(s.copies[0]).toEqual([{ label: 'Titre', value: 'Commande' }]);
  });

  it('champ enregistré à la sortie : pas de copie en double', async () => {
    const s = setup({ leaveField: () => s.ledger.saved({ title: 'Nouveau titre' }, 'write') });
    type(s.ledger, new FakeField('Titre'), 'Nouveau titre');
    expect((await s.run()).copyIds).toEqual([]);
  });

  it('éditeur refermé à la sortie sans enregistrer : le texte relevé avant est gardé, seule trace', async () => {
    const f = new FakeField('Commentaire');
    const s = setup({ leaveField: () => void (f.shown = false) });
    type(s.ledger, f, 'Vu avec le client');
    const done = await s.run();
    expect(done).toMatchObject({ answer: 'ok', copyIds: ['c1'], onlyTrace: true });
    expect(s.copies[0]).toEqual([{ label: 'Commentaire', value: 'Vu avec le client' }]);
    // Espace finalement resté ouvert : la copie reste, elle n'est pas refaite à l'essai suivant.
    s.ledger.copied(done.keys);
    expect(await s.run()).toMatchObject({ answer: 'ok', copyIds: [] });
  });

  it('document en cours : enregistré par son écran ; enregistrement refusé : l’espace reste ouvert', async () => {
    let dirty = true;
    const s = setup();
    s.guards.push({ dirty: () => dirty, save: async () => ((dirty = false), true), onLock: 'save' });
    expect((await s.run()).answer).toBe('ok');
    dirty = true;
    s.guards[0] = { dirty: () => dirty, save: async () => false, onLock: 'save' };
    expect((await s.run()).answer).toBe('failed');
  });

  it('jamais fermé si une saisie serait perdue : boutons, vote ouvert, copie refusée, modification inconnue', async () => {
    const buttons = setup();
    buttons.guards.push({ dirty: () => true, onLock: 'refuse', since: 0 });
    type(buttons.ledger, new FakeField('Début'), '2027-03-01');
    expect((await buttons.run()).answer).toBe('failed');

    expect((await setup({ refuses: () => true }).run()).answer).toBe('failed');

    const unknown = setup();
    unknown.guards.push({ dirty: () => true, since: nextRank() });
    expect((await unknown.run()).answer).toBe('failed');

    const full = setup({ keep: () => Promise.reject(new Error('disque plein')) });
    type(full.ledger, new FakeField('Note'), 'À garder');
    expect((await full.run()).answer).toBe('failed');
  });

  it('V-13 : une copie par fiche ; la seconde refusée, la première est rendue pour être retirée', async () => {
    const abouts: (UnsavedAboutRef | null)[] = [];
    const both = (keep: ShelterSteps['keep']) => {
      const s = setup({ keep });
      type(s.ledger, new FakeField('Nouvelle carte'), 'Acheter des chaises');
      const comment = new FakeField('Commentaire', '', 'text', true);
      comment.record = { kind: 'item', id: 'i1' };
      type(s.ledger, comment, 'Vu avec le client');
      return s;
    };
    const s = both(async (fields, about) => (abouts.push(about), s.copies.push(fields), `c${s.copies.length}`));
    expect(await s.run()).toMatchObject({ answer: 'ok', copyIds: ['c1', 'c2'] });
    expect(abouts).toEqual([null, { kind: 'item', id: 'i1' }]);
    expect(s.copies).toEqual([[{ label: 'Nouvelle carte', value: 'Acheter des chaises' }], [{ label: 'Commentaire', value: 'Vu avec le client' }]]);

    const full = both((_, about) => (about ? Promise.reject(new Error('disque plein')) : Promise.resolve('c1')));
    expect(await full.run()).toMatchObject({ answer: 'failed', copyIds: ['c1'], onlyTrace: false });
  });

  it('écran encore occupé : plus tard, sans rien écrire', async () => {
    const s = setup({ quiet: async () => false });
    type(s.ledger, new FakeField('Note'), 'À garder');
    expect((await s.run()).answer).toBe('busy');
    expect(s.copies).toEqual([]);
  });
});

describe('fenêtre qui se ferme : un texte tapé serait-il perdu ?', () => {
  const inside = (...fields: FakeField[]) => (key: object) => fields.includes(key as FakeField);
  const field = (l: TypingLedger, value: string, name = 'Titre', kind: FieldKind = 'text', start = '') => type(l, new FakeField(name, start, kind, true), value);

  it('oui pour un texte tapé dans cette fenêtre ; non pour un autre écran, un champ visité ou un texte remis comme avant', () => {
    const l = new TypingLedger();
    const f = field(l, 'Refaire l’accueil');
    expect(l.typedIn(inside(f), [])).toBe(true);
    expect(l.typedIn(() => false, [])).toBe(false);
    const same = new TypingLedger();
    const seen = new FakeField('Lieu', 'Salle 2', 'text', true);
    same.visit(seen, () => seen);
    expect(same.typedIn(() => true, [])).toBe(false);
    field(same, 'Salle 3', 'Autre lieu', 'text', 'Salle 2').value = 'Salle 2';
    type(same, field(same, 'x', 'Sujet', 'text', 'Budget'), 'Budget');
    type(same, field(same, 'x', 'Objet'), '   ');
    expect(same.typedIn((k) => (k as FakeField).name !== 'Autre lieu', [])).toBe(false);
  });

  it('non pour une case, une liste ou un mot de passe : ils se refont d’un geste', () => {
    const l = new TypingLedger();
    field(l, 'Haute', 'Priorité', 'choice', 'Basse');
    field(l, '•', 'Mot de passe', 'secret');
    expect(l.typedIn(() => true, [])).toBe(false);
  });

  it('non dès que le texte est parti dans un envoi réussi, même en route ; une frappe ensuite compte de nouveau', () => {
    const l = new TypingLedger();
    const f = field(l, '1 234,50', 'Montant');
    expect(l.typedIn(() => true, [{ params: { id: 'b1', amount: 1234.5 }, at: nextRank() }])).toBe(false);
    expect(l.typedIn(() => true, [{ params: { id: 'b1', amount: 12 }, at: nextRank() }])).toBe(true);
    l.passed({ params: { id: 'b1', amount: 1234.5 }, at: nextRank() });
    expect(l.typedIn(() => true, [])).toBe(false);
    type(l, f, '1 300');
    expect(l.typedIn(() => true, [])).toBe(true);
  });

  it('un envoi parti avant la dernière frappe ne la contient pas', () => {
    const l = new TypingLedger();
    const f = field(l, 'Refaire');
    const sentAt = nextRank();
    type(l, f, 'Refaire l’accueil');
    l.passed({ params: { title: 'Refaire l’accueil' }, at: sentAt });
    expect(l.typedIn(() => true, [])).toBe(true);
  });

  it('un envoi sans écriture ne compte que pour la fermeture : la mise à l’abri garde sa copie', () => {
    const l = new TypingLedger();
    field(l, 'Bonjour à tous, voici le point', 'Message');
    l.passed({ params: { text: 'Bonjour à tous, voici le point' }, at: nextRank() });
    expect(l.typedIn(() => true, [])).toBe(false);
    expect(kept(l)).toEqual([{ label: 'Message', value: 'Bonjour à tous, voici le point' }]);
  });

  it('valeurs ajoutées une à une, puis champ vidé par l’écran : encore à perdre, jusqu’à leur envoi', () => {
    const l = new TypingLedger();
    const f = field(l, 'Alice', 'Participants');
    f.value = '';
    expect(l.typedIn(() => true, [])).toBe(true);
    l.passed({ params: { people: ['Alice'] }, at: nextRank() });
    expect(l.typedIn(() => true, [])).toBe(false);
  });

  it('texte envoyé, champ vidé par l’écran, puis autre saisie effacée : rien à perdre ; retapé et repris sans envoi, il compte de nouveau', () => {
    const l = new TypingLedger();
    const f = field(l, 'Ana Prestataire', 'Personne à inscrire');
    l.passed({ params: { name: 'Ana Prestataire' }, at: nextRank() });
    f.value = '';
    type(l, f, 'J. Martin');
    expect(l.typedIn(() => true, [])).toBe(true);
    type(l, f, '');
    expect(l.typedIn(() => true, [])).toBe(false);
    type(l, f, 'Ana Prestataire');
    f.value = '';
    expect(l.typedIn(() => true, [])).toBe(true);
  });

  it('champ que l’écran enregistre seul : il répond pour lui-même', () => {
    const l = new TypingLedger();
    field(l, 'Nouveau titre').state = 'waiting';
    expect(l.typedIn(() => true, [])).toBe(false);
  });
});

describe('même valeur tapée à deux endroits : seule celle qui est partie est gardée', () => {
  const pair = () => {
    const l = new TypingLedger();
    const auto = new FakeField('Échéance', '', 'text', true);
    auto.state = 'waiting';
    type(l, auto, '2027-01-20');
    const limit = type(l, new FakeField('Date limite', '', 'text', true), '2027-01-20');
    return { l, auto, limit };
  };
  const params = { id: 'i1', rev: 3, fields: { echeance: '2027-01-20' } };

  it('champ que la fiche enregistre seul : la date limite reste à demander, en route comme après, et à mettre à l’abri', () => {
    const { l } = pair();
    const sending = { params, at: nextRank(), own: true };
    expect(l.typedIn(() => true, [sending])).toBe(true);
    l.passed(sending);
    l.saved(params, 'write', sending.at, sending);
    expect(l.typedIn(() => true, [])).toBe(true);
    expect(kept(l).map((f) => f.label)).toContain('Date limite');
  });

  it('autre formulaire : ne comptent que les champs proches du geste', () => {
    const { l, auto, limit } = pair();
    auto.state = null;
    const sending = { params, at: nextRank(), near: (keys: readonly object[]) => keys.filter((k) => k === auto) };
    l.passed(sending);
    l.saved(params, 'write', sending.at, sending);
    expect(l.typedIn((k) => k === auto, [])).toBe(false);
    expect(l.typedIn((k) => k === limit, [])).toBe(true);
  });

  it('choix fait dans une fenêtre de confirmation : il ne retient pas pour lui seul les textes de la fenêtre d’en dessous', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Première écriture', '', 'text', true), 'Paul');
    type(l, new FakeField('Seconde écriture', '', 'text', true), 'Claire');
    const radio = type(l, new FakeField('Écriture gardée', '', 'choice', true), 'Paul');
    const near = (keys: readonly object[]) => (keys.includes(radio) ? [radio] : keys);
    l.passed({ params: { keep: 'Paul', absorb: 'Claire' }, at: nextRank(), near });
    expect(l.typedIn(() => true, [])).toBe(false);
  });

  it('identifiants, révision et rang ne sont pas des valeurs tapées ; une quantité, si', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Répéter tous les', '1', 'text', true), '3');
    const at = nextRank();
    l.passed({ params: { id: '3', projectId: '3', rev: 3, fromVersion: 3, position: 3 }, at });
    expect(l.typedIn((k) => k === f, [])).toBe(true);
    l.passed({ params: { rev: 3, every: 3 }, at });
    expect(l.typedIn((k) => k === f, [])).toBe(false);
  });

  it('texte repris puis vidé par l’écran : une écriture d’un autre formulaire ne le garde pas', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Participants', '', 'text', true), 'Alice');
    f.value = '';
    l.visit(f, () => f);
    l.saved({ title: 'Autre' }, 'write', nextRank(), { own: true });
    expect(l.typedIn(() => true, [])).toBe(true);
    l.saved({ people: 'transformé' }, 'write', nextRank());
    expect(l.typedIn(() => true, [])).toBe(false);
  });
});

describe('nom d’un champ dans la copie', () => {
  type N = { nodeName: string; textContent: string; childNodes: N[] };
  const words = (textContent: string): N => ({ nodeName: '#text', textContent, childNodes: [] });
  const el = (nodeName: string, ...childNodes: N[]): N => ({ nodeName, textContent: childNodes.map((c) => c.textContent).join(''), childNodes });

  it('l’étiquette qui contient sa liste ne donne pas les choix de la liste', () => {
    const list = el('SELECT', el('OPTION', words('Dès que possible')), el('OPTION', words('Ne pas commencer avant le…')));
    expect(labelText(el('LABEL', words('Contrainte'), list))).toBe('Contrainte');
    expect(labelText(el('LABEL', el('SPAN', words('Date limite'), el('ABBR', words(' *'))), el('BUTTON', words('?'))))).toBe('Date limite');
    expect(labelText(null)).toBe('');
  });
});
