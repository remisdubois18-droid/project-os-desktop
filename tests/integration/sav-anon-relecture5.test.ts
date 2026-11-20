/**
 * Chantier SAV-ANON-COURRIELS — sixième passage de l'export anonymisé (intégration D-260) : coût de la lecture sans la
 * casse des noms de plusieurs mots (`backup/anonymize.ts`). La lecture ne passe plus par une alternance insensible à la
 * casse de tous les noms : premier mot cherché sur une copie du texte en minuscules, puis les seuls noms de ce premier mot.
 * Mêmes remplacements qu'avant ; si un nom porte un signe hors des signes sûrs (`CASE_UNSAFE`), l'ancienne lecture est gardée.
 * Mineur : identifiant de compte écrit en majuscules.
 */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { CASE_UNSAFE, loweredForNames } from '../../src/backend/modules/backup/anonymize';
import { newId } from '../../src/core/domain/ids';
import { methodeEssai } from '../fixtures/bao12/methode';
import { PSEUDONYM, anonymizerOver, openSpace, type Space } from './sav-anon-commun';

function parties(titles: string[]) {
  const def = methodeEssai();
  const project = { id: newId(), methodKey: def.key, methodVersion: def.version, fields: {} };
  const items = titles.map((title) => ({ id: newId(), projectId: project.id, typeKey: 'partie_prenante', title, fields: {}, origin: { kind: 'manual' } }));
  return { items, sections: { methods: [{ key: def.key, version: def.version, definition: def } as never], projects: [project as never], items: items as never } };
}

const FIRST = ['Octave', 'Jean', 'Marie', 'Paul', 'Anne', 'Luc', 'Zoé', 'Inès', 'Noé', 'Léa'];
const PROSE = 'Le comité a validé le dossier avec Octave et Jean de la structure, puis la séance est levée. ';

