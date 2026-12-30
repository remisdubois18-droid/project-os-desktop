/** D-1077 : la grille d'une visite s'écrit en clair dans ses constats, sans toucher au reste ; compte rendu et réserves la relisent. */
import { describe, expect, it } from 'vitest';
import { visitReportBody, type VisitReport } from '../../src/core/documents/visit-report';
import { GRID_POINTS_MAX, pastedPoints, pointsProblem, pointsWithoutReserve, readGrid, writeGrid, type GridPoint } from '../../src/core/visits';

const P: GridPoint[] = [
  { text: 'Extincteurs accessibles', state: 'ok' },
  { text: 'Issue de secours dégagée', state: 'ko' },
  { text: 'Ascenseur', state: 'na' },
  { text: 'Éclairage : sécurité', state: 'todo' },
];

describe('D-1077, la grille dans les constats', () => {
  it('écrite puis relue, à sa place, sans toucher au texte autour', () => {
    const notes = writeGrid('Temps sec.', P);
    expect(notes).toBe('Temps sec.\n\n## Points contrôlés\n- Conforme : Extincteurs accessibles\n- Non conforme : Issue de secours dégagée\n- Sans objet : Ascenseur\n- À contrôler : Éclairage : sécurité');
    const more = `${notes}\n\nVu avec le gardien.`;
    expect(readGrid(more)).toEqual({ before: 'Temps sec.', points: P, after: 'Vu avec le gardien.' });
    expect(writeGrid(more, P)).toBe(more);
    expect(writeGrid(more, P.slice(0, 1))).toBe('Temps sec.\n\n## Points contrôlés\n- Conforme : Extincteurs accessibles\n\nVu avec le gardien.');
    expect(writeGrid(more, [])).toBe('Temps sec.\n\nVu avec le gardien.');
  });
  it('un texte ordinaire n’est jamais pris pour une grille', () => {
    for (const t of ['', 'Rien à dire', 'Points contrôlés\nTout va bien', '- Conforme : seul, sans titre']) expect(readGrid(t)).toEqual({ before: t, points: [], after: '' });
    // Écrite à la main, avec une autre puce et sans les marques de l'application.
    expect(readGrid('Points contrôlés :\n\n* conforme : Porte\n* NON CONFORME : Rampe\nFin').points.map((p) => p.state)).toEqual(['ok', 'ko']);
  });
  it('un point tient sur une ligne ; rien de ce qui est écrit n’est changé ni coupé', () => {
    const [p] = readGrid(writeGrid('', [{ text: '  - Porte\n**coupe-feu**  ', state: 'ok' }])).points;
    expect(p).toEqual({ text: 'Porte **coupe-feu**', state: 'ok' });
    const long = 'mot '.repeat(200).trim();
    const main = `## Points contrôlés\n- Conforme : Dalle 60*40*20\n- Conforme : Porte [NF](https://exemple.invalid)\n- À contrôler : ${long}`;
    expect(writeGrid(main, readGrid(main).points)).toBe(main);
    expect(pastedPoints('Dalle 60*40*20', [])[0]!.text).toBe('Dalle 60*40*20');
    expect(pointsProblem(pastedPoints(long, []), [])).toContain('500 caractères au plus');
    const many = Array.from({ length: GRID_POINTS_MAX }, (_, n): GridPoint => ({ text: `P${n}`, state: 'todo' }));
    expect(pointsProblem(pastedPoints('un de plus', many), many)).toContain('il y en aurait 201');
    expect([pointsProblem([], many), pointsProblem(P, [])]).toEqual([null, null]);
  });
  it('liste collée : puces, numéros, doublons et lignes vides', () => {
    expect(pastedPoints('1. Porte\n\n- Rampe\nporte\n[x', P.slice(0, 1)).map((p) => p.text)).toEqual(['Porte', 'Rampe', '[x']);
    expect(pastedPoints('extincteurs  ACCESSIBLES', P)).toEqual([]);
  });
  it('une réserve déjà notée pour ce point n’est pas proposée de nouveau', () => {
    expect(pointsWithoutReserve(P, []).map((p) => p.text)).toEqual(['Issue de secours dégagée']);
    expect(pointsWithoutReserve(P, ['issue de secours  dégagée'])).toEqual([]);
    // Deux points de même texte : la réserve du premier ne cache pas le second (D-1257).
    const twice: GridPoint[] = [{ text: 'Éclairage', state: 'ko' }, { text: 'Éclairage', state: 'ko' }];
    expect(pointsWithoutReserve(twice, []).map((p) => p.text)).toEqual(['Éclairage', 'Éclairage (2)']);
    expect(pointsWithoutReserve(twice, ['Éclairage']).map((p) => p.text)).toEqual(['Éclairage (2)']);
  });
  it('compte rendu : constats, puis tableau, ce qui ne va pas d’abord', () => {
    const report = { visit: { notes: writeGrid('Temps sec.', P), photos: [], people: null }, seen: [], earlier: [] } as unknown as VisitReport;
    const { body } = visitReportBody(report, new Map());
    expect(body.find((b) => b.kind === 'table')).toMatchObject({ columns: ['Constat', 'Point'], rows: [['Non conforme', 'Issue de secours dégagée'], ['À contrôler', 'Éclairage : sécurité'], ['Conforme', 'Extincteurs accessibles'], ['Sans objet', 'Ascenseur']] });
    expect(JSON.stringify(body)).toContain('Temps sec.');
    expect(JSON.stringify(body)).not.toContain('- Conforme');
  });
});
