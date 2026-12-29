/** D-1074 : la recherche générale trouve ce qui s'est dit en réunion, avec et sans son index, et suit chaque version du texte. */
import { writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { SearchService } from '../../src/backend/modules/search/service';
import type { SearchResult } from '../../src/core/contracts/api/search';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projet: string;
let reunion: string;
let texte: string;
const VTT = ['WEBVTT', '', '00:00:01.000 --> 00:00:04.000', '<v Camille Petit>Bonjour à tous, merci d’être là.', '', '00:01:05.000 --> 00:01:09.000', '<v Hugo Bernard>Le déménagement du serveur est repoussé.', ''].join('\n');

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: `${env.root}/espace`, name: 'Essai' });
  projet = (await app.call('projects.create', { name: 'Messagerie', code: 'MES', methodKey: 'builtin.simple' })).id;
  reunion = (await app.call('meetings.schedule', { projectId: projet, title: 'Comité', date: '2026-10-01' })).meeting.id;
  await app.call('recordings.setNotice', { notice: { purpose: 'CR du comité', controller: 'Direction', recipients: 'Membres', contact: 'p@x.invalid', other: '' } });
  await app.call('recordings.recordConsent', { meetingId: reunion, decision: 'granted', participantsInformed: true });
  const file = join(env.root, 'comite.vtt');
  writeFileSync(file, VTT);
  texte = (await app.call('recordings.importTranscript', { meetingId: reunion, sourcePath: file, platform: 'Teams', authorizedBy: 'Alice Martin' })).transcripts[0]!.id;
});
afterEach(() => env.cleanup());

const cherche = (query: string, more: Record<string, unknown> = {}): Promise<SearchResult> => app.call('search.run', { query, kinds: ['spoken'], ...more });

describe('D-1074, ce qui s’est dit', () => {
  it('le passage, qui l’a dit et quand ; le nom compte avec les mots', async () => {
    const { hits } = await app.call('search.run', { query: 'demenagement' });
    expect(hits).toMatchObject([{ kind: 'spoken', itemId: reunion, projectId: projet, title: 'Comité', typeLabel: 'Dit par Hugo Bernard à 1:05', spoken: { first: 1, startMs: 65_000 } }]);
    expect(hits[0]!.snippet).toContain('repoussé');
    expect((await cherche('hugo serveur')).total).toBe(1);
    // Mots dits à deux moments : une seule ligne, sur le passage qui en porte le plus.
    expect((await cherche('bonjour serveur repoussé')).hits).toMatchObject([{ spoken: { first: 1 } }]);
    expect((await cherche('introuvable serveur')).total).toBe(0);
  });

  it('suit la correction, la suppression et la corbeille ; même résultat sans index', async () => {
    expect((await cherche('repoussé')).total).toBe(1);
    const next = await app.call('recordings.correctTranscript', { transcriptId: texte, segments: [{ index: 0, text: 'Bonjour.' }, { index: 1, text: 'Le déménagement est avancé.', speaker: 'Alice Martin' }] });
    expect((await cherche('repoussé')).total).toBe(0);
    expect((await cherche('avancé')).hits).toMatchObject([{ id: next.id, typeLabel: 'Dit par Alice Martin à 1:05' }]);
    const indexed = app.requireSession().service<SearchService>('search', (x) => new SearchService(x));
    const direct = new SearchService(app.requireSession(), { index: false });
    for (const query of ['avancé', 'alice', 'comité', 'bonjour', 'le', 'repoussé']) expect(await indexed.run({ query, includeTrash: true }), query).toEqual(await direct.run({ query, includeTrash: true }));
    // Comme l'effacement à échéance des transcriptions.
    app.requireSession().db.run("UPDATE recording_transcripts SET deleted_at = '2026-12-01T00:00:00.000Z', text = '', segments = '[]' WHERE id = ?", next.id);
    // La version d'avant redevient la dernière gardée, comme sur l'écran de la réunion.
    expect((await cherche('repoussé')).hits).toMatchObject([{ id: texte }]);
    const rev = (await app.call('items.get', { id: reunion })).rev;
    await app.call('items.delete', { id: reunion, rev });
    expect((await cherche('repoussé')).total).toBe(0);
    expect((await cherche('repoussé', { includeTrash: true })).hits).toMatchObject([{ state: 'trash' }]);
  });
});
