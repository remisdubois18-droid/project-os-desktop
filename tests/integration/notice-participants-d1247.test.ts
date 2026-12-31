/**
 * D-1247 (UC-31, UC-39) : la notice aux participants dit la base légale, les droits et la durée réellement réglée ; ce qui a été lu est
 * gardé avec l'accord. Le responsable qu'elle nomme ne reste pas dans une copie sans noms (RGL-09).
 */
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { DEFAULT_NOTICE, LEGAL_BASES } from '../../src/core/recordings/notice-default';
import { testEnv, type TestEnv } from '../helpers/backend';

const OLD = { purpose: 'Rédiger le compte rendu', controller: 'Odalric Vaudémont', recipients: 'Membres du comité', contact: 'projet@exemple.invalid', other: '' };

let env: TestEnv;
let app: BackendApp;
let meetingId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace' });
  const projectId = (await app.call('projects.create', { name: 'Refonte', methodKey: 'builtin.simple' })).id;
  meetingId = (await app.call('meetings.schedule', { projectId, title: 'Comité', date: '2026-12-30' })).meeting.id;
});
afterEach(() => env.cleanup());

const kept = () => app.requireSession().db.all<{ notice: string }>('SELECT notice FROM recording_consents ORDER BY at, id').map((r) => JSON.parse(r.notice) as Record<string, string>);

describe('notice aux participants (D-1247)', () => {
  it('la durée suit la règle réglée ; l’accord garde la phrase lue ce jour-là', async () => {
    await app.call('recordings.setNotice', { notice: { ...DEFAULT_NOTICE, legalBasis: LEGAL_BASES[1]!.text, purpose: 'Compte rendu', controller: 'Direction', contact: 'projet@exemple.invalid' } });
    for (const kind of ['audio', 'transcript'] as const) await app.call('recordings.setRetention', { kind, days: 90, justification: 'Essai' });
    expect((await app.call('recordings.meeting', { meetingId })).noticeDuration).toMatch(/^Le son et le texte sont gardés 90 jours après le compte rendu, puis effacés/);
    const after = await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect(after.notice).toMatchObject({ legalBasis: LEGAL_BASES[1]!.text, rights: DEFAULT_NOTICE.rights });
    await app.call('recordings.setRetention', { kind: 'audio', days: 30, justification: 'Essai' });
    expect((await app.call('recordings.meeting', { meetingId })).noticeDuration).toMatch(/^Le son est gardé 30 jours.*Le texte est gardé 90 jours/);
    expect(kept()).toHaveLength(1);
    expect(kept()[0]).toMatchObject({ legalBasis: LEGAL_BASES[1]!.text, duration: expect.stringContaining('90 jours') });
  });

  it('une notice enregistrée avant reste lisible et suffit encore à un accord', async () => {
    await app.call('recordings.setNotice', { notice: OLD });
    expect((await app.call('recordings.settings')).notice).toEqual(OLD);
    const state = await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    expect(state.recordingConsent).not.toBeNull();
  });

  it('copie sans noms : le responsable de la notice n’y est plus, ni dans les réglages ni dans l’accord', async () => {
    await app.call('recordings.setNotice', { notice: OLD });
    await app.call('recordings.recordConsent', { meetingId, decision: 'granted', participantsInformed: true });
    // Notice changée ensuite : seul l'accord porte encore l'ancien nom.
    await app.call('recordings.setNotice', { notice: { ...OLD, controller: 'Ysoline Karadec' } });
    const read = async (name: string, hide: boolean) => {
      const destination = join(env.root, name);
      await app.call('backup.exportData', { destination, plain: true, ...(hide ? { privacy: { anonymizeOthers: true } } : {}) });
      return readFileSync(destination, 'utf8');
    };
    const full = await read('avec.json', false);
    expect(full).toContain('Vaudémont');
    expect(full).toContain('Karadec');
    const hidden = await read('sans.json', true);
    for (const word of ['Odalric', 'Vaudémont', 'Ysoline', 'Karadec', 'projet@exemple.invalid']) expect(hidden, word).not.toContain(word);
    // Le reste de la notice est gardé.
    expect(hidden).toContain('Rédiger le compte rendu');
  });
});
