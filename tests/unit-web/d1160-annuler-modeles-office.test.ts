/** D-1160 à D-1162 — « Annuler » et « Rétablir » des modèles Word, Excel, PowerPoint et de message : ordre des gestes, et ce qui reste après un enregistrement. */
import { describe, expect, it } from 'vitest';
import type { NativeSheet, NativeSlide } from '../../src/core/contracts/api/documents';
import { bindingsIn } from '../../src/core/documents/template-slots';
import type { TemplateDesign, TemplateRunning } from '../../src/core/contracts/api/documents-template-editor';
import { canRedo, canUndo, tracked, trackChange, trackStep, type Tracked } from '../../src/renderer/components/undo/undo-history';
import { changedField, changeEnd, savedTitle, typedIn } from '../../src/renderer/features/documents/message-steps';
import { keptForeign, NOTHING_WRITTEN, type ForeignDraft } from '../../src/renderer/features/documents/template-editor/foreign-steps';
import { blocksMoved, changedPart } from '../../src/renderer/features/documents/template-editor/use-steps';
import { settingsChanged, settingsSaved, settingsTurn, type PlacedSettings, type WordSettings } from '../../src/renderer/features/documents/template-editor/word-steps';

describe('D-1161 — réglages d’un modèle Word, à leur rang parmi le texte', () => {
  const zone = (left: string) => ({ left, center: '', right: '' });
  const running = (left: string | null, more: Partial<TemplateRunning> = {}): TemplateRunning => ({ header: left === null ? null : zone(left), footer: null, skipFirst: false, refusal: null, ...more });
  const first: WordSettings = { running: running(null), page: { width: 210, height: 297, margins: { top: 25, right: 25, bottom: 25, left: 25 } }, aspect: { titleFont: 'Arial', textFont: 'Arial', accent: '1F5FBF', second: '1F5FBF' } };
  const start = () => tracked<PlacedSettings>({ value: first, at: 0 });
  const wide: WordSettings = { ...first, page: { ...first.page!, width: 297, height: 210 } };
  const headed: WordSettings = { ...wide, running: running('Service') };

  it('défait dans l’ordre des gestes : texte, page, texte, en-tête', () => {
    // Une étape de texte, la page, deux étapes de texte, l'en-tête.
    let t = settingsChanged(settingsChanged(start(), wide, 1, null, 1), headed, 3, null, 2);
    let text = 3;
    const seen: string[] = [];
    const undo = () => {
      if (settingsTurn(t, 'undo', text)) { t = trackStep(t, 'undo'); seen.push('réglage'); } else { text--; seen.push('texte'); }
    };
    for (let i = 0; i < 5; i++) undo();
    expect(seen).toEqual(['réglage', 'texte', 'texte', 'réglage', 'texte']);
    expect(t.now.value).toBe(first);
    const back: string[] = [];
    for (let i = 0; i < 5; i++) if (settingsTurn(t, 'redo', text)) { t = trackStep(t, 'redo'); back.push('réglage'); } else { text++; back.push('texte'); }
    expect(back).toEqual(['texte', 'réglage', 'texte', 'texte', 'réglage']);
    expect(t.now.value).toBe(headed);
  });
  it('sans réglage changé, tout revient au texte', () => {
    expect(settingsTurn(start(), 'undo', 0)).toBe(false);
    expect(settingsTurn(start(), 'redo', 0)).toBe(false);
  });
  it('un réglage remis à sa valeur ou une lettre effacée ne laissent pas d’étape, même après du texte', () => {
    expect(settingsChanged(start(), { ...first }, 4, null, 1).history.past).toEqual([]);
    const typed = settingsChanged(start(), { ...first, running: running('S') }, 4, 'champ', 1);
    expect(canUndo(typed.history)).toBe(true);
    const erased = settingsChanged(typed, { ...first }, 4, 'champ', 2);
    expect(canUndo(erased.history)).toBe(false);
    expect(erased.now.value).toBe(first);
  });
  it('après un enregistrement, on annule encore', () => {
    const t = settingsSaved(settingsChanged(start(), headed, 0, null, 1), headed, structuredClone(headed));
    expect(t.now.value).toEqual(headed);
    expect(trackStep(t, 'undo').now.value).toBe(first);
  });
  it('un en-tête écrit dans Word puis remplacé ne revient pas : le fichier ne l’a plus', () => {
    const fromWord: WordSettings = { ...first, running: running(null, { headerElsewhere: 'Papier du service' }) };
    const t = settingsChanged(tracked<PlacedSettings>({ value: fromWord, at: 0 }), headed, 0, null, 1);
    expect(trackStep(t, 'undo').now.value.running?.headerElsewhere).toBe('Papier du service');
    expect(canUndo(settingsSaved(t, headed, headed).history)).toBe(false);
    // Remis pendant l'envoi : l'écran montre ce que le fichier contient vraiment.
    expect(settingsSaved(trackStep(t, 'undo'), headed, headed).now.value.running).toBe(headed.running);
  });
  it('un en-tête qui ne peut pas revenir n’emporte pas les marges changées pendant l’envoi', () => {
    const fromWord: WordSettings = { ...first, running: running(null, { headerElsewhere: 'Papier du service' }) };
    const sent: WordSettings = { ...first, running: running('Service') };
    const t = settingsChanged(tracked<PlacedSettings>({ value: sent, at: 0 }), { ...fromWord, page: wide.page }, 0, null, 1);
    expect(settingsSaved(t, sent, sent).now.value).toEqual({ ...sent, page: wide.page });
  });
  it('ce qui change pendant l’envoi reste', () => {
    const t = settingsChanged(settingsChanged(start(), wide, 0, null, 1), headed, 0, null, 2);
    expect(settingsSaved(t, wide, structuredClone(wide)).now.value.running?.header?.left).toBe('Service');
  });
});

