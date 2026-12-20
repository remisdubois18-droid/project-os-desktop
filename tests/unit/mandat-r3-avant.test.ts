/**
 * Mandat D-288, tranche r3-avant (RD-1a) — règle pure du lien d'accès d'une réunion : il est jugé par la règle unique des liens
 * (`safeRichLink`, D-258), adresses web seulement (un lien de réunion n'est pas une adresse de courriel). Données fictives.
 */
import { describe, expect, it } from 'vitest';
import { MEETING_MODALITIES, MEETING_MODALITY_LABELS, MEETING_MODALITY_UNSET, meetingAccessLink, meetingModalityLabel } from '../../src/core/contracts/api/meetings';
import { safeRichLink } from '../../src/core/domain/rich-text-links';

describe('lien d’accès d’une réunion (RD-1a)', () => {
  it('lien Teams, Zoom ou Meet fictif : accepté, forme normalisée de la règle unique', () => {
    for (const raw of ['https://teams.example.invalid/l/meetup-join/19%3Areunion', 'https://zoom.example.invalid/j/123456789?pwd=Fictif', 'HTTPS://Meet.Example.Invalid/abc-defg-hij']) {
      const link = meetingAccessLink(raw);
      expect(link, raw).not.toBeNull();
      expect(link).toEqual(safeRichLink(raw));
    }
    expect(meetingAccessLink('HTTPS://Meet.Example.Invalid/abc-defg-hij')!.href).toBe('https://meet.example.invalid/abc-defg-hij');
  });

  it('http : accepté mais signalé non chiffré', () => {
    expect(meetingAccessLink('http://visio.mairie.example/salle')).toMatchObject({ kind: 'web', insecure: true });
  });

  it('refusés : javascript:, file:, data:, adresse de courriel, identifiant devant l’hôte, adresse relative, blancs', () => {
    for (const raw of ['javascript:alert(1)', 'file:///C:/Users/claire/reunion.lnk', 'data:text/html,x', 'mailto:claire@mairie.example', 'https://banque.example@autre.example/x', '//teams.example/x', 'reunion', 'https://a.example/x y', '']) {
      expect(meetingAccessLink(raw), raw).toBeNull();
    }
  });

  it('modalités et libellés ; réunion sans modalité : « Non précisé »', () => {
    expect(MEETING_MODALITIES).toEqual(['room', 'remote', 'hybrid']);
    expect(MEETING_MODALITY_LABELS).toEqual({ room: 'En salle', remote: 'À distance', hybrid: 'En salle et à distance' });
    expect(MEETING_MODALITY_UNSET).toBe('Non précisé');
    expect(meetingModalityLabel(null)).toBe('Non précisé');
    expect(meetingModalityLabel(undefined)).toBe('Non précisé');
    expect(meetingModalityLabel('remote')).toBe('À distance');
  });
});
