/**
 * Chantier CONN-M365-2, relance 1 — panneau « Outlook » d'une réunion : état de la lecture des versions publiées du
 * compte rendu (`meetings.get`). Tant que la lecture est en cours, l'écran ne dit pas « Aucune version publiée » et
 * l'aperçu du message n'est pas proposé (il partirait sans la pièce).
 */
import { describe, expect, it } from 'vitest';
import { minutesReadState, previewBlocked } from '../../src/core/connectors/microsoft/minutes-read';

const published = { minutesVersions: [{ version: 1 }] };
const filled = { busy: false, to: 'alice@exemple.test', subject: 'Objet', body: 'Texte' };

describe('Microsoft 365 : lecture des versions publiées du compte rendu, à l’écran', () => {
  it('première lecture en cours : « lecture en cours », jamais « aucune version publiée »', () => {
    expect(minutesReadState({ loading: true, error: null, data: undefined })).toBe('reading');
  });

  it('lecture aboutie : versions publiées, ou aucune', () => {
    expect(minutesReadState({ loading: false, error: null, data: published })).toBe('published');
    expect(minutesReadState({ loading: false, error: null, data: { minutesVersions: [] } })).toBe('none');
  });

  it('lecture en échec : illisible ; relecture en cours après un échec : lecture en cours', () => {
    expect(minutesReadState({ loading: false, error: { message: 'refus' }, data: undefined })).toBe('unreadable');
    expect(minutesReadState({ loading: true, error: { message: 'refus' }, data: undefined })).toBe('reading');
  });

  it('relecture en arrière-plan, versions déjà lues : elles restent proposées', () => {
    expect(minutesReadState({ loading: true, error: null, data: published })).toBe('published');
    expect(minutesReadState({ loading: true, error: null, data: { minutesVersions: [] } })).toBe('reading');
  });

  it('aperçu du message : désactivé pendant la lecture, pendant une action, ou sans destinataire, objet ou texte', () => {
    expect(previewBlocked({ ...filled, minutes: 'reading' })).toBe(true);
    expect(previewBlocked({ ...filled, minutes: 'published' })).toBe(false);
    expect(previewBlocked({ ...filled, minutes: 'none' })).toBe(false);
    expect(previewBlocked({ ...filled, minutes: 'unreadable' })).toBe(false);
    expect(previewBlocked({ ...filled, minutes: 'published', busy: true })).toBe(true);
    for (const empty of ['to', 'subject', 'body'] as const) expect(previewBlocked({ ...filled, minutes: 'published', [empty]: '  ' })).toBe(true);
  });
});
