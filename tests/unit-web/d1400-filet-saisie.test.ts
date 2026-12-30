/**
 * D-1400 — filet commun : une copie toutes les quelques secondes de ce qui n'est pas enregistré, sous le même identifiant, retirée dès qu'il
 * n'y a plus rien à perdre. Règles du filet (`TypingNet`) et du registre (`collect(…, 'net')`), avec de faux champs ; l'application entière
 * est arrêtée brutalement dans `tests/e2e/d1400-arret-brutal.spec.ts`.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { UnsavedAboutRef } from '../../src/core/contracts/api/ui';
import { nextRank, TypingLedger, type FieldKind, type KeptField, type Snapshot, type TrackedField } from '../../src/renderer/components/typing-ledger';
import { heldByNet, NET_PACE, TypingNet } from '../../src/renderer/components/typing-net';

const snap = (value: string, about: UnsavedAboutRef | null = null, typed = true): Snapshot => ({ key: {}, about, typed, fields: [{ label: 'Note', value }] });
const FICHE: UnsavedAboutRef = { kind: 'item', id: 'fiche-1' };

function bench() {
  const db = new Map<string, KeptField[]>();
  let seq = 0;
  const state = { now: [] as Snapshot[], refuse: false, left: 0, writes: 0 };
  const net = new TypingNet({
    waiting: () => state.now,
    keep: async (id, fields) => {
      if (state.refuse) throw new Error('disque plein');
      state.writes++;
      const at = id ?? `copie-${++seq}`;
      db.set(at, fields);
      return at;
    },
    discard: async (id) => void db.delete(id),
    left: () => void state.left++,
  });
  const texts = () => [...db.values()].map((f) => f.map((x) => x.value).join('|'));
  return { net, db, state, texts };
}
const wait = (ms: number) => vi.advanceTimersByTimeAsync(ms);

beforeEach(() => void vi.useFakeTimers());
afterEach(() => void vi.useRealTimers());

describe('filet commun', () => {
  it('copie au bout du délai, même si la frappe continue ; ensuite la même copie, refaite seulement si le texte change', async () => {
    const { net, db, state, texts } = bench();
    state.now = [snap('Un')];
    net.touched();
    await wait(NET_PACE.ms - 1);
    expect(db.size).toBe(0);
    state.now = [snap('Un deux')];
    net.touched();
    await wait(1);
    expect(texts()).toEqual(['Un deux']);
    const [id] = db.keys();
    expect(heldByNet(id!)).toBe(true);
    await wait(NET_PACE.ms * 3);
    expect(state.writes).toBe(1);
    state.now = [snap('Un deux trois')];
    await wait(NET_PACE.ms);
    expect([...db.keys()]).toEqual([id]);
    expect(texts()).toEqual(['Un deux trois']);
  });

  it('enregistré : la copie part tout de suite ; plus aucun relevé ensuite', async () => {
    const { net, db, state } = bench();
    state.now = [snap('Un')];
    net.touched();
    await wait(NET_PACE.ms);
    state.now = [];
    net.settled();
    await wait(NET_PACE.settledMs);
    expect(db.size).toBe(0);
    expect(vi.getTimerCount()).toBe(0);
  });

  it('une copie par fiche ; de seuls choix ne font pas de copie', async () => {
    const { net, db, state, texts } = bench();
    state.now = [snap('Page'), snap('Fiche', FICHE), snap('Haute', { kind: 'item', id: 'autre' }, false)];
    net.touched();
    await wait(NET_PACE.ms);
    expect(texts()).toEqual(['Page', 'Fiche']);
    state.now = [snap('Fiche', FICHE)];
    await wait(NET_PACE.ms);
    expect(texts()).toEqual(['Fiche']);
    expect(db.size).toBe(1);
  });

  it('copie refusée (disque plein) : un nouvel essai plus tard, sans rafale', async () => {
    const { net, state, texts } = bench();
    state.now = [snap('Un')];
    state.refuse = true;
    net.touched();
    await wait(NET_PACE.ms * 2);
    state.refuse = false;
    await wait(NET_PACE.ms);
    expect(texts()).toEqual([]);
    await wait(NET_PACE.afterFailureMs);
    expect(texts()).toEqual(['Un']);
  });

  it('verrouillage : les copies sont remises à la mise à l’abri, le filet se tait, puis reprend si l’espace reste ouvert', async () => {
    const { net, db, state, texts } = bench();
    state.now = [snap('Page'), snap('Fiche', FICHE)];
    net.touched();
    await wait(NET_PACE.ms);
    const ids = [...db.keys()];
    expect([...(await net.handOver())]).toEqual([['', ids[0]], ['item:fiche-1', ids[1]]]);
    // Plus tenues par l'écriture : l'accueil doit pouvoir les proposer.
    expect(ids.map(heldByNet)).toEqual([false, false]);
    await net.forget();
    await net.now();
    net.touched();
    await wait(NET_PACE.ms * 2);
    expect([...db.keys()]).toEqual(ids);
    db.clear();
    net.resume();
    await wait(NET_PACE.ms);
    expect(texts()).toEqual(['Page', 'Fiche']);
  });

  it('sortie choisie : tout part ; arrêt sans réponse : dernière copie gardée', async () => {
    const a = bench();
    a.state.now = [snap('Un')];
    a.net.touched();
    await wait(NET_PACE.ms);
    await a.net.forget();
    expect(a.db.size).toBe(0);

    const b = bench();
    b.state.now = [snap('Jamais encore copié')];
    b.net.touched();
    await b.net.now();
    expect(b.texts()).toEqual(['Jamais encore copié']);
  });

  it('écran en panne : la copie du texte disparu reste et se propose ; celle d’un texte encore à l’écran continue', async () => {
    const { net, db, state } = bench();
    state.now = [snap('Perdu avec l’écran', FICHE), snap('Toujours là')];
    net.touched();
    await wait(NET_PACE.ms);
    const [fiche, page] = [...db.keys()];
    state.now = [snap('Toujours là')];
    net.screenFailed();
    await wait(0);
    expect(state.left).toBe(1);
    expect([heldByNet(fiche!), heldByNet(page!)]).toEqual([false, true]);
    await wait(NET_PACE.ms * 2);
    expect([...db.keys()]).toEqual([fiche, page]);
  });
});

class FakeField implements TrackedField {
  shown = true;
  button = false;
  own = false;
  brief = false;
  readonly id: string;
  constructor(readonly name: string, public value: string | null = '', readonly kind: FieldKind = 'text', readonly inDialog = false) {
    this.id = name;
  }
  label = () => this.name;
  about = () => null;
  connected = () => this.shown;
  present = () => this.shown;
  awaitsButton = () => this.button;
  saving = () => null;
  read = () => this.value;
  apart = () => this.own;
}
function type(ledger: TypingLedger, f: FakeField, value: string): FakeField {
  ledger.visit(f, () => f);
  f.value = value;
  ledger.touch(f, () => f);
  return f;
}
const lost = (l: TypingLedger, since: number | null = null) => l.collect(since, 'net').flatMap((s) => s.fields.map((f) => f.value));

describe('registre : ce qu’un arrêt brutal ferait perdre', () => {
  it('ni ce qu’un éditeur garde lui-même, ni un bulletin anonyme ; le verrouillage, lui, les voit toujours', () => {
    const l = new TypingLedger();
    type(l, new FakeField('Titre du modèle'), 'Gardé ailleurs').own = true;
    type(l, new FakeField('Note'), 'À garder');
    expect(lost(l)).toEqual(['À garder']);
    expect(l.collect(null).flatMap((s) => s.fields.map((f) => f.value))).toEqual(['Gardé ailleurs', 'À garder']);
  });

  it('réunion : dès que l’écran a écrit sa propre copie, le filet n’en fait plus, même entre deux frappes', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Notes de séance'), 'Point 1');
    l.saved({ key: 'reunion', value: 'Point 1' }, 'copy');
    type(l, f, 'Point 1, suite');
    expect(lost(l)).toEqual([]);
  });

  it('champ d’une ligne sans formulaire ni bouton : un réglage de l’affichage ; avec un formulaire modifié, une fenêtre ou un bouton : une saisie', () => {
    const l = new TypingLedger();
    const f = new FakeField('Depuis le');
    f.brief = true;
    type(l, f, '2026-01-01');
    expect(lost(l)).toEqual([]);
    f.button = true;
    expect(lost(l)).toEqual(['2026-01-01']);
    f.button = false;
    expect(lost(l, 0)).toEqual(['2026-01-01']);
    const d = new FakeField('Titre', '', 'text', true);
    d.brief = true;
    type(l, d, 'Dans une fenêtre');
    expect(lost(l)).toEqual(['Dans une fenêtre']);
  });

  it('texte envoyé puis vidé par l’écran : rien à garder ; texte repris par le formulaire sans envoi : gardé', () => {
    const l = new TypingLedger();
    const f = type(l, new FakeField('Commentaire'), 'Bonjour à tous');
    const sending = { params: { text: 'Bonjour à tous' }, at: nextRank() };
    l.passed(sending);
    f.value = '';
    expect(lost(l)).toEqual([]);
    const since = nextRank();
    const g = type(l, new FakeField('Destinataires'), 'Alice');
    g.value = '';
    expect(lost(l, since)).toEqual(['Alice']);
  });
});
