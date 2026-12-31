/** D-1110 : un horaire écrit librement se lit en heures, ou pas du tout. */
import { describe, expect, it } from 'vitest';
import { clockOf, readHours, spanText } from '../../src/core/domain/hours-text';
import { isAddress, splitAddress } from '../../src/core/domain/mail-lines';

const read = (t: unknown) => {
  const s = readHours(t);
  return s && spanText(s);
};

describe('horaire écrit', () => {
  it.each([
    ['14 h – 15 h 30', '14 h – 15 h 30'],
    ['14h-15h30', '14 h – 15 h 30'],
    ['14:00 - 15:30', '14 h – 15 h 30'],
    ['de 9 h 05 à 10 h', '9 h 05 – 10 h'],
    ['9-12h', '9 h – 12 h'],
    ['de 9 à 12 heures', '9 h – 12 h'],
    ['9 h – 12 h, 14 h – 17 h', '9 h – 17 h'],
    ['8h30', '8 h 30'],
    ['14 h 15', '14 h 15'],
    ['14 h, durée 2 h', '14 h'],
    ['22 h – 1 h', '22 h – 1 h'],
    ['20 h – 24 h', '20 h – 0 h'],
  ])('« %s »', (text, out) => expect(read(text)).toBe(out));
  it.each(['', 'le matin', 'salle 12', '25 h', 'le 14/03', '3 hommes', null, 14])('ne devine rien : %s', (text) => expect(read(text)).toBeNull());
  it('une heure du lendemain n’a pas d’heure de ce jour', () => {
    expect(readHours('22 h – 1 h')).toEqual({ start: 1320, end: 1500 });
    expect([clockOf(545), clockOf(1500)]).toEqual(['09:05', null]);
  });
});

describe('personne collée avec son adresse', () => {
  it.each([
    ['Alix Martin <alix@exemple.test>', 'Alix Martin', 'alix@exemple.test'],
    ['Alix Martin ; alix@exemple.test', 'Alix Martin', 'alix@exemple.test'],
    ['alix@exemple.test, Alix Martin', 'Alix Martin', 'alix@exemple.test'],
    ['Durand, Alix', 'Durand, Alix', null],
    ['Alix Martin (alix@exemple.test)', 'Alix Martin', 'alix@exemple.test'],
  ])('« %s »', (line, text, email) => expect(splitAddress(line)).toEqual({ text, email }));
  it('une adresse seule, entière', () => {
    expect([isAddress(' a@b.fr '), isAddress('a@b'), isAddress('a@b.fr, c@d.fr'), isAddress('')]).toEqual([true, false, false, false]);
  });
});

describe('cas relevés à la relecture', () => {
  it.each([
    ['20 h, durée 2 h', 1200, null],
    ['18 h (durée 1 h)', 1080, null],
    ['9 h à midi', 540, 720],
    ['de 9 h 30 à 11', 570, 660],
    ['20 h – minuit', 1200, 1440],
  ])('« %s »', (text, start, end) => {
    expect(readHours(text)).toEqual({ start, end });
  });
  it('l’après-midi n’est pas midi ; deux plages gardent leur trou', () => {
    expect(readHours('après-midi')).toBeNull();
    expect(readHours('9 h – 12 h, 14 h – 17 h')).toEqual({ start: 540, end: 1020, slots: [{ start: 540, end: 720 }, { start: 840, end: 1020 }] });
  });
  it.each(['9h-12h / 14h-17h', '9 h – 12 h/14 h – 17 h', 'de 9h à 12h / de 14h à 17h', '9-12h / 14-17h', '9h-12 / 14h-17'])('une barre entre deux plages garde leur trou : %s (D-1260)', (text) => {
    expect(readHours(text)).toEqual({ start: 540, end: 1020, slots: [{ start: 540, end: 720 }, { start: 840, end: 1020 }] });
  });
  it.each([
    ['9h/12h', { start: 540, end: 720 }],
    ['9/12 h', { start: 540, end: 720 }],
    ['9h/12h, 14h/17h', { start: 540, end: 1020, slots: [{ start: 540, end: 720 }, { start: 840, end: 1020 }] }],
  ])('entre deux heures seules, la barre dit « à » : %s', (text, out) => expect(readHours(text)).toEqual(out));
  it.each([
    ['20h-minuit', { start: 1200, end: 1440 }],
    ['9h-midi', { start: 540, end: 720 }],
    ['14h00 à 16h00 (2h)', { start: 840, end: 960 }],
    ['9 h – 12 h 30 (3 h 30)', { start: 540, end: 750 }],
    ['14h - après-midi libre', { start: 840, end: null }],
    ['14h, après midi', { start: 840, end: null }],
    ['10h (accueil 9h30)', { start: 600, end: null }],
    ['14:00-16:00 (2h)', { start: 840, end: 960 }],
    ['9:00-10:30 (1h30)', { start: 540, end: 630 }],
    ['14h-16h (soit 2h)', { start: 840, end: 960 }],
    ['14h-16h (2h environ)', { start: 840, end: 960 }],
    ['22h-1h (3h)', { start: 1320, end: 1500 }],
    ['9-12 h (180 min)', { start: 540, end: 720 }],
    ['18h (19h)', { start: 1080, end: 1140 }],
    ['9h-17h, pause-midi comprise', { start: 540, end: 1020 }],
    ['9h - 11h avant-midi', { start: 540, end: 660 }],
    ['9h30-midi', { start: 570, end: 720 }],
    ['9 heures-midi', { start: 540, end: 720 }],
  ])('« minuit » et « midi » après un tiret, une durée entre parenthèses : %s (D-1500)', (text, out) => expect(readHours(text)).toEqual(out));
  it.each([
    ['"Martin, Claire" <claire@exemple.test>', 'Martin, Claire'],
    ['"Martin, Claire"<claire@exemple.test>', 'Martin, Claire'],
    ["'Alix Martin' <alix@exemple.test>", 'Alix Martin'],
    ['« Alix Martin »', 'Alix Martin'],
    ["Alix O'Brien <alix@exemple.test>", "Alix O'Brien"],
    ['Alix "Lili" Martin', 'Alix "Lili" Martin'],
  ])('les guillemets autour du nom partent : %s (D-1260)', (line, name) => expect(splitAddress(line).text).toBe(name));
  it('une adresse avec apostrophe reste entière ; une adresse mal formée est refusée', () => {
    expect(splitAddress("Sean O'Brien <sean.o'brien@exemple.test>")).toEqual({ text: "Sean O'Brien", email: "sean.o'brien@exemple.test" });
    expect(splitAddress("'alix@exemple.test'")).toEqual({ text: '', email: 'alix@exemple.test' });
    for (const bad of ['a@b..fr', 'a@@x.fr', 'a\\b@x.fr', 'a@b']) expect(isAddress(bad), bad).toBe(false);
  });
});