describe('sixième passage — coût et identité de la lecture sans la casse', () => {
  let sp: Space;
  beforeAll(async () => {
    sp = await openSpace();
  }, 120_000);
  afterAll(() => sp?.env.cleanup());

  it('coût : 2 000 noms de plusieurs mots, 200 000 caractères de prose sans nom à remplacer, sous une seconde', () => {
    const { sections } = parties(Array.from({ length: 2000 }, (_, n) => `${FIRST[n % 10]} Nom${n} de la Tour${n % 7}`));
    const a = anonymizerOver(sp.app, [], sections);
    const long = PROSE.repeat(Math.ceil(200_000 / PROSE.length));
    a.text(PROSE); // motifs préparés hors mesure
    let started = Date.now();
    expect(a.text(long)).toBe(long);
    expect(Date.now() - started).toBeLessThan(1_000);
    // Avec des noms à remplacer, dans d'autres casses et d'autres blancs.
    const p = a.text('Octave Nom0 de la Tour0');
    expect(p).toMatch(PSEUDONYM);
    const unit = `${PROSE}Vu OCTAVE  nom0 de\u00A0la tour0 et l’Octave Nom0 De La Tour0-bis. `;
    const mixed = unit.repeat(Math.ceil(200_000 / unit.length));
    started = Date.now();
    const out = a.text(mixed);
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(out.startsWith(`${PROSE}Vu ${p} et l’${p}-bis. `)).toBe(true);
    expect(out).not.toMatch(/nom0 /i);
  });

  it('mêmes remplacements que l’ancienne lecture (gardée par un second espace de noms, dont un nom grec)', () => {
    const titles = ['Octave Lemarchand', 'Lemarchand Vasseur', 'Octave Lemarchand (riverain)', 'Jean', 'Jean de La Tour', 'Jean-Pierre Petit', 'Association des riverains', 'Élise Müller', 'Élus', 'Dupont, Jean', 'Klaus Meister', 'Ida Weiß'];
    const fast = anonymizerOver(sp.app, [], parties(titles).sections);
    // Un nom grec n'est pas fait de signes sûrs : tous les noms de ce second pseudonymeur passent par l'ancienne lecture.
    const slow = anonymizerOver(sp.app, [], parties([...titles, 'Νίκος Παππάς']).sections);
    // Les numéros diffèrent d'un pseudonymeur à l'autre (un nom de plus) : chaque pseudonyme est ramené au titre qu'il remplace.
    const named = (a: typeof fast, out: string): string => {
      const titleOf = new Map(titles.map((t) => [a.text(t), t]));
      return out.replace(/Personne \d+/g, (p) => `<${titleOf.get(p) ?? p}>`);
    };
    const texts = [
      'Voir OCTAVE LEMARCHAND vasseur demain',
      'octave  lemarchand (RIVERAIN), puis Octave Lemarchand(riverain)',
      "l’ASSOCIATION DES\u00A0RIVERAINS, 'association des riverains', d’Association Des Riverains’s",
      'CR_jean DE la\ttour-v2.docx, JEAN-PIERRE PETIT, jean-Pierre  petit_x, Jean',
      'ÉLISE MÜLLER, élise müller, E\u0301lise Mu\u0308ller, élus, Élus',
      'DUPONT, JEAN ; dupont,  jean ; Dupont , Jean',
      'ИВАН ПЕТРОВ и иван  петров, ȘTEFAN',
      'Octave\\nLemarchand, octave\nLEMARCHAND, OctaveLemarchand, Octave Lemarchand2, xOctave Lemarchand',
      JSON.stringify({ t: 'Bonjour,\nl’OCTAVE LEMARCHAND\td’association des\nriverains', 'JEAN DE LA TOUR': 1 }),
      // Signes hors des signes sûrs dans le texte : grec, micro, s long, kelvin, ångström, eszett majuscule, I pointé.
      'Ω OCTAVE LEMARCHAND 5 \u00B5m, \u212Alaus Mei\u017Fter, KLAUS MEISTER, klaus mei\u017Fter, IDA WEI\u1E9E, ida wei\u1E9E',
      'jean de la tour \u0130, \u0130da Weiß, ELISE M\u0130LLER, octave lemarchand\u0130, \u0130octave lemarchand, \u212Bssociation des riverains',
      PROSE.repeat(20),
    ];
    for (const t of texts) expect(named(fast, fast.text(t)), t).toBe(named(slow, slow.text(t)));
    // Témoins : la lecture rapide remplace bien, signes hors des signes sûrs compris.
    const k = fast.text('Klaus Meister');
    expect(k).toMatch(PSEUDONYM);
    expect(fast.text('\u212Alaus Mei\u017Fter')).toBe(k);
    expect(fast.text('Voir OCTAVE  lemarchand')).toBe(`Voir ${fast.text('Octave Lemarchand')}`);
    expect(fast.text('ida wei\u1E9E')).toBe(fast.text('Ida Weiß'));
  });

  it('signes : la copie en minuscules garde la longueur et la nature de chaque signe, et vaut la casse du motif sans la casse', () => {
    const safe: string[] = [];
    const other: string[] = [];
    for (let c = 0; c <= 0x10ffff; c++) {
      if (c >= 0xd800 && c <= 0xdfff) continue;
      const ch = String.fromCodePoint(c);
      if (!CASE_UNSAFE.test(ch)) safe.push(ch);
      else if (!/[\p{Cn}\p{Co}]/u.test(ch)) other.push(ch);
    }
    expect(safe.length).toBeGreaterThan(1000);
    for (const sure of ['é', 'É', 'ü', 'Œ', 'ÿ', ' ', '\u00A0', '’', '\u02BC', '😀', '中', '\uFE0F', '\u0301', '№', '€']) expect(CASE_UNSAFE.test(sure), sure).toBe(false);
    for (const exclu of ['\u017F', '\u212A', '\u00B5', '\u0130', 'Σ', 'ς', '\u0345', '\u1E9E', '\u24B6', '\u2160', 'ж', 'Ș']) expect(CASE_UNSAFE.test(exclu), exclu).toBe(true);
    // Nature d'un signe pour les bornes d'un nom : lettre, accent, chiffre, autre ; un signe nommé par une borne ne change jamais.
    const BOUND = /[_'’‘\u02BC\-\\\s]/u;
    const nature = (ch: string): string => (BOUND.test(ch) ? ch : /\p{L}/u.test(ch) ? 'L' : /\p{M}/u.test(ch) ? 'M' : /\p{N}/u.test(ch) ? 'N' : 'autre');
    const safeSet = new Set(safe);
    const wrong: string[] = [];
    // Signes sûrs : minuscules de même longueur, de même nature, sûres elles aussi.
    for (const ch of safe) {
      const lower = loweredForNames(ch);
      if (lower === null || !safeSet.has(lower) || (lower !== ch && nature(lower) !== nature(ch))) wrong.push(`sûr ${ch.codePointAt(0)!.toString(16)}`);
    }
    // Tout signe sûr que le motif sans la casse tient pour égal à un autre a les mêmes minuscules, et inversement.
    const cased = safe.filter((ch) => ch.toLowerCase() !== ch || ch.toUpperCase() !== ch);
    const lowerOf = new Map(cased.map((ch) => [ch, ch.toLowerCase()]));
    const all = safe.join('');
    const escape = (v: string): string => v.replace(/[.*+?^${}()|[\]\\\-/]/g, '\\$&');
    for (const ch of cased) {
      const same = new Set(all.match(new RegExp(escape(ch), 'giu')) ?? []);
      for (const o of same) if (o.toLowerCase() !== lowerOf.get(ch)) wrong.push(`${ch}~${o}`);
      for (const [o, lower] of lowerOf) if (lower === lowerOf.get(ch) && !same.has(o)) wrong.push(`${ch}≠${o}`);
    }
    // Un signe sûr sans casse n'est égal qu'à lui-même pour le motif sans la casse (échantillon : un sur 97).
    const caseless = safe.filter((ch) => !lowerOf.has(ch) && !/[\s\p{M}]/u.test(ch)).filter((_, n) => n % 97 === 0);
    for (const ch of caseless) if (!(all.match(new RegExp(escape(ch), 'giu')) ?? []).every((m) => m === ch)) wrong.push(`sans casse ${ch}`);
    // Signes hors des signes sûrs (attribués) : la copie garde longueur et nature ; elle n'est un signe sûr que si le motif sans
    // la casse tient ce signe pour égal à un signe sûr — et c'est alors les minuscules de ce signe sûr.
    const valued: string[] = [];
    for (const ch of other) {
      const copy = loweredForNames(ch);
      const code = ch.codePointAt(0)!.toString(16);
      if (copy === null || nature(copy) !== nature(ch)) wrong.push(`hors ${code} : longueur ou nature`);
      const cased2 = ch.toLowerCase() !== ch || ch.toUpperCase() !== ch;
      const same = cased2 ? [...new Set(all.match(new RegExp(escape(ch), 'giu')) ?? [])] : [];
      if (same.length > 0) valued.push(code);
      if ((same.length > 0) !== (copy !== null && safeSet.has(copy))) wrong.push(`hors ${code} : copie ${copy} / égal à ${same.join('')}`);
      for (const o of same) if (o.toLowerCase() !== copy) wrong.push(`hors ${code} ~ ${o}`);
    }
    expect(wrong).toEqual([]);
    expect(valued).toEqual(['17f', '1e9e', '212a', '212b']);
  }, 300_000);

  it('identifiant de compte écrit en majuscules : remplacé comme en minuscules', async () => {
    const compte = await sp.app.call('access.createAccount', { name: 'Hugo Lambert' });
    const a = anonymizerOver(sp.app, []);
    const p = a.text(compte.id);
    expect(p).toMatch(PSEUDONYM);
    expect(compte.id.toUpperCase()).not.toBe(compte.id);
    expect(a.text(`Compte ${compte.id.toUpperCase()} retiré`)).toBe(`Compte ${p} retiré`);
  });
});
