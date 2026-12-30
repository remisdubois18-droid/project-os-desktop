/** D-1432 (UC-18) : courriels et téléphones d'une personne, lus dans ses fiches puis cherchés dans tous les textes. Noyau pur. */
import { describe, expect, it } from 'vitest';
import { contactMatcher, contactsOf, ownContactsOf, uniqueContacts } from '../../src/core/people/contacts';
import { nameMatcher, passagesAt } from '../../src/core/people/everything';

const keys = (v: string) => contactsOf(v).map((c) => c.key);

describe('contacts lus dans une fiche', () => {
  it('une valeur faite d’un contact, avec ou sans le mot qui l’annonce', () => {
    expect(keys('Perso.QD77@Exemple.test')).toEqual(['perso.qd77@exemple.test']);
    expect(keys('06 00 00 00 01')).toEqual(['0600000001']);
    expect(keys('+33 6 00 00 00 01')).toEqual(['0600000001']);
    expect(keys('Tél. 0600000001 / 01.00.00.00.02 poste 451')).toEqual(['0600000001', '0100000002']);
    expect(keys('qd77@exemple.test ou qd78@exemple.test')).toEqual(['qd77@exemple.test', 'qd78@exemple.test']);
  });
  it('un texte, une date, un numéro court ou le contact d’une autre personne : rien', () => {
    for (const v of ['Mme Roc, assistante : roc@exemple.test', '2031-02-01', '01/02/2031', '12345678', 'Quetzal Dupont', '', `${'x'.repeat(200)}@exemple.test`]) expect(keys(v)).toEqual([]);
  });
  it('l’adresse d’un service n’est pas prise d’office ; donnée à la main, elle est cherchée', () => {
    for (const v of ['accueil@exemple.test', 'Contact@exemple.test', 'no-reply@exemple.test', 'info@exemple.test']) {
      expect(ownContactsOf(v)).toEqual([]);
      expect(contactsOf(v)).toHaveLength(1);
    }
    expect(ownContactsOf('contacteuse@exemple.test')).toHaveLength(1);
  });
  it('un même numéro écrit deux fois ne compte qu’une fois', () => {
    expect(uniqueContacts([...contactsOf('06 00 00 00 01'), ...contactsOf('+33600000001'), ...contactsOf('a@exemple.test')]).map((c) => c.shown)).toEqual(['06 00 00 00 01', 'a@exemple.test']);
  });
});

describe('contacts cherchés dans un texte', () => {
  const m = contactMatcher([...contactsOf('qd77@exemple.test'), ...contactsOf('0600000001')]);
  const found = (t: string) => m.spans(t).map(([a, b]) => t.slice(a, b).trim());
  it('toutes les écritures', () => {
    expect(found('Écrire à QD77@exemple.test, ou au +33 (0)6 00 00 00 01.')).toEqual(['QD77@exemple.test', '+33 (0)6 00 00 00 01']);
    expect(found('Quetzal <qd77@exemple.test>; tél:06.00.00.00.01')).toEqual(['qd77@exemple.test', '06.00.00.00.01']);
  });
  it('ni une adresse plus longue, ni un numéro plus long, ni une adresse voisine', () => {
    for (const t of ['aqd77@exemple.test', 'qd77@exemple.test.fr', '106000000012', '0600000002', 'qd77 à exemple point test', '']) expect(found(t)).toEqual([]);
  });
  it('sans contact, rien n’est lu', () => expect(contactMatcher([]).spans('qd77@exemple.test 0600000001')).toEqual([]));
  it('le nom et le contact voisins donnent un seul passage', () => {
    const t = `${'a '.repeat(50)}Quetzal Dupont (qd77@exemple.test)${' b'.repeat(50)}`;
    expect(passagesAt(t, [...m.spans(t), ...nameMatcher(['Quetzal Dupont']).spans(t)], 4)).toEqual(['…a a Quetzal Dupont (qd77@exemple.test) b…']);
  });
});
