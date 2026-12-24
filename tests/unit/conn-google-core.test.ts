/** D-587 : règles pures du connecteur Google et des dossiers WebDAV (portées, événements, noms, adresses, listes). */
import { describe, expect, it } from 'vitest';
import { GOOGLE_SCOPES, googleConfigProblems, googleMissing, googleRequirements, googleScopes, googleUsesOf } from '../../src/core/connectors/google/config';
import { driveExports, driveQuoted, readDriveFile } from '../../src/core/connectors/google/drive';
import { googleEventBody, readGoogleEvent, toReadingEvent, touches } from '../../src/core/connectors/google/events';
import { storageDepositName, storageNameProblems } from '../../src/core/connectors/storage/files';
import { elementUrl, parentOf, readListing, webdavFolderProblems } from '../../src/core/connectors/storage/webdav';

describe('portées Google', () => {
  it('au plus juste, et ce qui n’a pas été accordé', () => {
    expect(googleScopes({ agenda: 'none', drive: 'own' })).toEqual(['openid', 'email', GOOGLE_SCOPES.driveFile]);
    expect(googleScopes({ agenda: 'write', drive: 'none' })).not.toContain(GOOGLE_SCOPES.eventsRead);
    expect(googleMissing({ agenda: 'read', drive: 'own' }, ['openid', GOOGLE_SCOPES.driveFile, GOOGLE_SCOPES.eventsRead]).map((p) => p.scope)).toEqual([GOOGLE_SCOPES.calendarList]);
    expect(googleUsesOf({ agenda: 'tout', drive: 'all' })).toEqual({ agenda: 'none', drive: 'all' });
  });
  it('étapes de l’administrateur selon les usages', () => {
    const steps = (drive: 'own' | 'all') => googleRequirements({ agenda: 'none', drive }).steps.join(' ');
    expect(steps('all')).toContain('Portée restreinte');
    expect(steps('own')).not.toMatch(/restreinte|validation. En mode/);
  });
  it('identifiant d’application', () => {
    const uses = { agenda: 'read', drive: 'none' } as const;
    expect(googleConfigProblems({ clientId: '12345-abc.apps.googleusercontent.com', uses })).toEqual([]);
    for (const clientId of ['', 'abc', '12345-abc.apps.googleusercontent.com.exemple.org', 'https://12345-abc.apps.googleusercontent.com']) expect(googleConfigProblems({ clientId, uses })).toHaveLength(1);
  });
});

const raw = { id: 'e', iCalUID: 'e@google.com', etag: '"1"', status: 'confirmed', summary: 'Titre', start: { dateTime: '2026-07-01T08:00:00Z', timeZone: 'Europe/Paris' }, end: { dateTime: '2026-07-01T09:00:00Z', timeZone: 'Europe/Paris' } };
describe('événements Google', () => {
  it('heure civile dans le fuseau de l’événement, été compris', () => {
    expect(readGoogleEvent(raw, 'UTC')!.event).toMatchObject({ start: { dateTime: '2026-07-01T10:00', timeZone: 'Europe/Paris' }, end: { dateTime: '2026-07-01T11:00', timeZone: 'Europe/Paris' } });
    expect(readGoogleEvent({ ...raw, start: { dateTime: raw.start.dateTime }, end: { dateTime: raw.end.dateTime } }, 'America/New_York')!.event.start).toEqual({ dateTime: '2026-07-01T04:00', timeZone: 'America/New_York' });
  });
  it('illisible : écarté, jamais deviné', () => {
    for (const bad of [null, {}, { ...raw, id: '' }, { ...raw, start: {} }, { ...raw, end: { date: '2026-07-02' } }]) expect(readGoogleEvent(bad, 'UTC')).toBeNull();
  });
  it('privé et confidentiel : aucun contenu dans le port, confidentialité dite au relevé', () => {
    for (const visibility of ['private', 'confidential']) {
      const read = readGoogleEvent({ ...raw, visibility, description: 'x', location: 'y' }, 'UTC')!;
      expect(read.event).toMatchObject({ private: true, title: '', description: '', location: '' });
      expect(toReadingEvent({ ...raw, visibility }, read).sensitivity).toBe(visibility);
    }
  });
  it('corps écrit : la clé s’ajoute aux propriétés des autres applications', () => {
    const body = googleEventBody({ ownKey: 'k', title: 't', description: '', location: '', start: { date: '2026-07-01' }, end: { date: '2026-07-02' } }, { colorId: '3', extendedProperties: { private: { autre: '1' }, shared: { s: '2' } } });
    expect(body).toMatchObject({ colorId: '3', start: { date: '2026-07-01' }, extendedProperties: { private: { autre: '1', projectOsKey: 'k' }, shared: { s: '2' } } });
  });
  it('événement né dans l’agenda : jamais marqué, et ses longs textes inchangés ne sont pas coupés', () => {
    const long = { ...raw, description: 'd'.repeat(9000), location: 'l'.repeat(1200) };
    const e = readGoogleEvent(long, 'UTC')!.event;
    const draft = { ownKey: 'k', title: 'Autre titre', description: e.description, location: e.location, start: e.start, end: e.end };
    const body = googleEventBody(draft, long);
    expect(body).toMatchObject({ summary: 'Autre titre', description: long.description, location: long.location });
    expect(readGoogleEvent({ ...body, id: 'e' }, 'UTC')!.event.ownKey).toBeNull();
    const ours = { ...long, extendedProperties: { private: { projectOsKey: 'k' } } };
    expect(readGoogleEvent(googleEventBody(draft, ours), 'UTC')!.event.ownKey).toBe('k');
  });
  it('période en jours civils, fin exclue', () => {
    const day = (from: string, to: string) => ({ start: { date: from }, end: { date: to } });
    expect(touches(day('2026-07-01', '2026-07-02'), '2026-07-02', '2026-07-03')).toBe(false);
    expect(touches(day('2026-07-01', '2026-07-03'), '2026-07-02', '2026-07-03')).toBe(true);
    expect(touches(day('2026-07-03', '2026-07-04'), '2026-07-02', '2026-07-03')).toBe(false);
  });
});

