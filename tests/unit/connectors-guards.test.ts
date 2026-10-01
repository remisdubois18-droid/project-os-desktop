/**
 * Chantier M — garde-fous des connecteurs sans réseau (MC11-M-4, MC11-R-2) : entité numérique hors plage dans une
 * réponse CalDAV, adresse avec identifiant refusée, fichier d'échange en UTF-16 (LE ou BE, avec ou sans marque) refusé.
 */
import { describe, expect, it } from 'vitest';
import { parseMultistatus } from '../../src/backend/modules/connectors/caldav';
import { readExchangeBytes } from '../../src/backend/modules/connectors/files';
import { allowedUrl } from '../../src/backend/modules/connectors/remote';

const utf16 = (text: string, be: boolean, bom: boolean) => {
  const le = Buffer.from(text, 'utf16le');
  const body = be ? Buffer.from(le.map((_, i) => le[i ^ 1]!)) : le;
  return new Uint8Array(Buffer.concat([bom ? Buffer.from(be ? [0xfe, 0xff] : [0xff, 0xfe]) : Buffer.alloc(0), body]));
};

describe('garde-fous des connecteurs', () => {
  it('MC11-M-4 : entité numérique hors plage gardée telle quelle (pas d’erreur brute), entité valable décodée', () => {
    const xml = '<d:multistatus xmlns:d="DAV:"><d:response><d:href>/cal/&#99999999;.ics</d:href><d:propstat><d:prop><d:getetag>&#34;e&#34;</d:getetag></d:prop><d:status>HTTP/1.1 200 OK</d:status></d:propstat></d:response></d:multistatus>';
    const r = parseMultistatus(xml);
    expect(r[0]).toMatchObject({ href: '/cal/&#99999999;.ics', etag: '"e"' });
  });

  it('MA4 : adresse désignée avec identifiant refusée, même origine', () => {
    const remote = { kind: 'caldav' as const, url: 'https://serveur.test/cal/p/', auth: 'basic' as const, username: 'a' };
    expect(allowedUrl(remote, 'https://pirate:x@serveur.test/cal/p/x.ics')).toMatch(/identifiant/);
    expect(allowedUrl(remote, 'https://serveur.test/cal/p/x.ics')).toBeNull();
    expect(allowedUrl(remote, 'http://serveur.test/cal/p/x.ics')).toMatch(/autre serveur/);
  });

  it('MC11-R-2 : fichier d’échange en UTF-16 refusé (LE et BE, avec et sans marque)', () => {
    const text = 'Référence;Titre\r\nA-1;Recenser les besoins\r\nA-2;Valider le cahier des charges\r\n'.repeat(20);
    for (const [be, bom] of [[false, true], [true, true], [false, false], [true, false]] as const) {
      expect(() => readExchangeBytes(utf16(text, be, bom), 'csv', false), `be=${be} bom=${bom}`).toThrow(/UTF-16/);
    }
    expect(readExchangeBytes(new TextEncoder().encode(text), 'csv', false)?.encoding).toBe('utf-8');
  });

  it('MC12-M-3 : UTF-16 sans marque au motif ambigu (majorité cyrillique) et fichier à octets nuls refusés', () => {
    const cyr = 'Ссылка;Название\r\nА-1;Собрать требования\r\nА-2;Утвердить техническое задание\r\n'.repeat(20);
    expect(() => readExchangeBytes(new Uint8Array(Buffer.from(cyr, 'utf16le')), 'csv', false)).toThrow(/octets nuls/);
    expect(() => readExchangeBytes(new Uint8Array([0x41, 0x3b, 0x42, 0x0d, 0x0a, 0x00, 0x43]), 'csv', false)).toThrow(/octets nuls/);
  });
});
