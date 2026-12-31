/**
 * CR-MODELE, étape 0 (UC-32, UC-23, UC-25 ; D-282, CH-312) : contrat v3 de `meetings.exportMinutes` (modèle de l'organisation,
 * formats Word, ODT, PDF) et liste de sources fermée d'un modèle de compte rendu. La garde `UNSUPPORTED` de l'étape 0 est retirée
 * à l'étape 2 (rendu branché) : le seul essai qui la prouvait attend maintenant le refus du vrai rendu (modèle inconnu).
 */
import { existsSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import {
  MINUTES_LIST_COLUMNS,
  MINUTES_REUNION_EXCLUDED_FIELD_TYPES,
  MINUTES_SCALAR_SOURCES,
  MINUTES_SECTIONS_LIST,
  MINUTES_SOURCE_PREFIXES,
  MINUTES_TEMPLATE_OUTPUTS,
  TEMPLATE_FORMATS,
} from '../../src/core/contracts/api/documents';
import { MINUTES_EXPORT_FORMATS, MINUTES_TEMPLATE_NAME_MAX, meetingsParams } from '../../src/core/contracts/api/meetings';
import { noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

const schema = meetingsParams['meetings.exportMinutes'];
const ID = 'f2b7c1d0-0000-4000-8000-000000000001';
const TPL = 'a1b2c3d4-0000-4000-8000-000000000002';

describe('contrat v3 de meetings.exportMinutes', () => {
  it('accepte les anciens appels à l’identique (courriels compris)', () => {
    const anciens = [
      { meetingId: ID, version: 1 },
      { meetingId: ID, version: 1, format: 'html' },
      { meetingId: ID, version: 2, format: 'docx' },
      { meetingId: ID, version: 1, format: 'docx', targetPath: '/tmp/x/compte-rendu.docx', overwrite: true },
      { meetingId: ID, version: 3, format: 'html', targetPath: 'C:\\Users\\vous\\cr.html' },
    ];
    for (const p of anciens) {
      const r = schema.safeParse(p);
      expect(r.success, JSON.stringify(p)).toBe(true);
      expect(r.data).toEqual(p);
    }
  });

  it('sans modèle : refuse odt, accepte pdf (D-1405)', () => {
    const r = schema.safeParse({ meetingId: ID, version: 1, format: 'odt' });
    expect(r.success).toBe(false);
    expect(JSON.stringify(r.error?.issues)).toContain('modèle');
    expect(schema.safeParse({ meetingId: ID, version: 1, format: 'pdf' }).success).toBe(true);
  });

  it('refuse html avec un modèle, et un modèle sans format', () => {
    expect(schema.safeParse({ meetingId: ID, version: 1, format: 'html', templateId: TPL }).success).toBe(false);
    expect(schema.safeParse({ meetingId: ID, version: 1, templateId: TPL }).success).toBe(false);
  });

  it('accepte docx, odt et pdf avec un modèle', () => {
    for (const format of ['docx', 'odt', 'pdf'] as const) {
      expect(schema.safeParse({ meetingId: ID, version: 2, format, templateId: TPL }).success, format).toBe(true);
    }
  });

  it('déclare les formats et ce que donne chaque format de modèle', () => {
    expect([...MINUTES_EXPORT_FORMATS]).toEqual(['html', 'docx', 'odt', 'pdf']);
    expect(MINUTES_TEMPLATE_OUTPUTS).toEqual({ docx: ['docx', 'pdf'], odt: ['odt', 'pdf'] });
    for (const f of Object.keys(MINUTES_TEMPLATE_OUTPUTS)) expect(TEMPLATE_FORMATS).toContain(f);
    // Jamais de modèle à macros, ni de HTML « avec modèle ».
    expect(Object.keys(MINUTES_TEMPLATE_OUTPUTS)).not.toContain('docm');
    for (const outs of Object.values(MINUTES_TEMPLATE_OUTPUTS)) expect(outs).not.toContain('html');
    expect(MINUTES_TEMPLATE_NAME_MAX).toBeGreaterThan(0);
    expect(MINUTES_TEMPLATE_NAME_MAX).toBeLessThanOrEqual(40);
  });
});

describe('liste de sources fermée d’un modèle de compte rendu', () => {
  it('ne nomme que la réunion, sa version publiée, le nom et le code du projet et la génération', () => {
    expect([...MINUTES_SOURCE_PREFIXES]).toEqual(['cr.', 'reunion.']);
    for (const s of MINUTES_SCALAR_SOURCES) {
      expect(/^(cr\.|reunion\.)|^project\.(name|code)$|^generation\.(date|author|version)$/.test(s), s).toBe(true);
    }
    for (const interdit of ['project.description', 'project.method', 'doc.ref', 'phases.current', 'stats.open', 'budget.totals']) {
      expect(MINUTES_SCALAR_SOURCES).not.toContain(interdit);
    }
    expect(MINUTES_SCALAR_SOURCES).toEqual(expect.arrayContaining(['cr.version', 'cr.participants', 'reunion.ref', 'reunion.title', 'reunion.date', 'project.name', 'project.code']));
  });

  it('range les sections sous une clé de liste réservée et exclut les champs référence', () => {
    expect(MINUTES_SECTIONS_LIST).toBe('@cr.sections');
    expect([...MINUTES_LIST_COLUMNS]).toEqual(['title', 'body', 'kind', 'key']);
    expect([...MINUTES_REUNION_EXCLUDED_FIELD_TYPES]).toEqual(['reference']);
  });
});

describe('garde de l’étape 0 retirée à l’étape 2 : plus de UNSUPPORTED de principe (par app.call)', () => {
  let env: TestEnv | null = null;
  afterEach(() => {
    env?.cleanup();
    env = null;
  });

  it('un modèle inconnu est refusé par le vrai rendu (NOT_FOUND, jamais UNSUPPORTED) sans rien produire, et laisse passer l’ancien appel', async () => {
    env = testEnv();
    const app = env.makeApp();
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
    const def = noteMethod();
    await app.call('methods.importDefinition', { definition: def });
    const projectId = (await app.call('projects.create', { name: 'P', methodKey: def.key, fields: { objectif: 'O', responsable: 'Zed' } })).id;
    const meetingId = (await app.call('meetings.schedule', { projectId, title: 'Revue 1', date: '2026-10-10' })).meeting.id;
    await app.call('meetings.generateMinutes', { meetingId });
    await app.call('meetings.publishMinutes', { meetingId });

    const out = join(env.root, 'sortie');
    mkdirSync(out);
    for (const format of ['docx', 'odt', 'pdf'] as const) {
      await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, format, templateId: TPL })).rejects.toMatchObject({ code: 'NOT_FOUND' });
      await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, format, templateId: TPL, targetPath: join(out, `cr-${format}`) })).rejects.toMatchObject({ code: 'NOT_FOUND' });
      expect(existsSync(join(out, `cr-${format}.${format}`))).toBe(false);
      expect(existsSync(join(out, `cr-${format}.html`))).toBe(false);
    }
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(0);
    // Contrat : odt sans modèle refusé avant le module.
    await expect(app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'odt' })).rejects.toMatchObject({ code: 'VALIDATION' });

    const ancien = await app.call('meetings.exportMinutes', { meetingId, version: 1, format: 'docx' });
    expect(ancien.fileName).toMatch(/^CR-.+-v1\.docx$/);
  });
});