describe('D-1160 — composition : la feuille ou la diapositive changée se montre', () => {
  const deck = (...titles: string[]) => ({ kind: 'pptx', accent: '1F5FBF', slides: titles.map((title) => ({ kind: 'title', title })) }) as TemplateDesign;
  it.each([
    ['un texte changé ailleurs', deck('A', 'B', 'C'), deck('A', 'B', 'D'), 0, 2],
    ['une diapositive retirée revient', deck('A', 'C'), deck('A', 'B', 'C'), 0, 1],
    ['une diapositive ajoutée repart', deck('A', 'B', 'C'), deck('A', 'B'), 2, 1],
    ['la couleur seule change', deck('A', 'B'), { ...deck('A', 'B'), accent: '000000' } as TemplateDesign, 1, 1],
    ['celle qui est montrée a changé aussi', deck('A', 'B'), deck('B', 'A'), 1, 1],
  ])('%s', (_what, before, after, current, shown) => expect(changedPart(before, after, current)).toBe(shown));
});

describe('D-1160 — ce qui reste sûr après « Annuler »', () => {
  const free = (...texts: string[]) => ({ kind: 'pptx', accent: '1F5FBF', slides: [{ kind: 'free', title: '', blocks: texts.map((text) => ({ kind: 'text', x: 0, y: 0, w: 1, h: 1, text })) }] }) as unknown as TemplateDesign;
  it('des blocs qui changent de rang ou de nombre font perdre le bloc choisi, un seul bloc retouché non', () => {
    expect(blocksMoved(free('a', 'b'), free('b', 'a'), 0)).toBe(true);
    expect(blocksMoved(free('a', 'b'), free('a'), 0)).toBe(true);
    expect(blocksMoved(free('a', 'b'), free('a', 'c'), 0)).toBe(false);
  });
  it('une colonne reliée mais plus écrite ne compte pas', () => {
    const column = (name: string) => ({ column: name, source: name, label: name });
    const list = (...names: string[]) => ({ slot: 'risques', kind: 'list' as const, typeKey: 'risk', label: 'Risques', filter: 'all' as const, columns: names.map(column) });
    const text = '{{risques.titre}} {{risques.date}}';
    expect(bindingsIn(text, [list('titre', 'date', 'gravite')])).toEqual([list('titre', 'date')]);
    expect(bindingsIn('rien', [list('titre')])).toEqual([]);
  });
});