describe('fichiers', () => {
  it('Drive : exports des documents Google, texte de recherche protégé, réponse illisible écartée', () => {
    expect(driveExports('application/vnd.google-apps.spreadsheet')).toEqual(['xlsx', 'pdf']);
    expect(driveExports('application/vnd.google-apps.presentation')).toEqual(['pptx', 'pdf']);
    expect(driveExports('application/vnd.google-apps.shortcut')).toEqual([]);
    expect(driveExports('application/pdf')).toBeNull();
    expect(driveQuoted("l'été \\ x")).toBe("'l\\'été \\\\ x'");
    expect(readDriveFile({ id: "x' or '1", name: 'a', mimeType: 'text/plain' })).toBeNull();
  });
  it('nom déposé', () => {
    expect(storageDepositName('Budget : v1/2', 'abc.xlsx')).toBe('Budget v1 2.xlsx');
    expect(storageDepositName('???', 'abc.xlsx')).toBe('abc.xlsx');
    for (const bad of ['', ' a', 'a.', 'a/b', '..\\a', 'x'.repeat(256)]) expect(storageNameProblems(bad).length).toBeGreaterThan(0);
  });
  it('WebDAV : une adresse reste sous le dossier déclaré', () => {
    const base = 'https://nuage.exemple.org/dav/camille';
    expect(elementUrl(base, 'Été/a #1.txt')).toBe(`${base}/%C3%89t%C3%A9/a%20%231.txt`);
    expect(elementUrl(base, 'root')).toBe(`${base}/`);
    for (const bad of ['../x', 'a/../../x', '/x', 'a//b', './x', 'a\\b', 'a\u0000']) expect(elementUrl(base, bad)).toBeNull();
    expect([parentOf('root'), parentOf('a/'), parentOf('a/b/'), parentOf('a/b.txt')]).toEqual([null, 'root', 'a/', 'a/']);
    expect(webdavFolderProblems({ url: 'http://nuage.exemple.org/dav', username: 'c' })).toHaveLength(1);
    expect(webdavFolderProblems({ url: base, username: 'a:b' })).toHaveLength(1);
  });
  it('WebDAV : liste lue quel que soit le préfixe ; ce qui vient d’ailleurs est écarté et compté', () => {
    const r = (href: string, prop: string) => `<D:response><D:href>${href}</D:href><D:propstat><D:prop>${prop}</D:prop><D:status>HTTP/1.1 200 OK</D:status></D:propstat></D:response>`;
    const dir = '<D:resourcetype><D:collection/></D:resourcetype>';
    const xml = `<D:multistatus xmlns:D="DAV:">${r('/dav/camille/', dir)}${r('/dav/camille/Projets/', dir)}${r('https://nuage.exemple.org/dav/camille/a%20&amp;%20b.txt', '<D:resourcetype/><D:getcontentlength>3</D:getcontentlength>')}${r('/dav/autre/x.txt', '<D:resourcetype/>')}${r('https://ailleurs.exemple.org/dav/camille/y.txt', '<D:resourcetype/>')}</D:multistatus>`;
    const base = 'https://nuage.exemple.org/dav/camille';
    const read = readListing(xml, base, `${base}/`);
    expect(read).toMatchObject({ self: 'folder', rejected: 2 });
    expect(read.entries.map((e) => [e.id, e.name, e.folder, e.size])).toEqual([['Projets/', 'Projets', true, null], ['a & b.txt', 'a & b.txt', false, 3]]);
  });
});
