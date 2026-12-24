/** D-563 — ajout rapide en français : ce qui est reconnu, ce qui reste dans le titre. */
import { describe, expect, it } from 'vitest';
import { minutesText, parseQuickAdd, readDuration, readMinutes } from '../../src/core/domain/quick-add';

/** Jeudi 24 décembre 2026. */
const today = '2026-12-24';
const ctx = {
  today,
  projects: [
    { id: 'p1', name: 'Refonte du site', code: 'SITE' },
    { id: 'p2', name: 'Déménagement', code: 'DEM' },
    { id: 'p3', name: 'Démarche qualité', code: null },
  ],
  people: ['Marie Martin', 'Paul Durand', 'Paul Petit', 'Élodie Noël'],
};
const read = (text: string, refused: string[] = []) => {
  const r = parseQuickAdd(text, { ...ctx, refused });
  const get = <K extends string>(k: K) => r.parts.find((p) => p.kind === k) as Record<string, unknown> | undefined;
  return { title: r.title, date: get('date')?.['date'], project: get('project')?.['id'], person: get('person')?.['name'], high: !!get('priority'), minutes: get('minutes')?.['minutes'], unknown: r.unknown };
};

describe('D-563 — ajout rapide', () => {
  it('lit tout d’une seule phrase, et le titre reste propre', () => {
    expect(read('Appeler le fournisseur demain #SITE @Marie !haute 30 min')).toEqual({ title: 'Appeler le fournisseur', date: '2026-12-25', project: 'p1', person: 'Marie Martin', high: true, minutes: 30, unknown: [] });
  });

  it.each([
    ['Payer aujourd’hui', 'Payer', '2026-12-24'],
    ['Payer après-demain', 'Payer', '2026-12-26'],
    ['Payer lundi', 'Payer', '2026-12-28'],
    ['Payer jeudi prochain', 'Payer', '2026-12-31'],
    ['Payer dans 3 jours', 'Payer', '2026-12-27'],
    ['Payer dans deux semaines', 'Payer', '2027-01-07'],
    ['Payer dans 2 mois', 'Payer', '2027-02-24'],
    ['Payer le 12 janvier', 'Payer', '2027-01-12'],
    ['Payer le 1er février 2028', 'Payer', '2028-02-01'],
    ['Payer avant le mardi 29 décembre', 'Payer', '2026-12-29'],
    ['Payer le 12/01', 'Payer', '2027-01-12'],
    ['Payer pour le 31/12/26', 'Payer', '2026-12-31'],
    ['Payer fin du mois', 'Payer', '2026-12-31'],
    ['Payer d’ici la fin de la semaine', 'Payer', '2026-12-25'],
    ['Payer la semaine prochaine', 'Payer', '2026-12-28'],
    ['Payer le mois prochain', 'Payer', '2027-01-01'],
    ['Payer le 12', 'Payer', '2027-01-12'],
    ['Payer vendredi 8', 'Payer', '2027-01-08'],
    ['Payer lundi 28 décembre', 'Payer', '2026-12-28'],
    ['Payer pour le 2/3', 'Payer', '2027-03-02'],
    ['Payer fin de la semaine prochaine', 'Payer', '2027-01-01'],
    ['Demain, appeler Paul', 'appeler Paul', '2026-12-25'],
  ])('« %s »', (text, title, date) => {
    const r = read(text);
    expect([r.title, r.date]).toEqual([title, date]);
  });

  it('laisse dans le titre ce qui n’est pas une échéance ni une durée', () => {
    for (const text of ['Relire le compte rendu de lundi', 'Passer au 12 rue des Lilas', 'Livrer le 12 cartons', 'Réunion à 14h', 'Point de 9 h à 10 h', 'Payer le 31/02', 'Écrire à paul@exemple-sa.fr', 'Lire le C#', 'Le lendemain de fête', 'Version 2/3/4/5', 'Support 24/7', 'Lire 2/3 du rapport', 'Poser 1/2 journée', 'Compte rendu du lundi 28 décembre', 'Bilan de la semaine prochaine', 'Bilan de la fin du mois', 'Payer chaque lundi', 'Envoyer avant 18h', 'Rappeler dans 2 h', 'Réunion 9h-10h', 'Réunion 14h30', 'Point 9 h - 10 h']) {
      const r = parseQuickAdd(text, ctx);
      expect([r.title, r.parts], text).toEqual([text, []]);
    }
  });

  it('un nom entier, un début unique ; un début qui désigne plusieurs choses est dit et reste', () => {
    expect(read('Voir @Paul Durand demain')).toMatchObject({ title: 'Voir', person: 'Paul Durand' });
    expect(read('Voir @paul')).toMatchObject({ title: 'Voir @paul', person: undefined, unknown: ['@paul'] });
    expect(read('Voir @elodie')).toMatchObject({ title: 'Voir', person: 'Élodie Noël' });
    expect(read('Tri #dem')).toMatchObject({ project: 'p2' });
    expect(read('Tri #démarche qualité')).toMatchObject({ title: 'Tri', project: 'p3' });
    expect(read('Tri #inconnu')).toMatchObject({ title: 'Tri #inconnu', unknown: ['#inconnu'] });
  });

  it('un morceau refusé reste dans le titre', () => {
    expect(read('Préparer lundi', ['lundi'])).toMatchObject({ title: 'Préparer lundi', date: undefined });
    expect(read('Voir @Marie demain', ['@Marie'])).toMatchObject({ title: 'Voir @Marie', person: undefined, date: '2026-12-25' });
  });

  it('une heure de rendez-vous n’est pas une durée, une vraie durée l’est', () => {
    expect(read('Appeler Paul lundi 14h')).toMatchObject({ title: 'Appeler Paul 14h', date: '2026-12-28', minutes: undefined });
    expect(read('Réunion demain 9h30')).toMatchObject({ title: 'Réunion 9h30', minutes: undefined });
    expect(read('Réunion demain 7h')).toMatchObject({ title: 'Réunion 7h', minutes: undefined });
    expect(read('Relire demain 2h')).toMatchObject({ title: 'Relire', date: '2026-12-25', minutes: 120 });
    expect(['Relire 1,5 h', 'Relire 0.5h', 'Relire 2,5 heures', 'Relire 1h30min'].map((t) => [read(t).title, read(t).minutes])).toEqual([['Relire', 90], ['Relire', 30], ['Relire', 150], ['Relire', 90]]);
    expect(read('Voir avec @Marie.')).toMatchObject({ title: 'Voir avec.', person: 'Marie Martin' });
  });

  it('durées : lues et écrites', () => {
    expect(['Relire 1h30', 'Relire 2 h', 'Relire 45min', 'Relire pendant 1 heure'].map((t) => read(t).minutes)).toEqual([90, 120, 45, 60]);
    expect([5, 60, 95, 150].map(minutesText)).toEqual(['5 min', '1 h', '1 h 35', '2 h 30']);
    expect(['45', '45 min', '1h30', '1,5 h', '2 h', '0', 'x', '25 h'].map(readMinutes)).toEqual([45, 45, 90, 90, 120, null, null, null]);
    expect(['24 h', '24 h 01', '100 h', '1441'].map(readMinutes)).toEqual([1440, null, null, null]);
    // Trop long n'est pas illisible : l'écran dit lequel des deux.
    expect(['25 h', '100 h 30', 'x', '0'].map(readDuration)).toEqual([1500, 6030, null, null]);
  });
});
