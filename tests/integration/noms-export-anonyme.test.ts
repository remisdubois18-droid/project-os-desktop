/**
 * Copie sans noms : un nom unique, absent de la liste des personnes, posé à chaque endroit où une personne se choisit, n'y est plus écrit nulle
 * part ; le nom que l'endroit portait avant non plus (Journal compris).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, expect, it } from 'vitest';
import { testEnv, type TestEnv } from '../helpers/backend';
import { fileAnswer } from '../helpers/reponse-recue';
import { nameEverywhere, type Moment } from '../helpers/noms-partout';

let env: TestEnv;
afterEach(() => env.cleanup());

it('aucun nom posé par l’application ne reste dans la copie sans noms, même retiré de la liste', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const given = new Map<string, string>(); // nom de famille inventé → endroit
  const name = (place: string, moment: Moment): string => {
    const at = `${place} (${moment})`;
    const known = [...given].find(([, p]) => p === at)?.[0];
    if (known) return `Xa${known} Zu${known}`;
    const n = given.size;
    const syllable = ['bo', 'ki', 'du', 'fe', 'ga', 'lo', 'mi', 'nu', 're', 'tav'];
    const word = `${syllable[Math.floor(n / 10)]}${syllable[n % 10]}q`;
    given.set(word, at);
    return `Xa${word} Zu${word}`;
  };
  const { projectId } = await nameEverywhere(app, name);
  // La réponse à un formulaire cite sa personne dans le texte de l'élément créé (D-704).
  await fileAnswer(app, projectId, 'action', name('formulaire', 'apres'));
  const db = app.requireSession().db;
  // Toutes ces personnes ont quitté la liste : seul l'endroit lui-même dit leur nom.
  for (const table of ['people_aliases', 'people_cited', 'people']) db.run(`DELETE FROM ${table}`);
  const read = async (plain: boolean) => {
    const destination = join(env.root, `export-${plain}.json`);
    await app.call('backup.exportData', { destination, plain: true, ...(plain ? {} : { privacy: { anonymizeOthers: true } }) });
    return readFileSync(destination, 'utf8');
  };
  const places = (text: string) => [...given].filter(([word]) => text.includes(`Zu${word}`)).map(([, at]) => at);
  // Témoin : la copie avec les noms les porte bien.
  expect(places(await read(true)).length).toBeGreaterThan(30);
  expect(places(await read(false))).toEqual([]);
}, 60_000);

it('responsable de la notice : un seul mot est remplacé dans la notice et reste ailleurs ; un nom complet part partout', async () => {
  env = testEnv();
  const app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Direction et Xabo Zuki', methodKey: 'builtin.simple' })).id;
  const copy = async (controller: string) => {
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Point', date: '2026-12-30' })).meeting.id;
    await app.call('recordings.setNotice', { notice: { purpose: 'compte rendu', controller, recipients: 'Le comité', contact: 'x@exemple.invalid', other: '' } });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    const destination = join(env.root, `copie-${controller.replace(' ', '-')}.json`);
    await app.call('backup.exportData', { destination, plain: true, privacy: { anonymizeOthers: true } });
    return readFileSync(destination, 'utf8').replaceAll('\\"', '"');
  };
  const one = await copy('Direction');
  expect(one).not.toContain('"controller":"Direction"');
  expect(one).toContain('Direction et Xabo Zuki');
  const full = await copy('Xabo Zuki');
  expect(full).not.toContain('Zuki');
  expect(full).toContain('Direction et Personne');
});
