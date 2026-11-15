/**
 * SCR-E5b (D-42) — `meetings.slideDeck` : PDF dérivé d'une pièce jointe de réunion `.pptx`/`.ppt`/`.odp` par le
 * convertisseur facultatif (LibreOffice réel quand il est présent), écrit dans le dossier temporaire privé du poste —
 * jamais dans l'espace, jamais une pièce jointe. Sans convertisseur : `UNSUPPORTED` en français. Droit : celui de
 * lire la réunion ; un invité ne dérive rien (il n'ouvre pas non plus les pièces).
 */
import { copyFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { join, resolve, sep } from 'node:path';
import { afterEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { CONVERTER_ENV, converterStatus, resetConverterCache } from '../../src/backend/modules/documents/converter';
import { GUEST_READ_METHODS } from '../../src/backend/modules/access/reach';
import { PosError } from '../../src/core/contracts/errors';
import { testEnv, type TestEnv } from '../helpers/backend';
import { exigerLibreOffice } from '../helpers/exigence-composants.mjs';
import { writePptx } from '../fixtures/formats/pptx-builder';

const DECK = resolve('tests/fixtures/formats/presentation/note.pptx');

let env: TestEnv;
afterEach(() => env?.cleanup());

async function rejects(p: Promise<unknown>, code: string): Promise<PosError> {
  try {
    await p;
  } catch (e) {
    expect(e).toBeInstanceOf(PosError);
    expect((e as PosError).code).toBe(code);
    return e as PosError;
  }
  throw new Error(`Refus ${code} attendu`);
}

async function setup() {
  env = testEnv();
  const app = env.makeApp();
  const wsDir = join(env.workspacesDir, 'ws');
  await app.call('workspace.create', { directory: wsDir, name: 'Équipe' });
  const alpha = await app.call('projects.create', { name: 'Alpha', methodKey: 'builtin.simple' });
  const beta = await app.call('projects.create', { name: 'Bêta', methodKey: 'builtin.simple' });
  const { meeting } = await app.call('meetings.schedule', { projectId: alpha.id, title: 'Copil', date: '2026-10-12' });
  const src = join(env.root, 'presentation.pptx');
  copyFileSync(DECK, src);
  const deck = await app.call('meetings.addAttachment', { meetingId: meeting.id, sourcePath: src });
  return { app, wsDir, alpha, beta, meetingId: meeting.id, deck };
}

async function withConverter<T>(value: string | undefined, fn: () => Promise<T>): Promise<T> {
  const saved = process.env[CONVERTER_ENV];
  if (value === undefined) delete process.env[CONVERTER_ENV];
  else process.env[CONVERTER_ENV] = value;
  resetConverterCache();
  try {
    return await fn();
  } finally {
    if (saved === undefined) delete process.env[CONVERTER_ENV];
    else process.env[CONVERTER_ENV] = saved;
    resetConverterCache();
  }
}

const pageCount = (pdf: Buffer) => (pdf.toString('latin1').match(/\/Type\s*\/Page[^s]/g) ?? []).length;

describe('meetings.slideDeck — PDF dérivé', () => {
  it('LibreOffice réel : PDF de 2 pages dans le dossier temporaire, hors espace, sans pièce jointe nouvelle', async (context) => {
    const { app, wsDir, meetingId, deck } = await setup();
    const status = await withConverter(undefined, () => converterStatus(true));
    // D-228 : sans LibreOffice, l'essai s'ignore avec motif (avant : `return`, compté comme réussi sans rien prouver) ;
    // exigé par la recette Windows qui l'a installé (PROJECT_OS_REQUIRE_LIBREOFFICE=1) : absent, l'essai échoue.
    if (!exigerLibreOffice(!!status.path && status.families.presentation, status.detail)) context.skip(`LibreOffice (Impress) absent : ${status.detail}`);
    const r = await withConverter(undefined, () => app.call('meetings.slideDeck', { id: deck.id }));
    expect(r.attachmentId).toBe(deck.id);
    expect(r.converter).toMatch(/LibreOffice/);
    const pdf = readFileSync(r.path);
    expect(pdf.subarray(0, 5).toString('latin1')).toBe('%PDF-');
    expect(pageCount(pdf)).toBe(2);
    // E5c : octets du PDF pour la fenêtre (isolée, sans accès aux fichiers) et notes par numéro de diapositive.
    expect(Buffer.from(r.pdfBase64, 'base64').equals(pdf)).toBe(true);
    expect(r.notes).toEqual(['Référence {{reference}}', null]);
    expect(resolve(r.path).startsWith(resolve(wsDir) + sep)).toBe(false);
    expect((await app.call('meetings.get', { meetingId })).attachments).toHaveLength(1);
    // Même diapositives, même chemin : le dérivé est remplacé, pas accumulé.
    const again = await withConverter(undefined, () => app.call('meetings.slideDeck', { id: deck.id }));
    expect(again.path).toBe(r.path);
  }, 60_000);

  it('sans convertisseur : UNSUPPORTED, message clair en français', async () => {
    const { app, deck } = await setup();
    const e = await withConverter('none', () => rejects(app.call('meetings.slideDeck', { id: deck.id }), 'UNSUPPORTED'));
    expect(e.message).toBe('Pour voir ce fichier dans l’application, installez LibreOffice (gratuit).');
    expect(e.details).toMatchObject({ converter: 'absent', family: 'presentation' });
  });

  it('pièce qui n’est pas une présentation, fichier absent ou pièce inconnue : refus expliqués', async () => {
    const { app, wsDir, meetingId, deck } = await setup();
    const txt = join(env.root, 'note.txt');
    writeFileSync(txt, 'bonjour');
    const t = await app.call('meetings.addAttachment', { meetingId, sourcePath: txt });
    await rejects(app.call('meetings.slideDeck', { id: t.id }), 'UNSUPPORTED');
    await rejects(app.call('meetings.slideDeck', { id: '01990000-0000-7000-8000-00000000000c' }), 'NOT_FOUND');
    const { rmSync } = await import('node:fs');
    rmSync(join(wsDir, ...deck.relativePath.split('/')));
    expect(existsSync(join(wsDir, ...deck.relativePath.split('/')))).toBe(false);
    await withConverter('none', () => rejects(app.call('meetings.slideDeck', { id: deck.id }), 'NOT_FOUND'));
  });
});

describe('meetings.slideDeck — notes par diapositive (E5c)', () => {
  it('notes dans un fichier au numéro décalé : rendues à la bonne diapositive', async (context) => {
    const { app, meetingId } = await setup();
    const status = await withConverter(undefined, () => converterStatus(true));
    if (!exigerLibreOffice(!!status.path && status.families.presentation, status.detail)) context.skip(`LibreOffice (Impress) absent : ${status.detail}`);
    const src = join(env.root, 'decale.pptx');
    writePptx(src, { notesSlide: { slide: 2, file: 1 } });
    const deck = await app.call('meetings.addAttachment', { meetingId, sourcePath: src });
    const r = await withConverter(undefined, () => app.call('meetings.slideDeck', { id: deck.id }));
    expect(r.notes).toEqual([null, 'Référence {{reference}}']);
  }, 60_000);
});

describe('meetings.slideDeck — droits', () => {
  async function accounts(app: BackendApp, alphaId: string) {
    const owner = (await app.call('access.enableTeam', { confirm: true })).currentAccount!;
    const reader = await app.call('access.createAccount', { name: 'Lise' });
    const readRole = await app.call('access.createRole', { name: 'Lecture Alpha', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: alphaId } }] });
    await app.call('access.assign', { accountId: reader.id, roleId: readRole.id, scope: { kind: 'project', projectId: alphaId } });
    const none = await app.call('access.createAccount', { name: 'Noé' });
    return { owner, reader, none };
  }

  it('lecteur du projet : permis (même droit que lire la réunion) ; compte sans accès : refusé', async () => {
    const { app, alpha, deck } = await setup();
    const { owner, reader, none } = await accounts(app, alpha.id);
    await app.call('access.selectAccount', { accountId: reader.id });
    // Le lecteur passe le contrôle d'accès : le refus attendu ici est celui du convertisseur absent, jamais `FORBIDDEN`.
    await withConverter('none', () => rejects(app.call('meetings.slideDeck', { id: deck.id }), 'UNSUPPORTED'));
    await app.call('access.selectAccount', { accountId: none.id });
    await withConverter('none', () => rejects(app.call('meetings.slideDeck', { id: deck.id }), 'FORBIDDEN'));
    await app.call('access.selectAccount', { accountId: owner.id });
  });

  it('lecteur d’un autre projet : refusé ; un invité ne dérive rien (la méthode n’est pas une lecture invité)', async () => {
    const { app, alpha, beta, deck } = await setup();
    const { owner } = await accounts(app, alpha.id);
    const other = await app.call('access.createAccount', { name: 'Bao' });
    const role = await app.call('access.createRole', { name: 'Lecture Bêta', permissions: [{ grant: { kind: 'nature', nature: 'read' }, scope: { kind: 'project', projectId: beta.id } }] });
    await app.call('access.assign', { accountId: other.id, roleId: role.id, scope: { kind: 'project', projectId: beta.id } });
    await app.call('access.selectAccount', { accountId: other.id });
    await withConverter('none', () => rejects(app.call('meetings.slideDeck', { id: deck.id }), 'FORBIDDEN'));
    await app.call('access.selectAccount', { accountId: owner.id });
    expect(GUEST_READ_METHODS.has('meetings.slideDeck')).toBe(false);
  });
});
