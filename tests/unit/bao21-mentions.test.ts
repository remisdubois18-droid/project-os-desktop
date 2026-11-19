/**
 * BAO-21, étape 1 (UC-16, UC-37) : reconnaissance des mentions « @Nom » dans le texte d'un commentaire, fonction pure du noyau.
 * Règles : nom exact (`sameName`, espaces de bord seulement), alias confirmé, nom le plus long quand deux noms commencent pareil,
 * « @ » au milieu d'une adresse de courriel ignoré, nom inconnu non reconnu, rien n'est deviné (casse, accents, homonymes).
 */
import { describe, expect, it } from 'vitest';
import { findMentions, mentionSegments, mentionedPeople, type MentionPerson } from '../../src/core/mentions';

const PEOPLE: MentionPerson[] = [
  { name: 'Lucie' },
  { name: 'Jean' },
  { name: 'Jean Martin' },
  { name: 'Paul Durand', aliases: ['P. Durand'] },
];

const written = (text: string, people: readonly MentionPerson[] = PEOPLE) => findMentions(text, people).map((m) => [m.written, people[m.person]!.name]);

describe('reconnaissance des mentions', () => {
  it('nom exact précédé de « @ », en début, au milieu et en fin de texte', () => {
    expect(written('@Lucie peux-tu relire ?')).toEqual([['Lucie', 'Lucie']]);
    expect(written('Merci @Lucie, et bonne soirée')).toEqual([['Lucie', 'Lucie']]);
    expect(written('Pour @Lucie')).toEqual([['Lucie', 'Lucie']]);
  });

  it('positions : `start` sur « @ », `end` après le nom', () => {
    const [m] = findMentions('Voir @Lucie.', PEOPLE);
    expect(m).toMatchObject({ start: 5, end: 11, written: 'Lucie', person: 0 });
  });

  it('nom le plus long quand deux noms commencent pareil', () => {
    expect(written('@Jean Martin a fini')).toEqual([['Jean Martin', 'Jean Martin']]);
    expect(written('@Jean a fini')).toEqual([['Jean', 'Jean']]);
  });

  it('un nom suivi d’une lettre, d’un chiffre ou d’un trait d’union n’est pas reconnu', () => {
    expect(written('@Lucienne')).toEqual([]);
    expect(written('@Lucie2')).toEqual([]);
    expect(written('@Jean-Pierre')).toEqual([]);
    // « Jean Martinez » : « Jean Martin » ne convient pas, « Jean » suivi d'une espace oui (nom de la liste, écrit exactement).
    expect(written('@Jean Martinez')).toEqual([['Jean', 'Jean']]);
  });

  it('« @ » au milieu d’une adresse de courriel ignoré', () => {
    expect(written('écrire à lucie@Lucie.fr ou jean.martin@Jean.fr')).toEqual([]);
    expect(written('contact : a_b@Lucie')).toEqual([]);
  });

  it('nom inconnu, casse ou accent différents : non reconnus (rien n’est deviné)', () => {
    expect(written('@Nina @lucie @LUCIE @Lúcie')).toEqual([]);
    expect(written('@ Lucie')).toEqual([]);
  });

  it('alias confirmé : reconnu et rattaché à la personne', () => {
    expect(written('Vu avec @P. Durand hier')).toEqual([['P. Durand', 'Paul Durand']]);
    expect(written('@Paul Durand')).toEqual([['Paul Durand', 'Paul Durand']]);
  });

  it('homonymes (deux personnes du même nom) : aucune mention', () => {
    const twins: MentionPerson[] = [{ name: 'Lucie' }, { name: 'Lucie' }];
    expect(findMentions('@Lucie', twins)).toEqual([]);
    // Un alias d'une personne égal au nom d'une autre : ambigu aussi.
    expect(findMentions('@Lucie', [{ name: 'Lucie' }, { name: 'Lucie Morel', aliases: ['Lucie'] }])).toEqual([]);
  });

  it('noms de la liste comparés après retrait des espaces de bord seulement (`sameName`)', () => {
    expect(written('@Lucie', [{ name: '  Lucie ' }])).toEqual([['Lucie', '  Lucie ']]);
    expect(findMentions('@ ', [{ name: ' ' }])).toEqual([]);
  });

  it('plusieurs mentions, dans l’ordre du texte ; « @@Lucie » reconnu une fois', () => {
    expect(written('@Lucie et @Jean Martin, puis @Lucie')).toEqual([
      ['Lucie', 'Lucie'],
      ['Jean Martin', 'Jean Martin'],
      ['Lucie', 'Lucie'],
    ]);
    expect(written('@@Lucie')).toEqual([['Lucie', 'Lucie']]);
  });

  it('liste vide ou absente : aucune mention', () => {
    expect(findMentions('@Lucie', [])).toEqual([]);
  });
});

describe('segments d’affichage et personnes mentionnées', () => {
  it('découpe le texte en morceaux ordinaires et mentions, sans rien perdre', () => {
    const text = 'Bonjour @Lucie, voir <b>@Jean</b>';
    const segs = mentionSegments(text, PEOPLE);
    expect(segs.map((s) => s.text).join('')).toBe(text);
    expect(segs.filter((s) => s.mention).map((s) => s.text)).toEqual(['@Lucie', '@Jean']);
  });

  it('personnes mentionnées : indices distincts', () => {
    expect(mentionedPeople('@Lucie @Lucie @Jean', PEOPLE)).toEqual([0, 1]);
  });
});
