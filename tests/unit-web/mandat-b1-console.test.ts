/**
 * Mandat D-288, tranche B-1 — console de séance : table des touches (clavier et télécommande, L2bis-D1 et D7), garde de
 * saisie, pages bornées, mémoire de reprise sur le poste (L2bis-D9) et son rendu au retour dans la Tenue. Rendu statique
 * (`react-dom/server`, harnais `tests/unit-web/`) : les initialisations d'état s'exécutent, pas les effets.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it } from 'vitest';
import type { AgendaPoint } from '../../src/core/contracts/api/meetings';

const store = new Map<string, string>();
(globalThis as unknown as { window: object }).window = {
  localStorage: {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  },
};

const { consoleKeyCommand, isTypingTarget, pageAfter, slideKeyCommand } = await import('../../src/renderer/components/viewer/deck-session');
const { SessionConsole, SEANCE_PREFIX, parseSeanceMemory, readSeance, worthResuming } = await import('../../src/renderer/features/meetings/SessionConsole');
const { clampStartPage, isPdfOrImageFile, isPresentationFile } = await import('../../src/renderer/features/meetings/SlidesPane');

const point = (n: number, title: string): AgendaPoint => ({ id: `ag${n}`, meetingId: 'm1', position: n, title, itemId: null, notes: '', uncertain: false, updatedAt: '2026-12-07T09:00:00Z', updatedBy: 'Camille' });
const points = [point(1, 'Budget'), point(2, 'Calendrier'), point(3, 'Divers')];

describe('L2bis-D1, D7 : une seule table des touches de la séance', () => {
  it('télécommandes courantes : Page suivante / précédente, flèches gauche et droite, B ou point pour le noir', () => {
    expect(slideKeyCommand('PageDown')).toBe('suivante');
    expect(slideKeyCommand('ArrowRight')).toBe('suivante');
    expect(slideKeyCommand('PageUp')).toBe('precedente');
    expect(slideKeyCommand('ArrowLeft')).toBe('precedente');
    expect(slideKeyCommand('Home')).toBe('premiere');
    expect(slideKeyCommand('End')).toBe('derniere');
    expect(slideKeyCommand('b')).toBe('noir');
    expect(slideKeyCommand('B')).toBe('noir');
    expect(slideKeyCommand('.')).toBe('noir');
  });
  it('les flèches haut et bas, Espace, Entrée et les lettres restent à la console (défilement, boutons, saisie)', () => {
    for (const k of ['ArrowUp', 'ArrowDown', ' ', 'Enter', 'Escape', 'a', 'Tab', 'F5']) expect(slideKeyCommand(k), k).toBeNull();
  });
  it('pages bornées au document ; le noir ne déplace pas', () => {
    expect(pageAfter('suivante', 1, 3)).toBe(2);
    expect(pageAfter('suivante', 3, 3)).toBe(3);
    expect(pageAfter('precedente', 1, 3)).toBe(1);
    expect(pageAfter('precedente', 3, 3)).toBe(2);
    expect(pageAfter('premiere', 3, 3)).toBe(1);
    expect(pageAfter('derniere', 1, 3)).toBe(3);
    expect(pageAfter('noir', 2, 3)).toBeNull();
    expect(pageAfter('suivante', 1, 0)).toBeNull();
  });
  it('jamais pendant une saisie (notes du point, champ, liste, zone modifiable), ni avec un modificateur ou une répétition', () => {
    const ev = (over: Partial<Parameters<typeof consoleKeyCommand>[0]> = {}) => ({ key: 'PageDown', ctrlKey: false, altKey: false, metaKey: false, repeat: false, defaultPrevented: false, target: { tagName: 'BUTTON' }, ...over });
    expect(consoleKeyCommand(ev())).toBe('suivante');
    expect(consoleKeyCommand(ev({ key: 'b' }))).toBe('noir');
    for (const tagName of ['INPUT', 'TEXTAREA', 'SELECT', 'textarea']) expect(consoleKeyCommand(ev({ target: { tagName } })), tagName).toBeNull();
    expect(consoleKeyCommand(ev({ target: { tagName: 'DIV', isContentEditable: true } }))).toBeNull();
    expect(consoleKeyCommand(ev({ ctrlKey: true }))).toBeNull();
    expect(consoleKeyCommand(ev({ altKey: true }))).toBeNull();
    expect(consoleKeyCommand(ev({ metaKey: true }))).toBeNull();
    expect(consoleKeyCommand(ev({ repeat: true }))).toBeNull();
    expect(consoleKeyCommand(ev({ defaultPrevented: true }))).toBeNull();
    expect(isTypingTarget(null)).toBe(false);
    expect(isTypingTarget({ tagName: 'BODY' })).toBe(false);
  });
});

describe('L2bis-D4 : sources projetables', () => {
  it('présentations jointes à la réunion (inchangé) ; PDF et images jointes signalées, pas projetées depuis la pièce', () => {
    expect(isPresentationFile('comite.pptx')).toBe(true);
    expect(isPresentationFile('comite.pdf')).toBe(false);
    for (const f of ['pv.pdf', 'photo.PNG', 'a.jpg', 'b.jpeg', 'c.gif', 'd.webp']) expect(isPdfOrImageFile(f), f).toBe(true);
    expect(isPdfOrImageFile('note.docx')).toBe(false);
  });
  it('page de reprise bornée au document rouvert (document raccourci depuis)', () => {
    expect(clampStartPage(4, 2)).toBe(2);
    expect(clampStartPage(0, 2)).toBe(1);
    expect(clampStartPage(Number.NaN, 2)).toBe(1);
    expect(clampStartPage(2, 0)).toBe(1);
  });
});

describe('L2bis-D9 : mémoire de reprise sur le poste', () => {
  beforeEach(() => store.clear());
  const at = '2026-12-07T10:42:00.000Z';
  it('lit une mémoire valide ; refuse toute forme inattendue (aucune reprise plutôt qu’une reprise fausse)', () => {
    const ok = { pointId: 'ag2', secondes: 192, diapo: { source: 'd:doc1', page: 2 }, at };
    expect(parseSeanceMemory(JSON.stringify(ok))).toEqual(ok);
    expect(parseSeanceMemory(JSON.stringify({ ...ok, diapo: null, pointId: null }))).toEqual({ ...ok, diapo: null, pointId: null });
    for (const bad of [null, '', '{', '[]', '3', JSON.stringify({ ...ok, secondes: -1 }), JSON.stringify({ ...ok, secondes: 'x' }), JSON.stringify({ ...ok, at: 'hier' }), JSON.stringify({ ...ok, pointId: 4 }), JSON.stringify({ ...ok, diapo: { source: 'x:1', page: 1 } }), JSON.stringify({ ...ok, diapo: { source: 'a:1', page: 0 } }), JSON.stringify({ ...ok, diapo: { source: 'a:1', page: 1.5 } })]) {
      expect(parseSeanceMemory(bad), String(bad)).toBeNull();
    }
  });
  it('ne garde ni notes, ni image, ni titre : les champs inconnus sont oubliés', () => {
    const parsed = parseSeanceMemory(JSON.stringify({ pointId: 'ag2', secondes: 3, diapo: null, at, notes: 'secret', image: 'data:…', titre: 'X' }));
    expect(Object.keys(parsed!).sort()).toEqual(['at', 'diapo', 'pointId', 'secondes']);
  });
  it('une reprise n’est proposée que si la séance avait avancé', () => {
    expect(worthResuming(null, points)).toBe(false);
    expect(worthResuming({ pointId: 'ag1', secondes: 0, diapo: null, at }, points)).toBe(false);
    expect(worthResuming({ pointId: 'ag2', secondes: 0, diapo: null, at }, points)).toBe(true);
    expect(worthResuming({ pointId: null, secondes: 12, diapo: null, at }, points)).toBe(true);
    expect(worthResuming({ pointId: null, secondes: 0, diapo: { source: 'a:x', page: 1 }, at }, points)).toBe(true);
    // Point retiré depuis : reprise au premier point, proposée seulement si autre chose avait avancé.
    expect(worthResuming({ pointId: 'retire', secondes: 0, diapo: null, at }, points)).toBe(false);
  });
  it('au retour dans la Tenue : point et minuteur restaurés (en pause), avis « Reprendre la projection » / « Repartir du début »', () => {
    store.set(`${SEANCE_PREFIX}m1`, JSON.stringify({ pointId: 'ag2', secondes: 192, diapo: { source: 'a:att1', page: 2 }, at }));
    expect(readSeance('m1')).not.toBeNull();
    const html = renderToStaticMarkup(createElement(SessionConsole, { points, meetingId: 'm1', children: (p: AgendaPoint, _i: number, current: boolean) => createElement('li', { key: p.id, hidden: !current, 'data-p': p.title }) }));
    expect(html).toContain('data-seance-reprise');
    expect(html).toContain('Reprise au point « Calendrier », minuteur à 3:12 (en pause), diapositive 2');
    expect(html).toContain('Reprendre la projection');
    expect(html).toContain('Repartir du début');
    expect(html).toMatch(/data-console-current="true">Calendrier</);
    expect(html).toContain('3:12');
    expect(html).toMatch(/aria-pressed="false"[^>]*>Reprendre</);
  });
  it('autre réunion ou mémoire absente : aucune reprise, premier point et minuteur à zéro (comportement d’avant)', () => {
    store.set(`${SEANCE_PREFIX}autre`, JSON.stringify({ pointId: 'ag2', secondes: 192, diapo: null, at }));
    const html = renderToStaticMarkup(createElement(SessionConsole, { points, meetingId: 'm1', children: (p: AgendaPoint, _i: number, current: boolean) => createElement('li', { key: p.id, hidden: !current }) }));
    expect(html).not.toContain('data-seance-reprise');
    expect(html).toMatch(/data-console-current="true">Budget</);
    expect(html).toContain('0:00');
  });
  it('stockage local indisponible : la console s’ouvre normalement, sans reprise', () => {
    const w = (globalThis as unknown as { window: { localStorage: unknown } }).window;
    const saved = w.localStorage;
    w.localStorage = {
      getItem: () => {
        throw new Error('bloqué');
      },
    };
    try {
      expect(readSeance('m1')).toBeNull();
      const html = renderToStaticMarkup(createElement(SessionConsole, { points, meetingId: 'm1', children: (p: AgendaPoint) => createElement('li', { key: p.id }) }));
      expect(html).not.toContain('data-seance-reprise');
    } finally {
      w.localStorage = saved;
    }
  });
});
