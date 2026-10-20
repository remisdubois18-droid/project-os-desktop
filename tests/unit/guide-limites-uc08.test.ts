/**
 * UC-08, tranches T8 et T8-b : les guides écrivent les limites décidées le 2026-10-18 (D-UC08-5 (A), D-UC08-6 (A), D-UC08-7 (i7), D-UC08-8) et leurs précisions du 2026-10-19 (Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W,
 * Q-RO-IA, Q-DES-W). « Conçu, non disponible » ne porte que sur les refus (rejet de proposition, acceptation, demandes à l'assistant, suppression, création), jamais sur ce que le code permet déjà. Les guides ne
 * disent plus que la visibilité selon les droits est « non faite » ou que l'exception est « la visibilité selon les droits ».
 * L'essai lit les deux guides tels quels ; il échoue si une des mentions manque ou si l'ancienne formulation revient.
 */
import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

const lire = (nom: string) => readFileSync(new URL(`../../docs/guide/${nom}`, import.meta.url), 'utf8').replace(/\r\n/g, '\n');
const ligneUc08 = (texte: string) => {
  const lignes = texte.split('\n').filter((l) => l.includes('UC-08') && l.trim().startsWith('|'));
  return lignes.filter((l) => /droits par champ/.test(l) || /visibilité/.test(l));
};

