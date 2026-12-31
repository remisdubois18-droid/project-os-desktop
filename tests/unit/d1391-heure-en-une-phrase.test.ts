/** D-1391 — l'heure et les dates en mots dans l'ajout en une phrase : ce qui est lu, ce qui reste dans le titre, et le changement d'heure. */
import { describe, expect, it } from 'vitest';
import { parseQuickAdd, type QuickPart } from '../../src/core/domain/quick-add';
import { repeatText } from '../../src/core/domain/quick-repeat';

/** Jeudi 24 décembre 2026, 15 h 07 à Paris. */
const PARIS = 'Europe/Paris';
const NOW = '2026-12-24T14:07:00Z';
const analyse = (text: string, { now = NOW, today = '2026-12-24', zone = PARIS, refused = [] as string[] } = {}) => parseQuickAdd(text, { today, projects: [], people: [], refused, now: Date.parse(now), zone });
const said = (p: QuickPart): string => {
  if (p.kind === 'time') return `${p.day} ${p.time}${p.minutes === null ? '' : ` +${p.minutes}`}${p.past ? ' passée' : ''}`;
  if (p.kind === 'date') return p.date;
  if (p.kind === 'minutes') return `${p.minutes} min`;
  return p.kind === 'repeat' ? `${repeatText(p.rule)}, ${p.first}` : p.kind;
};
/** « titre | morceaux lus, dans l'ordre de la phrase ». */
const read = (text: string, more?: Parameters<typeof analyse>[1]) => {
  const r = analyse(text, more);
  return [r.title, ...r.parts.map(said)].join(' | ');
};

