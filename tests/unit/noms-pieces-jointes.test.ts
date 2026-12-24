/** D-538 : une pièce jointe garde le même nom à l'ajout et à l'arrivée ; ce que l'ajout accepte, l'arrivée l'accepte. */
import { describe, expect, it } from 'vitest';
import { ATTACHMENT_FILE_NAME, attachmentRefusal, awaitedSentence, REFUSED_SENTENCES, type AttachmentKind } from '../../src/core/domain/team-files';

const ID = '01a2a850-4eac-702d-953e-907a04218f75';
const OWNER = '01a2a850-4ead-73fd-b377-907a04218f75';
const ligne = (kind: AttachmentKind, name: string, rel = `files/${kind}/${OWNER}/${ID}-${name}`) => attachmentRefusal(kind, { id: ID, owner: OWNER, name, rel });
const NOMS = ['compte-rendu.pdf', `${'à'.repeat(200)}.pdf`, `${'Compte rendu '.repeat(9)}v2.pdf`, 'Compte rendu .pdf', 'devis..pdf', ' .caché.txt ', 'CON', 'nul.txt', 'a/b\\c:d*?.odt', 'fin.', `${'x'.repeat(119)}. y.pdf`, `${'x'.repeat(118)}\u{1F600}\u{1F600}.png`, 'tab\tet\nligne.txt', '\u202Einversé.pdf', '...', '\ud800seul.pdf', `${'n'.repeat(75)} .markdown`];

describe('une seule règle de nom', () => {
  it.each(['cards', 'meetings'] as const)('%s : tout nom rangé à l’ajout est accepté à l’arrivée', (kind) => {
    for (const nom of NOMS) {
      const range = ATTACHMENT_FILE_NAME[kind](nom);
      expect(ATTACHMENT_FILE_NAME[kind](range)).toBe(range);
      // Une carte refuse à l'ajout un nom qui change le sens de lecture ; une réunion le remet en ordre.
      if (kind === 'meetings' || !nom.includes('\u202E')) expect([nom, ligne(kind, range)]).toEqual([nom, null]);
    }
  });

  it('un nom que l’application n’écrit pas, un chemin d’une autre pièce, un type refusé : jamais posés, et la raison se dit', () => {
    expect(ligne('meetings', 'Compte rendu.pdf\u202E')).toBe('name');
    expect(ligne('meetings', 'x'.repeat(121))).toBe('name');
    expect(ligne('cards', 'note.pdf', `files/meetings/${OWNER}/${ID}-note.pdf`)).toBe('name');
    expect(ligne('cards', 'note.pdf', `files/cards/${ID}/${ID}-note.pdf`)).toBe('name');
    expect(ligne('cards', 'note.pdf', `files/cards/${OWNER}/../${ID}-note.pdf`)).toBe('name');
    expect([ligne('meetings', 'outil.exe'), ligne('meetings', 'image.iso'), ligne('cards', 'note.pdf', `files/cards/${OWNER}/${ID}-note.exe`)]).toEqual(['type', 'type', 'type']);
  });

  it('phrases courtes, sans jargon', () => {
    for (const phrase of [...Object.values(REFUSED_SENTENCES), awaitedSentence('Le fichier de la version 12', 'coming'), awaitedSentence('Le fichier de la version 12', 'stopped')]) {
      expect(phrase).not.toMatch(/synchronisation|serveur|contrat|droits/i);
      for (const s of phrase.split('. ')) expect(s.split(' ').length).toBeLessThanOrEqual(25);
    }
  });
});