describe.each(['etats.md', '03-methodes-studio.md'])('guide %s, ligne UC-08', (nom) => {
  const texte = lire(nom);
  const ligne = ligneUc08(texte).join('\n');
  it('porte une ligne UC-08 sur les limites', () => {
    expect(ligne).not.toBe('');
  });
  it('dit que les droits par champ sont non prévus pour l’instant', () => {
    expect(ligne).toMatch(/droits par champ non prévus pour l’instant/);
  });
  it('dit que le droit par champ est non prévu, en lecture comme en modification', () => {
    expect(ligne).toMatch(/lit tous les champs/);
    expect(ligne).toMatch(/peut le modifier peut en modifier tous les champs/);
  });
  it('dit qu’aucune vue n’est réservée à des rôles, que le masquage est conçu, non disponible et que « voir la vue » pourra s’ajouter', () => {
    expect(ligne).toMatch(/vue réservée à des rôles non prévue pour l’instant/);
    expect(ligne).toMatch(/dont aucun type n’est lisible : conçu, non disponible/);
    expect(ligne).not.toMatch(/décidé, non construit|décidés, à construire/);
    expect(ligne).toMatch(/« voir la vue » pourra s’ajouter plus tard/);
    expect(ligne).not.toMatch(/voir la vue » prévu/);
  });
  it('dit que le compte rendu nomme les éléments et leurs titres, vu en entier par le lecteur de la réunion (i7)', () => {
    expect(ligne).toMatch(/tout lecteur qui voit le compte rendu le voit en entier/);
    expect(ligne).toMatch(/nomme les éléments \(référence, titre et faits clés — responsable, échéance, date — au moment de la préparation\)/);
    expect(ligne).toMatch(/y compris ceux que ce lecteur ne peut pas lire/);
    expect(ligne).not.toMatch(/lecteur de la réunion voit le compte rendu en entier/);
  });
  it('dit que « Préparer le compte rendu » reste ouvert à tout rédacteur, qui relit titres et faits clés actuels (R1)', () => {
    expect(ligne).toMatch(/« Préparer le compte rendu » reste ouvert à tout rédacteur de la réunion/);
    expect(ligne).toMatch(/relire le titre et les faits clés actuels d’éléments qu’il ne lit pas/);
  });
  it('emploie les états de la légende : lecture seule imposée par le noyau sur le poste détenteur, conçue non disponible ; copie partielle déjà vérifiée', () => {
    expect(ligne).toMatch(/lecture seule du lecteur partiel : conçu, non disponible sur le poste qui détient le projet, où le noyau doit l’imposer/);
    expect(ligne).toMatch(/la copie partielle reçue sur un autre poste est déjà en lecture seule \(vérifié sous Linux, e2e `copie-partielle\.spec\.ts`, vert sur l’application assemblée, CH-93\)/);
    expect(ligne).toMatch(/accès des personnes désignées : conçu, non disponible/);
    expect(ligne).not.toMatch(/en construction|décidés?, à construire/);
  });
  it('cite D-UC08-8 : le titre reste visible au lecteur de la réunion sans ouvrir l’élément', () => {
    expect(ligne).toMatch(/le titre d’un élément repris à l’ordre du jour ou visé par une proposition reste visible au lecteur de la réunion, sans ouvrir l’élément sauf s’il y est désigné \(D-UC08-8\)/);
  });
  it('cite les décisions sources du 2026-10-18 et leurs précisions du 2026-10-19', () => {
    expect(ligne).toMatch(/D-UC08-2, D-UC08-5, D-UC08-6, D-UC08-7, D-UC08-8, D-UC08-ACC, `DECISIONS\.md`, 2026-10-18/);
    expect(ligne).toMatch(/précisées le 2026-10-19 par Q-RO, Q-PART, Q-DES, Q-VIS, Q-COPY, Q-ACC-W, Q-RO-IA, Q-DES-W, `DECISIONS\.md`, 2026-10-19/);
  });
  it('Q-RO et Q-PART : portée partielle au sens du code, écritures de la réunion gardées, pas d’acceptation de proposition', () => {
    expect(ligne).toMatch(/portée partielle au sens du code \(lecture limitée à un type ou à des objets, sans « Lire un projet »\), sauf sur les actions où il est désigné \(D-UC08-2, Q-PART\)/);
    expect(ligne).toMatch(/garde les écritures de sa réunion selon ses rôles, ce qui reste permis, sauf le rejet d’une proposition pour un rédacteur limité aux réunions \(Q-RO\)/);
    expect(ligne).toMatch(/ce rejet, décidé par Q-RO : conçu, non disponible/);
    expect(ligne).toMatch(/refus de l’acceptation d’une proposition : conçu, non disponible/);
    expect(ligne).not.toMatch(/ne peut pas accepter une proposition \(Q-RO\)/);
    expect(ligne).not.toMatch(/écritures de sa réunion[^;]*conçu, non disponible/);
  });
  it('Q-RO-IA et Q-DES-W : « conçu, non disponible » porte sur les refus, jamais sur ce que le code permet déjà', () => {
    expect(ligne).toMatch(/ce rédacteur peut faire extraire par l’assistant les actions de la transcription de sa réunion/);
    expect(ligne).toMatch(/publier ces propositions selon ses rôles, ce qui reste permis \(Q-RO-IA\)/);
    expect(ligne).toMatch(/refus de l’acceptation de ces propositions et de toute autre demande à l’assistant : conçu, non disponible/);
    expect(ligne).toMatch(/en change l’état selon ses rôles, ce qui reste permis \(Q-DES-W\)/);
    expect(ligne).toMatch(/refus de la supprimer et de créer un élément : conçu, non disponible/);
    expect(ligne).toMatch(/« lecture et modification », elle en modifie les champs et en change l’état, sans la supprimer ni créer d’élément, Q-DES-W/);
    expect(ligne).not.toMatch(/(publier ces propositions|en change l’état selon ses rôles)[^;]*conçu, non disponible/);
  });
  it('Q-DES, Q-VIS, Q-COPY et Q-ACC-W : accès des personnes désignées', () => {
    expect(ligne).toMatch(/personne citée dans tout champ « personne » d’un élément de type action, Q-DES/);
    expect(ligne).toMatch(/« Mon travail » la référence et le titre de l’action avec la demande, Q-VIS/);
    expect(ligne).toMatch(/copiée sur son poste en lecture seule, Q-COPY/);
    expect(ligne).toMatch(/depuis un poste qui détient le projet, Q-ACC-W/);
  });
  it('garde les réserves de R-30 (Windows, deux postes, recette humaine)', () => {
    expect(ligne).toMatch(/Windows non vérifié/);
    expect(ligne).toMatch(/deux postes non vérifiés/);
    expect(ligne).toMatch(/recette humaine non faite/);
  });
  it('n’emploie plus les anciennes formulations', () => {
    expect(texte).not.toMatch(/visibilité selon les droits non faite/);
    expect(texte).not.toMatch(/sauf la visibilité selon les droits/);
  });
});

describe('guide 03-methodes-studio.md, en-tête', () => {
  it('l’en-tête de colonne du guide Studio donne la source de la ligne UC-08', () => {
    const entete = lire('03-methodes-studio.md').split('\n').find((l) => l.startsWith('| Fonction |')) ?? '';
    expect(entete).toMatch(/exception, ligne UC-08 : limites tirées de `DECISIONS\.md` des 2026-10-18 et 2026-10-19/);
  });
});