describe('D-1391 — l’heure', () => {
  it.each([
    ['Appeler Nadia demain à 14 h', 'Appeler Nadia | 2026-12-25 | 2026-12-25 14:00'],
    ['Appeler Nadia à 14h30 demain', 'Appeler Nadia | 2026-12-25 14:30 | 2026-12-25'],
    ['Appeler Nadia 16h30', 'Appeler Nadia | 2026-12-24 16:30'],
    ['Appeler Nadia vers 16 h', 'Appeler Nadia vers 16 h'],
    ['Point lundi à 9h', 'Point | 2026-12-28 | 2026-12-28 09:00'],
    ['Atelier vendredi de 14 h à 15 h 30', 'Atelier | 2026-12-25 | 2026-12-25 14:00 +90'],
    ['Atelier vendredi 14h-15h30', 'Atelier | 2026-12-25 | 2026-12-25 14:00 +90'],
    ['Atelier vendredi de 9 à 12h', 'Atelier | 2026-12-25 | 2026-12-25 09:00 +180'],
    ['Appeler Nadia demain soir à 8h', 'Appeler Nadia | 2026-12-25 | 2026-12-25 20:00'],
    ['Appeler Nadia demain à 2 h de l’après-midi', 'Appeler Nadia | 2026-12-25 | 2026-12-25 14:00'],
    ['Appeler Nadia demain à midi', 'Appeler Nadia | 2026-12-25 | 2026-12-25 12:00'],
    ['Relire le devis 45 min demain à 14h', 'Relire le devis | 45 min | 2026-12-25 | 2026-12-25 14:00'],
  ])('« %s »', (text, wanted) => expect(read(text)).toBe(wanted));

  it('compte « dans une heure » depuis l’instant présent, et passe minuit en le disant', () => {
    expect(read('Appeler Nadia dans une heure')).toBe('Appeler Nadia | 2026-12-24 16:07');
    expect(read('Appeler Nadia dans 30 minutes')).toBe('Appeler Nadia | 2026-12-24 15:37');
    expect(read('Appeler Nadia dans 10 heures')).toBe('Appeler Nadia | 2026-12-25 01:07');
    // Une date écrite à côté dit autre chose : on ne devine pas.
    expect(analyse('Appeler Nadia lundi dans une heure').parts.map((p) => p.kind)).toEqual(['date']);
  });

  it('une heure déjà passée reste aujourd’hui, et l’analyse le dit', () => {
    expect(read('Appeler Nadia à 9h')).toBe('Appeler Nadia | 2026-12-24 09:00 passée');
    expect(read('Appeler Nadia à 15h07')).toBe('Appeler Nadia | 2026-12-24 15:07');
    expect(read('Appeler Nadia demain à 9h')).toBe('Appeler Nadia | 2026-12-25 | 2026-12-25 09:00');
  });

  it('une heure de nuit écrite « à 3 h » n’est pas devinée : elle est signalée', () => {
    const r = analyse('Appeler Nadia demain à 3 h');
    expect([r.title, r.parts.map(said), r.unsure]).toEqual(['Appeler Nadia à 3 h', ['2026-12-25'], ['à 3 h']]);
    expect(read('Appeler Nadia demain à 3 h du matin')).toBe('Appeler Nadia | 2026-12-25 | 2026-12-25 03:00');
  });

  it.each(['Traiter le ticket 14', 'Relire le lot 14', 'Suivre le ticket 14 demande de Paul', 'Réunion entre 2h et 4h', 'Préparer la réunion de 14h', 'Envoyer avant 18h', 'Points 9h et 14h', 'Rouler à 90 km/h', 'Compter 8h par jour', 'Relire « rendez-vous 14h »'])('« %s » reste un titre', (text) => {
    expect(read(text)).toBe(text);
  });

  it.each([
    ['Déjeuner demain à midi et demi', 'Déjeuner | 2026-12-25 | 2026-12-25 12:30'],
    ['Déjeuner demain à midi et quart', 'Déjeuner | 2026-12-25 | 2026-12-25 12:15'],
    ['Déjeuner demain à midi moins le quart', 'Déjeuner | 2026-12-25 | 2026-12-25 11:45'],
    ['Déjeuner demain à midi 30', 'Déjeuner | 2026-12-25 | 2026-12-25 12:30'],
    ['Déjeuner demain à midi pile', 'Déjeuner | 2026-12-25 | 2026-12-25 12:00'],
    ['Appeler Nadia à dix-sept heures', 'Appeler Nadia | 2026-12-24 17:00'],
    ['Appeler Nadia à dix-sept heures trente demain', 'Appeler Nadia | 2026-12-25 17:30 | 2026-12-25'],
    ['Appeler Nadia demain à neuf heures quarante-cinq', 'Appeler Nadia | 2026-12-25 | 2026-12-25 09:45'],
    ['Appeler Nadia à vingt et une heures', 'Appeler Nadia | 2026-12-24 21:00'],
    ['Appeler Nadia demain à 9 heures moins le quart', 'Appeler Nadia | 2026-12-25 | 2026-12-25 08:45'],
    ['Appeler Nadia à 16 heures précises', 'Appeler Nadia | 2026-12-24 16:00'],
    ['Appeler Nadia à minuit moins le quart', 'Appeler Nadia | 2026-12-24 23:45'],
    ['Atelier demain de 10h à midi et demi', 'Atelier | 2026-12-25 | 2026-12-25 10:00 +150'],
    ['Atelier demain de quatorze heures à quinze heures trente', 'Atelier | 2026-12-25 | 2026-12-25 14:00 +90'],
    ['Fermer le site de 22h à minuit', 'Fermer le site | 2026-12-24 22:00 +120'],
    // Ce qui suit l'heure est une durée ou un compte, pas des minutes.
    ['Marcher demain à midi 30 min', 'Marcher | 2026-12-25 | 2026-12-25 12:00 | 30 min'],
    ['Recevoir à seize heures deux clients', 'Recevoir deux clients | 2026-12-24 16:00'],
  ])('minutes et heures en toutes lettres : « %s »', (text, wanted) => expect(read(text)).toBe(wanted));

  it.each(['Déjeuner à midi trente personnes', 'Recevoir à seize heures vingt clients', 'Appeler Nadia à minuit', 'Appeler Nadia à minuit et demi', 'Appeler Nadia à une heure et demie', 'Fermer le site de 22h à minuit et demi', 'Atelier 10h à midi trente personnes'])(
    'dans le doute, « %s » reste un titre entier',
    (text) => expect(read(text)).toBe(text),
  );

  it.each([
    'Passer la réunion de 14h à 16h', 'Passer la réunion à 16h', 'Changer l’heure de 14h à 16h', 'Modifier le point de 14h à 15h30', 'Mettre à jour le créneau 14h-16h', 'Passer le train de 14h à 16h', 'Passer la réunion lundi',
    'Appeler à 18h au plus tard', 'Appeler au plus tard à 18h', 'Appeler à 18h dernier délai', 'Appeler à 9h au plus tôt',
  ])('« %s » : un moment à changer ou une limite, pas l’heure de la tâche', (text) => expect(read(text)).toBe(text));

  it('les mêmes verbes, sans moment à changer, laissent l’heure et la date à la tâche', () => {
    expect(read('Passer à la pharmacie à 16h')).toBe('Passer à la pharmacie | 2026-12-24 16:00');
    expect(read('Changer les filtres demain à 9h')).toBe('Changer les filtres | 2026-12-25 | 2026-12-25 09:00');
    expect(read('Mettre à jour le site demain')).toBe('Mettre à jour le site | 2026-12-25');
    expect(read('Rentrer tard à 23h')).toBe('Rentrer tard | 2026-12-24 23:00');
    // Le mot qui dit un moment a son complément : le jour est celui de la tâche.
    expect(read('Passer un rendez-vous chez le dentiste demain')).toBe('Passer un rendez-vous chez le dentiste | 2026-12-25');
    expect(read('Modifier les horaires du site demain')).toBe('Modifier les horaires du site | 2026-12-25');
    expect(read('Mettre à jour les dates demain')).toBe('Mettre à jour les dates | 2026-12-25');
    expect(read('Passer la réunion du 12 au 15 janvier')).toBe('Passer la réunion du 12 au 15 janvier');
    expect(read('Changer la date demain')).toBe('Changer la date demain');
    expect(read('Passer le rendez-vous à demain')).toBe('Passer le rendez-vous à demain');
  });

  it('« 3 h » et « 2h » restent une durée', () => {
    expect(read('Relire le dossier 3 h')).toBe('Relire le dossier | 180 min');
    expect(read('Relire la version 2h')).toBe('Relire la version | 120 min');
  });

  it('un mot lu à tort se retire', () => {
    expect(read('Relire la note 14h', { refused: ['14h'] })).toBe('Relire la note 14h');
    expect(read('Point demain à 14 h', { refused: ['à 14 h'] })).toBe('Point à 14 h | 2026-12-25');
  });
});

