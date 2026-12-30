/**
 * D-478 (ERG-07, audit du 21/12/2026) — la fiche d'un élément s'enregistre seule, champ par champ (`item-autosave.ts`) : ce qui part et
 * quand, saisies retenues, conflits, un seul envoi à la fois, retour en arrière, phrase affichée et annonce. La partie locale est
 * simulée ici avec les mêmes contrôles (`checkPatch`) et la même révision ; le parcours réel est `tests/e2e/d478-fiche-enregistrement.spec.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { FieldValue, Item } from '../../src/core/contracts/entities';
import type { ObjectTypeDef } from '../../src/core/contracts/method';
import { ApiError } from '../../src/renderer/api/client';
import { ItemAutosave, KEYBOARD_CHOICE_PAUSE_MS, LONG_TEXT_PAUSE_MS, UNREADABLE_MESSAGE, checkPatch, type AutosaveDeps, type ItemPatch } from '../../src/renderer/features/projects/item-autosave';
import { heldMessages } from '../../src/renderer/features/projects/item-issues';
import { NOTHING_ANNOUNCED, SAVE_IDLE, SAVE_SENDING, SAVE_TYPING, clockText, lostNotice, nextAnnouncement, saveState } from '../../src/renderer/features/projects/item-save-text';

const type = {
  key: 'action',
  label: 'Action',
  fields: [
    { key: 'responsable', label: 'Responsable', type: 'text' },
    { key: 'debut', label: 'Début', type: 'date' },
    { key: 'echeance', label: 'Échéance', type: 'date' },
    { key: 'priorite', label: 'Priorité', type: 'enum', options: [{ key: 'basse', label: 'Basse' }, { key: 'haute', label: 'Haute' }] },
    { key: 'charge', label: 'Charge', type: 'number', min: 0 },
    { key: 'note', label: 'Note', type: 'longtext' },
    { key: 'code', label: 'Code', type: 'text', required: true },
  ],
  roles: { due: 'echeance' },
  rules: [{ key: 'dates', message: 'L’échéance précède le début.', severity: 'error', condition: { op: 'any', conditions: [{ op: 'not', condition: { op: 'filled', field: 'debut' } }, { op: 'not', condition: { op: 'filled', field: 'echeance' } }, { op: 'gte', field: 'echeance', otherField: 'debut' }] } }],
} as unknown as ObjectTypeDef;

const AT = new Date(2026, 11, 22, 14, 5);
const tick = () => vi.advanceTimersByTimeAsync(0);

/** Partie locale simulée : révision, contrôles, réponse différée (`hold`) ou refus programmé (`refuse`). */
function setup(over: Partial<Item> = {}, deps: Partial<AutosaveDeps> = {}) {
  let stored = { id: 'i1', ref: 'A-1', typeKey: 'action', title: 'Câblage', state: null, phase: null, rev: 1, deletedAt: null, fields: { code: 'X', debut: '2027-01-10', echeance: '2027-01-20' }, ...over } as unknown as Item;
  const sent: ItemPatch[] = [];
  const refusals: ApiError[] = [];
  let gate: Promise<void> | null = null;
  const write = (patch: ItemPatch): Item => {
    const fields = { ...stored.fields };
    for (const [k, v] of Object.entries(patch.fields ?? {})) {
      if (v === null) delete fields[k];
      else fields[k] = v;
    }
    stored = { ...stored, ...(patch.title !== undefined ? { title: patch.title } : {}), ...(patch.phase !== undefined ? { phase: patch.phase } : {}), fields, rev: stored.rev + 1 } as Item;
    return stored;
  };
  const engine = new ItemAutosave({
    update: async ({ id: _id, rev, ...patch }) => {
      sent.push(patch);
      if (gate) await gate;
      const refusal = refusals.shift();
      if (refusal) throw refusal;
      if (rev !== stored.rev) throw new ApiError('CONFLICT', 'Modifié ailleurs.');
      const values = new Map<string, FieldValue>(Object.entries(patch.fields ?? {}).map(([k, v]) => [`fields.${k}`, v]));
      if (patch.title !== undefined) values.set('title', patch.title);
      const issues = checkPatch(deps.typeOf?.(stored) ?? type, stored, values);
      if (issues.length) throw new ApiError('VALIDATION', 'Certaines valeurs sont invalides.', issues);
      return write(patch);
    },
    read: async () => stored,
    typeOf: () => type,
    phaseLabel: (k) => k ?? '',
    names: () => new Map(),
    now: () => AT,
    ...deps,
  });
  engine.receive(stored);
  return {
    engine,
    sent,
    refusals,
    stored: () => stored,
    /** Écriture faite ailleurs ; `seen` : la fiche l'a relue. */
    elsewhere(patch: ItemPatch, seen = true) {
      write(patch);
      if (seen) engine.receive(stored);
    },
    hold() {
      let open = () => undefined as void;
      gate = new Promise((r) => {
        open = () => {
          gate = null;
          r();
        };
      });
      return () => open();
    },
    state: () => saveState(engine.snapshot(), type),
  };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('quand un champ part', () => {
  it('un texte part quand on quitte le champ, seul, sans ses espaces de bord ; le geste lance l’envoi aussitôt', async () => {
    const s = setup();
    s.engine.edit('title', 'Câblage du site ', 'leave');
    expect(s.sent).toEqual([]);
    expect(s.state().text).toBe(SAVE_TYPING);
    s.engine.leave('title');
    expect(s.sent).toEqual([{ title: 'Câblage du site' }]);
    expect(s.state().text).toBe(SAVE_SENDING);
    await tick();
    expect(s.stored()).toMatchObject({ title: 'Câblage du site', rev: 2 });
    expect(s.state()).toEqual({ kind: 'saved', text: 'Enregistré à 14 h 05' });
    expect(s.engine.snapshot().values.size).toBe(0);
  });

  it('un choix part tout de suite ; une liste parcourue aux flèches, quand on s’arrête', async () => {
    const s = setup();
    s.engine.edit('fields.priorite', 'haute', 'now');
    await tick();
    s.engine.edit('fields.priorite', null, { pauseMs: KEYBOARD_CHOICE_PAUSE_MS });
    await vi.advanceTimersByTimeAsync(KEYBOARD_CHOICE_PAUSE_MS - 100);
    s.engine.edit('fields.priorite', 'basse', { pauseMs: KEYBOARD_CHOICE_PAUSE_MS });
    await vi.advanceTimersByTimeAsync(KEYBOARD_CHOICE_PAUSE_MS);
    expect(s.sent).toEqual([{ fields: { priorite: 'haute' } }, { fields: { priorite: 'basse' } }]);
  });

  it('un long texte part pendant une pause ; le texte tapé reste tel quel tant que le champ a le curseur', async () => {
    const s = setup();
    s.engine.edit('fields.note', 'Première phrase. ', { pauseMs: LONG_TEXT_PAUSE_MS });
    await vi.advanceTimersByTimeAsync(LONG_TEXT_PAUSE_MS);
    expect(s.stored().fields.note).toBe('Première phrase.');
    expect(s.engine.snapshot().values.get('fields.note')).toBe('Première phrase. ');
    expect(s.engine.snapshot().dirty).toBe(false);
    s.engine.leave('fields.note');
    expect(s.engine.snapshot().values.has('fields.note')).toBe(false);
    expect(s.sent).toHaveLength(1);
  });

  it('texte tapé d’une traite, sans pause : il part quand même au bout de vingt secondes (coupuv-9)', async () => {
    const s = setup();
    for (let i = 1; i <= 21; i++) {
      s.engine.edit('fields.note', 'x'.repeat(i), { pauseMs: LONG_TEXT_PAUSE_MS });
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(s.sent).toHaveLength(1);
    expect(s.stored().fields.note).toBe('x'.repeat(20));
  });

  it('valeur inchangée, ou revenue à celle d’avant : rien ne part', async () => {
    const s = setup();
    s.engine.edit('title', 'Autre', 'leave');
    s.engine.edit('title', 'Câblage  ', 'leave');
    s.engine.leave('title');
    s.engine.leave('fields.note');
    await tick();
    expect(s.sent).toEqual([]);
    expect(s.state().text).toBe(SAVE_IDLE);
    expect(s.engine.snapshot()).toMatchObject({ dirty: false, canUndo: false });
  });

  it('deux envois ne se croisent pas : le second attend le premier et porte la nouvelle révision', async () => {
    const s = setup();
    const open = s.hold();
    s.engine.edit('fields.priorite', 'haute', 'now');
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    await tick();
    expect(s.sent).toHaveLength(1);
    open();
    await tick();
    expect(s.sent).toEqual([{ fields: { priorite: 'haute' } }, { title: 'Nouveau' }]);
    expect(s.stored()).toMatchObject({ title: 'Nouveau', rev: 3 });
  });

  it('frappe reprise dans le même champ pendant l’envoi : gardée, sans faux conflit même si la relecture arrive avant la réponse', async () => {
    const s = setup();
    const open = s.hold();
    s.engine.edit('title', 'Un', 'leave');
    s.engine.commit('title');
    s.engine.edit('title', 'Un deux', 'leave');
    s.engine.receive({ ...s.stored(), title: 'Un', rev: 2 } as Item);
    expect(s.engine.snapshot().conflicts).toEqual([]);
    open();
    await tick();
    expect(s.engine.snapshot().values.get('title')).toBe('Un deux');
    expect(s.engine.snapshot().conflicts).toEqual([]);
    s.engine.leave('title');
    await tick();
    expect(s.stored().title).toBe('Un deux');
  });

  it('élément supprimé : aucune écriture ; une saisie commencée avant est dite', async () => {
    const gone = setup({ deletedAt: '2026-12-22T10:00:00Z' });
    gone.engine.edit('title', 'X', 'now');
    await tick();
    expect(gone.sent).toEqual([]);
    const s = setup();
    s.engine.edit('title', 'X', 'leave');
    s.engine.receive({ ...s.stored(), rev: 2, deletedAt: '2026-12-22T10:00:00Z' } as Item);
    s.engine.leave('title');
    expect(await s.engine.flush()).toBe(false);
    expect(s.sent).toEqual([]);
  });
});

describe('saisie incohérente ou incomplète', () => {
  it('titre vide : retenu, dit, et les autres champs partent quand même', async () => {
    const s = setup();
    s.engine.edit('title', ' ', 'leave');
    s.engine.leave('title');
    s.engine.edit('fields.priorite', 'haute', 'now');
    await tick();
    expect(s.sent).toEqual([{ fields: { priorite: 'haute' } }]);
    expect(s.engine.snapshot().values.get('title')).toBe(' ');
    expect(heldMessages(type, s.engine.snapshot().held, []).get('title')).toBe('Le titre est obligatoire.');
    expect(s.state()).toEqual({ kind: 'blocked', text: 'Non enregistré : « Titre », à corriger. Le reste est enregistré.' });
    expect(s.engine.blocked()).toBe(true);
  });

  it('fin avant le début : l’erreur est sous le champ changé ; corriger l’autre date enregistre les deux ensemble', async () => {
    const s = setup();
    s.engine.edit('fields.debut', '2027-02-01', 'now');
    await tick();
    expect(s.sent).toEqual([]);
    expect([...heldMessages(type, s.engine.snapshot().held, [])]).toEqual([['fields.debut', 'L’échéance précède le début.']]);
    s.engine.edit('fields.echeance', '2027-02-10', 'now');
    await tick();
    expect(s.sent).toEqual([{ fields: { debut: '2027-02-01', echeance: '2027-02-10' } }]);
    expect(s.engine.blocked()).toBe(false);
  });

  it('champ exigé déjà vide sur l’élément : la phrase le nomme, son message est sous lui ; le remplir enregistre tout', async () => {
    const s = setup({ fields: {} });
    s.engine.edit('fields.responsable', 'Alex', 'leave');
    s.engine.leave('fields.responsable');
    await tick();
    expect(s.sent).toEqual([]);
    expect(s.state().text).toBe('Non enregistré : « Responsable ». Complétez d’abord « Code ».');
    expect([...heldMessages(type, s.engine.snapshot().held, [])]).toEqual([['fields.code', 'Le champ « Code » est obligatoire.']]);
    s.engine.edit('fields.code', 'Y', 'leave');
    s.engine.leave('fields.code');
    await tick();
    expect(s.stored().fields).toEqual({ responsable: 'Alex', code: 'Y' });
  });

  it('nombre ou date illisible : jamais enregistré comme « vide »', async () => {
    const s = setup({ fields: { code: 'X', charge: 5 } });
    s.engine.setUnreadable('fields.charge', true);
    s.engine.edit('fields.charge', null, 'leave');
    s.engine.leave('fields.charge');
    await tick();
    expect(s.sent).toEqual([]);
    expect(heldMessages(type, s.engine.snapshot().held, []).get('fields.charge')).toBe(UNREADABLE_MESSAGE);
    await s.engine.undo();
    expect(s.engine.snapshot().values.has('fields.charge')).toBe(false);
    expect(s.engine.snapshot().resets.get('fields.charge')).toBe(1);
    expect(s.stored().fields.charge).toBe(5);
  });

  it('refus que l’écran ne pouvait pas prévoir : seul le champ en cause est retenu, les autres repartent ; changer la valeur réessaie', async () => {
    const s = setup();
    const open = s.hold();
    s.engine.edit('fields.priorite', 'haute', 'now');
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    s.engine.edit('fields.responsable', 'Alexx', 'leave');
    s.engine.leave('fields.responsable');
    open();
    await tick();
    expect(s.stored()).toMatchObject({ title: 'Nouveau', rev: 3 });
    s.refusals.push(new ApiError('VALIDATION', 'Certaines valeurs sont invalides.', [{ path: 'fields.responsable', message: 'Nom voisin.' }]));
    s.engine.edit('fields.responsable', 'Alexxx', 'leave');
    s.engine.leave('fields.responsable');
    await tick();
    const count = s.sent.length;
    expect(heldMessages(type, s.engine.snapshot().held, []).get('fields.responsable')).toBe('Nom voisin.');
    s.engine.edit('fields.priorite', 'basse', 'now');
    await tick();
    expect(s.sent.slice(count)).toEqual([{ fields: { priorite: 'basse' } }]);
    s.engine.edit('fields.responsable', 'Alex', 'leave');
    s.engine.leave('fields.responsable');
    await tick();
    expect(s.stored().fields.responsable).toBe('Alex');
  });

  it('échec sans rapport avec une valeur : saisie gardée, dite, puis « Réessayer »', async () => {
    const s = setup();
    s.refusals.push(new ApiError('INTERNAL', 'Le disque est plein.'));
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    await tick();
    expect(s.state()).toEqual({ kind: 'failed', text: 'Non enregistré : Le disque est plein.' });
    expect(s.engine.blocked()).toBe(true);
    expect(s.sent).toHaveLength(1);
    expect(await s.engine.flush()).toBe(true);
    expect(s.stored().title).toBe('Nouveau');
  });
});

describe('modification faite ailleurs', () => {
  it('autre champ changé ailleurs : gardé, sans rien demander', async () => {
    const s = setup();
    s.engine.edit('title', 'Nouveau', 'leave');
    s.elsewhere({ fields: { priorite: 'haute' } });
    s.engine.leave('title');
    await tick();
    expect(s.stored()).toMatchObject({ title: 'Nouveau', fields: { priorite: 'haute' } });
  });

  it('même champ : nommé, jamais écrasé sans accord ; « Garder ma saisie » puis « Prendre la version à jour »', async () => {
    const s = setup();
    s.engine.edit('title', 'Le mien', 'leave');
    s.elsewhere({ title: 'Le leur' });
    s.engine.leave('title');
    await tick();
    expect(s.sent).toEqual([]);
    expect(s.engine.snapshot().conflicts).toEqual([{ key: 'title', label: 'Titre', theirs: '« Le leur »', mine: '« Le mien »' }]);
    expect(s.engine.blocked()).toBe(true);
    s.engine.resolve('title', 'mine');
    await tick();
    expect(s.stored().title).toBe('Le mien');
    s.engine.edit('title', 'Encore', 'leave');
    s.elsewhere({ title: 'Le leur 2' });
    s.engine.resolve('title', 'theirs');
    await s.engine.flush();
    expect(s.stored().title).toBe('Le leur 2');
    expect(s.engine.snapshot().values.size).toBe(0);
  });

  it('écriture ailleurs que la fiche n’a pas encore vue : refus, relecture, puis envoi si l’autre champ est différent', async () => {
    const s = setup();
    s.elsewhere({ fields: { priorite: 'haute' } }, false);
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    await tick();
    expect(s.sent).toHaveLength(2);
    expect(s.stored()).toMatchObject({ title: 'Nouveau', fields: { priorite: 'haute' } });
    s.elsewhere({ title: 'Le leur' }, false);
    s.engine.edit('title', 'Le mien', 'leave');
    s.engine.leave('title');
    await tick();
    expect(s.stored().title).toBe('Le leur');
    expect(s.engine.snapshot().conflicts).toHaveLength(1);
  });
});

describe('revenir en arrière', () => {
  it('« Annuler » remet la valeur d’avant la dernière modification, puis celle d’avant encore', async () => {
    const s = setup();
    s.engine.edit('title', 'Faute', 'leave');
    s.engine.leave('title');
    await tick();
    s.engine.edit('fields.priorite', 'haute', 'now');
    await tick();
    s.engine.edit('fields.priorite', 'basse', 'now');
    await tick();
    expect(await s.engine.undo()).toBe('fields.priorite');
    expect(s.stored().fields.priorite).toBe('haute');
    expect(s.state().text).toBe('Enregistré à 14 h 05. Valeur d’avant remise : « Priorité ».');
    await s.engine.undo();
    expect(s.stored().fields.priorite).toBeUndefined();
    expect(await s.engine.undo()).toBe('title');
    expect(s.stored().title).toBe('Câblage');
    expect(s.engine.snapshot().canUndo).toBe(false);
    expect(await s.engine.undo()).toBeNull();
  });

  it('long texte enregistré par morceaux pendant une même visite : un seul pas', async () => {
    const s = setup({ fields: { code: 'X', note: 'Avant' } });
    for (const text of ['Avant un', 'Avant un deux']) {
      s.engine.edit('fields.note', text, { pauseMs: LONG_TEXT_PAUSE_MS });
      await vi.advanceTimersByTimeAsync(LONG_TEXT_PAUSE_MS);
    }
    expect(s.sent).toHaveLength(2);
    await s.engine.undo();
    expect(s.stored().fields.note).toBe('Avant');
  });

  it('une saisie retenue est retirée d’abord ; un champ changé ailleurs depuis garde sa valeur', async () => {
    const s = setup();
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    await tick();
    s.engine.edit('title', '', 'leave');
    s.engine.leave('title');
    await s.engine.undo();
    expect(s.engine.snapshot().values.size).toBe(0);
    expect(s.stored().title).toBe('Nouveau');
    s.elsewhere({ title: 'Le leur' });
    expect(await s.engine.undo()).toBeNull();
    expect(s.stored().title).toBe('Le leur');
    expect(s.state().text).toBe('« Titre » a changé ailleurs depuis : valeur gardée.');
  });
});

describe('changement de statut et fermeture', () => {
  it('un changement de statut attend l’envoi en cours et part avec la révision à jour ; la saisie suivante attend le statut', async () => {
    const s = setup();
    const open = s.hold();
    s.engine.edit('title', 'Nouveau', 'leave');
    s.engine.leave('title');
    const order: string[] = [];
    const done = s.engine.exclusive(async (latest) => {
      order.push(`statut rev ${latest.rev}`);
      s.engine.edit('fields.priorite', 'haute', 'now');
      expect(s.sent).toHaveLength(1);
      await Promise.resolve();
      s.elsewhere({}, false);
      return { ...s.stored(), state: 'faite' } as Item;
    });
    open();
    await done;
    await tick();
    expect(order).toEqual(['statut rev 2']);
    expect(s.stored()).toMatchObject({ rev: 4, fields: { priorite: 'haute' } });
  });

  it('fiche refermée : la frappe en cours part ; une saisie valide refusée après coup est dite, une saisie abandonnée ne l’est pas', async () => {
    const onLost = vi.fn();
    const s = setup({}, { onLost });
    s.engine.edit('title', 'En partant', 'leave');
    await s.engine.release();
    expect(s.stored().title).toBe('En partant');
    s.refusals.push(new ApiError('VALIDATION', 'Non.', [{ path: 'title', message: 'Refusé.' }]));
    s.engine.edit('title', 'Perdu', 'leave');
    await s.engine.release();
    expect(onLost).toHaveBeenCalledTimes(1);
    expect(onLost.mock.calls[0]![1]).toEqual([{ key: 'title', label: 'Titre', value: 'Perdu' }]);
    s.engine.edit('title', '', 'leave');
    await s.engine.release();
    s.engine.abandon();
    expect(s.engine.blocked()).toBe(false);
    expect(onLost).toHaveBeenCalledTimes(1);
  });
});

describe('phrase et annonce', () => {
  it('saisie perdue après la fermeture : l’élément et la valeur sont dits ; espace fermé entre-temps (verrouillage) : rien de son contenu', () => {
    const lost = [{ key: 'title', label: 'Titre', value: 'Licenciement de Paul' }];
    const item = { title: 'Câblage', ref: 'A-1' };
    const said = lostNotice(item, type, lost, new ApiError('VALIDATION', 'Refusé.'), () => '');
    expect(said).toEqual({ title: '« Câblage » : une saisie n’a pas été enregistrée (A-1)', lines: ['Titre : « Licenciement de Paul »', 'Refusé.'] });
    const closed = lostNotice(item, type, lost, new ApiError('WORKSPACE_NOT_OPEN', 'Aucun espace de travail n’est ouvert.'), () => '');
    expect(closed).toEqual({ title: 'Une saisie n’a pas été enregistrée : l’Espace de travail s’est fermé avant.', lines: [] });
  });

  it('heure en français', () => {
    expect(clockText(new Date(2026, 0, 1, 9, 3))).toBe('9 h 03');
  });

  it('un enregistrement réussi est annoncé une fois, puis seulement après un empêchement', () => {
    const saved = { kind: 'saved', text: 'Enregistré à 14 h 05' } as const;
    const first = nextAnnouncement(NOTHING_ANNOUNCED, saved);
    expect(first.text).toBe('Modifications enregistrées.');
    expect(nextAnnouncement(nextAnnouncement(first, { kind: 'sending', text: SAVE_SENDING }), { kind: 'saved', text: 'Enregistré à 14 h 06' })).toBe(first);
    const blocked = nextAnnouncement(first, { kind: 'blocked', text: 'Non enregistré : « Titre », à corriger.' });
    expect(blocked.text).toContain('« Titre »');
    expect(nextAnnouncement(blocked, saved).text).toBe('Modifications enregistrées.');
  });
});

describe('relecture du 22/12 : cas trouvés après coup', () => {
  it('valeur remise à celle de départ pendant l’envoi, champ quitté : elle repart, rien n’est perdu en silence', async () => {
    for (const leave of [true, false]) {
      const s = setup();
      const open = s.hold();
      s.engine.edit('title', 'Faute', 'leave');
      s.engine.leave('title');
      s.engine.edit('title', 'Câblage', 'leave');
      if (leave) s.engine.leave('title');
      else s.engine.commit('title');
      open();
      await tick();
      expect(s.sent).toEqual([{ title: 'Faute' }, { title: 'Câblage' }]);
      expect(s.stored().title).toBe('Câblage');
    }
  });

  it('période décalée : les deux dates parties ensemble reviennent ensemble', async () => {
    const s = setup();
    s.engine.edit('fields.debut', '2027-02-01', 'now');
    await tick();
    expect(s.sent).toEqual([]);
    s.engine.edit('fields.echeance', '2027-02-10', 'now');
    await tick();
    expect(s.sent).toEqual([{ fields: { debut: '2027-02-01', echeance: '2027-02-10' } }]);
    await s.engine.undo();
    expect(s.stored().fields).toMatchObject({ debut: '2027-01-10', echeance: '2027-01-20' });
    expect(s.state().text).toBe('Enregistré à 14 h 05. Valeur d’avant remise : « Début », « Échéance ».');
    expect(s.engine.snapshot().canUndo).toBe(false);
  });

  it('retour en arrière devenu impossible : dit, la fiche garde ce qui est enregistré, le pas reste à refaire', async () => {
    const s = setup();
    s.engine.edit('fields.echeance', '2027-02-10', 'now');
    await tick();
    s.elsewhere({ fields: { debut: '2027-02-01' } });
    await s.engine.undo();
    expect(s.stored().fields.echeance).toBe('2027-02-10');
    expect(s.engine.snapshot()).toMatchObject({ dirty: false, canUndo: true });
    expect(s.state().text).toBe('Retour en arrière impossible : L’échéance précède le début.');
    s.elsewhere({ fields: { debut: '2027-01-10' } });
    await s.engine.undo();
    expect(s.stored().fields.echeance).toBe('2027-01-20');
  });

  it('échec d’envoi puis saisie retirée : plus rien à enregistrer, plus de phrase d’échec', async () => {
    const s = setup();
    s.refusals.push(new ApiError('INTERNAL', 'Disque plein.'), new ApiError('INTERNAL', 'Disque plein.'));
    s.engine.edit('title', 'Perdu', 'leave');
    s.engine.leave('title');
    await tick();
    expect(s.state().kind).toBe('failed');
    await s.engine.undo();
    expect(s.state()).toEqual({ kind: 'undone', text: 'Saisie retirée : « Titre ».' });
    expect(s.engine.blocked()).toBe(false);
  });

  it('« Le reste est enregistré » n’est pas dit pendant qu’une autre frappe attend', async () => {
    const s = setup();
    s.engine.edit('fields.priorite', 'haute', 'now');
    await tick();
    s.engine.edit('title', '', 'leave');
    s.engine.leave('title');
    expect(s.state().text).toContain('Le reste est enregistré.');
    s.engine.edit('fields.note', 'En cours', 'leave');
    expect(s.state().text).toBe('Non enregistré : « Titre », à corriger.');
  });

  it('deux gestes de la fiche en même temps passent l’un après l’autre', async () => {
    const s = setup();
    const seen: number[] = [];
    const write = async (item: Item) => {
      seen.push(item.rev);
      await Promise.resolve();
      return { ...item, rev: item.rev + 1 };
    };
    await Promise.all([s.engine.exclusive(write), s.engine.exclusive(write)]);
    expect(seen).toEqual([1, 2]);
  });

  it('verrouillage de l’espace (D-481) : la fiche nomme les champs pas encore enregistrés, envoi en cours compris', async () => {
    const s = setup();
    const unsaved = () => [...s.engine.snapshot().unsaved.keys()].sort();
    s.engine.edit('title', 'Câblage du site', 'leave');
    expect(unsaved()).toEqual(['title']);
    const open = s.hold();
    s.engine.leave('title');
    s.engine.edit('title', 'Câblage', 'leave'); // valeur de départ retapée pendant l'envoi : pas encore enregistrée
    expect(unsaved()).toEqual(['title']);
    open();
    expect(await s.engine.flush()).toBe(true);
    expect(s.stored().title).toBe('Câblage');
    expect(unsaved()).toEqual([]);
    // Échéance avant le début : elle reste à garder, pas la priorité, enregistrée.
    s.engine.edit('fields.echeance', '2027-01-01', 'now');
    s.engine.edit('fields.priorite', 'haute', 'now');
    expect(await s.engine.flush()).toBe(false);
    expect(unsaved()).toEqual(['fields.echeance']);
    s.engine.setUnreadable('fields.debut', true);
    expect(s.engine.snapshot().unsaved.get('fields.debut')).toBe('unreadable');
  });
});

describe('listes dépendantes (D-595)', () => {
  const lists = {
    ...type,
    fields: [
      { key: 'domaine', label: 'Domaine', type: 'enum', options: [{ key: 'materiel', label: 'Matériel' }, { key: 'logiciel', label: 'Logiciel' }] },
      { key: 'cause', label: 'Cause', type: 'enum', optionsFrom: 'domaine', options: [{ key: 'panne', label: 'Panne', parents: ['materiel'] }, { key: 'bogue', label: 'Bogue', parents: ['logiciel'] }] },
    ],
  } as unknown as ObjectTypeDef;
  const start = { fields: { domaine: 'materiel', cause: 'panne' } } as Partial<Item>;

  it('le choix vidé part avec la liste changée, en un seul envoi, et un seul « Annuler » rend les deux', async () => {
    const s = setup(start, { typeOf: () => lists });
    s.engine.edit('fields.domaine', 'logiciel', 'now', [['fields.cause', null]]);
    await tick();
    expect(s.sent).toEqual([{ fields: { domaine: 'logiciel', cause: null } }]);
    await s.engine.undo();
    expect(s.stored().fields).toEqual({ domaine: 'materiel', cause: 'panne' });
    expect(s.engine.snapshot().canUndo).toBe(false);
  });

  it('au clavier : le choix vidé attend la pause de la liste, jamais envoyé seul', async () => {
    const s = setup(start, { typeOf: () => lists });
    s.engine.edit('fields.domaine', 'logiciel', { pauseMs: KEYBOARD_CHOICE_PAUSE_MS }, [['fields.cause', null]]);
    await tick();
    expect(s.sent).toEqual([]);
    await vi.advanceTimersByTimeAsync(KEYBOARD_CHOICE_PAUSE_MS);
    expect(s.sent).toEqual([{ fields: { domaine: 'logiciel', cause: null } }]);
  });

  it('« Annuler » le dit à la partie locale, qui ne réveille alors aucun automatisme ; une saisie ordinaire, non (D-603)', async () => {
    const calls: unknown[] = [];
    const { engine, stored } = setup({}, {});
    const deps = (engine as unknown as { deps: AutosaveDeps }).deps;
    const { update } = deps;
    deps.update = (p) => (calls.push((p as { undo?: true }).undo), update(p));
    engine.edit('fields.priorite', 'haute', 'now');
    await engine.flush();
    await engine.undo();
    expect(calls).toEqual([undefined, true]);
    expect(stored().fields.priorite).toBeUndefined();
  });
});

describe('valeur posée à la place de la saisie (`put`, D-1346)', () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());
  it('part tout de suite, même par-dessus un texte illisible, et dit qu’elle est enregistrée', async () => {
    const s = setup();
    s.engine.setUnreadable('fields.charge', true);
    expect(await s.engine.put('fields.charge', 5)).toBe(true);
    expect(s.stored().fields.charge).toBe(5);
    expect(s.engine.snapshot().unsaved.size).toBe(0);
    expect(s.engine.snapshot().resets.get('fields.charge')).toBe(1);
    expect(await s.engine.put('fields.charge', 5)).toBe(true);
    expect(s.sent).toHaveLength(1);
  });
  it('retenue ou refusée, elle reste à l’écran et n’est pas dite enregistrée', async () => {
    const s = setup();
    expect(await s.engine.put('fields.charge', -1)).toBe(false);
    expect(s.sent).toHaveLength(0);
    expect(s.engine.snapshot().values.get('fields.charge')).toBe(-1);
    s.refusals.push(new ApiError('STORAGE', 'Disque plein.'));
    expect(await s.engine.put('fields.charge', 3)).toBe(false);
    expect(s.stored().fields.charge).toBeUndefined();
  });
});