describe('D-1160 — fichier venu d’ailleurs', () => {
  const sheets = (...texts: string[]): NativeSheet[] => [{ name: 'Suivi', locked: null, columns: texts.length, rows: [{ line: 1, cells: texts.map((text, i) => ({ ref: `${'ABC'[i]}1`, text, kind: 'text', locked: null })) }] }];
  const slide = (n: number, text: string): NativeSlide => ({ number: n, part: `s${n}`, hidden: false, paragraphs: [{ part: `s${n}`, paragraph: 0, text, title: true, cell: null, locked: null }], notes: [] });
  const write = (t: Tracked<ForeignDraft>, more: Partial<ForeignDraft>) => trackChange(t, { ...t.now, ...more }, null, 1);
  it('après l’enregistrement, « Annuler » remet le texte d’avant, « Rétablir » le nouveau', () => {
    const t = keptForeign(write(tracked(NOTHING_WRITTEN), { cells: { 'Suivi!A1': 'Neuf' } }), { sheets: sheets('Vieux', 'x') }, { sheets: sheets('Neuf', 'x') });
    expect(t.now).toBe(NOTHING_WRITTEN);
    const back = trackStep(t, 'undo');
    expect(back.now.cells).toEqual({ 'Suivi!A1': 'Vieux' });
    expect(trackStep(back, 'redo').now).toBe(NOTHING_WRITTEN);
  });
  it('deux gestes enregistrés ensemble se défont un par un', () => {
    const t = write(write(tracked(NOTHING_WRITTEN), { slides: { 's1#0': 'Un' } }), { slides: { 's1#0': 'Un', 's2#0': 'Deux' } });
    const saved = keptForeign(t, { slides: [slide(1, 'A'), slide(2, 'B')] }, { slides: [slide(1, 'Un'), slide(2, 'Deux')] });
    const once = trackStep(saved, 'undo');
    expect(once.now.slides).toEqual({ 's1#0': 'Un', 's2#0': 'B' });
    expect(trackStep(once, 'undo').now.slides).toEqual({ 's1#0': 'A', 's2#0': 'B' });
  });
  it('des diapositives déplacées puis enregistrées vident la pile', () => {
    const slides = [slide(1, 'A'), slide(2, 'B')];
    const t = keptForeign(write(tracked(NOTHING_WRITTEN), { order: ['s2', 's1'] }), { slides }, { slides });
    expect(canUndo(t.history) || canRedo(t.history)).toBe(false);
  });
});

describe('D-1162 — modèle de message', () => {
  const text = (body: string, title = 'Point') => ({ title, subject: '', body });
  it('une nouvelle ligne ouvre une autre étape', () => {
    let t = tracked(text(''));
    for (const [i, body] of ['B', 'Bo', 'Bo\n', 'Bo\nA'].entries()) t = trackChange(t, text(body), typedIn('body', body), i);
    expect(trackStep(t, 'undo').now.body).toBe('Bo');
    expect(trackStep(trackStep(t, 'undo'), 'undo').now.body).toBe('');
  });
  it('dit le champ changé et la place du curseur', () => {
    expect(changedField(text('a'), text('b'))).toBe('body');
    expect(changedField(text('a'), text('a', 'Autre'))).toBe('title');
    expect(changedField(text('a'), text('a'))).toBeNull();
    expect(changeEnd('Bonjour , merci', 'Bonjour Léa, merci')).toBe('Bonjour Léa'.length);
    expect(changeEnd('Bonjour Léa, merci', 'Bonjour , merci')).toBe('Bonjour '.length);
  });
  it('le nom débarrassé de ses espaces par l’enregistrement ne se compte pas comme un geste', () => {
    const t = savedTitle(trackChange(tracked(text('')), text('', 'Relance '), null, 1), 'Relance ', 'Relance');
    expect(t.now.title).toBe('Relance');
    expect(trackStep(t, 'undo').now.title).toBe('Point');
  });
});