describe('D-1391 — fuseau et changement d’heure', () => {
  it('l’heure lue est celle du poste, quel que soit son fuseau', () => {
    expect(read('Appeler Nadia dans une heure', { zone: 'America/New_York' })).toBe('Appeler Nadia | 2026-12-24 10:07');
    // À Auckland, le même instant est déjà le lendemain matin.
    expect(read('Appeler Nadia dans une heure', { zone: 'Pacific/Auckland', today: '2026-12-25' })).toBe('Appeler Nadia | 2026-12-25 04:07');
    expect(read('Appeler Nadia à 9h', { zone: 'Pacific/Auckland', today: '2026-12-25' })).toBe('Appeler Nadia | 2026-12-25 09:00');
  });
  it('la nuit du passage à l’heure d’été, une heure plus tard saute l’heure qui n’existe pas', () => {
    expect(read('Appeler Nadia dans une heure', { now: '2027-03-28T00:30:00Z', today: '2027-03-28' })).toBe('Appeler Nadia | 2027-03-28 03:30');
  });
  it('la nuit du retour à l’heure d’hiver, l’heure répétée compte pour une vraie heure', () => {
    expect(read('Appeler Nadia dans une heure', { now: '2026-10-25T00:30:00Z', today: '2026-10-25' })).toBe('Appeler Nadia | 2026-10-25 02:30');
    expect(read('Appeler Nadia dans 2 heures', { now: '2026-10-25T00:30:00Z', today: '2026-10-25' })).toBe('Appeler Nadia | 2026-10-25 03:30');
  });
  it('une heure écrite pour le lendemain du changement reste celle de la pendule', () => {
    expect(read('Appeler Nadia demain à 9h', { now: '2027-03-27T20:00:00Z', today: '2027-03-27' })).toBe('Appeler Nadia | 2027-03-28 | 2027-03-28 09:00');
  });
});

describe('D-1391 — dates en mots', () => {
  it('« vendredi prochain » est toujours celui de la semaine suivante', () => {
    const days = ['2026-12-21', '2026-12-22', '2026-12-23', '2026-12-24', '2026-12-25', '2026-12-26', '2026-12-27'];
    expect(days.map((today) => read('Livrer vendredi prochain', { today }))).toEqual(days.map(() => 'Livrer | 2027-01-01'));
    expect(read('Livrer vendredi', { today: '2026-12-21' })).toBe('Livrer | 2026-12-25');
    expect(read('Point vendredi prochain à 14h')).toBe('Point | 2027-01-01 | 2027-01-01 14:00');
  });
  it.each([
    ['Livrer fin janvier', 'Livrer | 2027-01-31'],
    ['Livrer fin du mois', 'Livrer | 2026-12-31'],
    ['Livrer début mars', 'Livrer | 2027-03-01'],
    ['Livrer au début du mois prochain', 'Livrer | 2027-01-01'],
    ['Livrer dans deux semaines', 'Livrer | 2027-01-07'],
    ['Livrer dans quatorze jours', 'Livrer | 2027-01-07'],
    ['Faire le bilan tous les trimestres', 'Faire le bilan | tous les 3 mois, le 24, 2026-12-24'],
    ['Faire le bilan chaque semestre', 'Faire le bilan | tous les 6 mois, le 24, 2026-12-24'],
    ['Payer le loyer le 1er lundi du mois', 'Payer le loyer | le 1er lundi de chaque mois, 2027-01-04'],
    ['Payer le loyer tous les premiers lundis du mois', 'Payer le loyer | le 1er lundi de chaque mois, 2027-01-04'],
    ['Faire le point le dernier vendredi de chaque mois à 9h', 'Faire le point | le dernier vendredi de chaque mois, 2026-12-25 | 2026-12-25 09:00'],
  ])('« %s »', (text, wanted) => expect(read(text)).toBe(wanted));
  it.each(['Préparer le comité du 1er lundi du mois', 'Livrer début du mois', 'Livrer courant mars'])('« %s » reste un titre', (text) => expect(read(text)).toBe(text));
});

describe('D-1391 — une date en chiffres se lit comme dans un champ de date (D-1437)', () => {
  it.each(['15/1/27', '15/01/27', '15/01/2027', '15-01-2027', '15.01.2027', 'le 15.1.2027', 'le 2027-01-15', 'pour 2027/01/15', 'avant le 2027-1-15', 'le 15.1.27', 'pour le 15-1-27', 'avant le 15.01.27', 'vendredi 15.1.27'])('%s', (date) => {
    expect(read(`Livrer ${date}`)).toBe('Livrer | 2027-01-15');
  });
  it('avec une heure après', () => {
    expect(read('Point le 2027-01-15 à 9h')).toBe('Point | 2027-01-15 | 2027-01-15 09:00');
  });
  it.each(['Livrer 31/2/2027', 'Livrer le 2027-02-31', 'Payer la facture 2027-01-15', 'Installer la version 1.2.2027', 'Changer la pièce 15-1-27', 'Relire export-15-01-2027', 'Relire 15.01.2027.csv', 'Traiter le 2027-01-15-16', 'Installer la 15.1.27', 'Installer pour 15.1.27', 'Traiter le 15.1.27.3', 'Rappeler le 06.12.34.56.78', 'Relire le 15-1-27/B', 'Livrer lundi 15.1.27'])(
    '%s : aucune date, rien n’est retiré',
    (text) => {
      expect(read(text)).toBe(text);
    },
  );
});
