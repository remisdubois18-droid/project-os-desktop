/**
 * SAP-02 (audit du 21/12/2026) — `projectfile.inspect`, `take`, `apply` et `recognize` passent par la garde des chemins ;
 * un chemin réseau non choisi n'est jamais touché par `backup.checkDirectory`, `shell.openPath` ni `shell.showItemInFolder`.
 */
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';
import { GUARDED_PATH_PARAMS, isPathGuarded, NETWORK_GUARDED_PATH_PARAMS, UNGUARDED_PATH_PARAMS } from '../../src/core/contracts/path-access';
import { NETWORK_NOT_CHOSEN_MESSAGE, PathGrants, type PathGateContext } from '../../src/backend/app/path-grants';
import { isWithinAnyRoot, networkPathWithin } from '../../src/backend/util/paths';
import { canShowItemInFolder } from '../../src/main/shell-handlers';
import type { ApiResponse } from '../../src/core/contracts/api';

const root = mkdtempSync(join(tmpdir(), 'pos-sap02-'));
afterAll(() => rmSync(root, { recursive: true, force: true }));
const documents = join(root, 'documents');
const shared = join(documents, 'Partage Project OS');
mkdirSync(shared, { recursive: true });
const listed = join(shared, 'projet.posprojet');
writeFileSync(listed, 'x');
const outside = join(root, 'ailleurs', 'passwd');
mkdirSync(join(root, 'ailleurs'), { recursive: true });
writeFileSync(outside, 'x');

const ctx: PathGateContext = { workspaceDir: join(root, 'espace'), documentsDir: documents };
const reasonOf = (r: ApiResponse | null): string | null => (r && !r.ok ? ((r.error.details as { reason?: string } | undefined)?.reason ?? r.error.code) : null);

describe('fichier de projet reçu : sous la garde des chemins', () => {
  const methods = ['projectfile.inspect', 'projectfile.recognize', 'projectfile.take', 'projectfile.apply'];

  it('les quatre méthodes sont gardées en lecture et ne sont plus laissées hors de la garde', () => {
    for (const m of methods) {
      expect(GUARDED_PATH_PARAMS[m], m).toEqual({ filePath: 'read' });
      expect(UNGUARDED_PATH_PARAMS[m], m).toBeUndefined();
    }
  });

  it('fichier listé dans le dossier partagé (dans le dossier des documents) : accepté sans question', async () => {
    const g = new PathGrants();
    for (const m of methods) expect(await g.check(m, { filePath: listed }, ctx), m).toBeNull();
  });

  it('tout autre fichier du poste : refusé avant toute lecture (plus de sonde d’existence)', async () => {
    const g = new PathGrants();
    for (const m of methods) {
      expect(reasonOf(await g.check(m, { filePath: outside }, ctx)), m).toBe('path_not_chosen');
      expect(reasonOf(await g.check(m, { filePath: join(root, 'nexiste-pas') }, ctx)), m).toBe('path_not_chosen');
    }
    // Choisi dans la fenêtre « Ouvrir » : accepté.
    g.noteChoice('shell.chooseFile', {}, outside);
    expect(await g.check('projectfile.inspect', { filePath: outside }, ctx)).toBeNull();
  });

  it('chemin réseau Windows non choisi : refusé sur son texte', async () => {
    const g = new PathGrants({ platform: 'win32' });
    expect(reasonOf(await g.check('projectfile.inspect', { filePath: '\\\\serveur\\partage\\p.posprojet' }, { workspaceDir: null, documentsDir: null }))).toBe('path_not_chosen');
  });
});

describe('backup.checkDirectory : un chemin réseau tapé ne contacte pas le serveur', () => {
  const none: PathGateContext = { workspaceDir: null, documentsDir: null };

  it('passe par la garde, pour le seul chemin réseau', () => {
    expect(NETWORK_GUARDED_PATH_PARAMS['backup.checkDirectory']).toEqual(['path']);
    expect(isPathGuarded('backup.checkDirectory')).toBe(true);
    expect(GUARDED_PATH_PARAMS['backup.checkDirectory']).toBeUndefined();
  });

  it('chemin réseau non choisi : refusé (VALIDATION, réseau), sans question de confirmation', async () => {
    const g = new PathGrants({ platform: 'win32' });
    for (const path of ['\\\\serveur\\partage\\Espaces', '//serveur/partage', '\\\\?\\UNC\\serveur\\partage\\x']) {
      const r = await g.check('backup.checkDirectory', { path }, none);
      expect(r && !r.ok ? r.error.code : null, path).toBe('VALIDATION');
      expect(r && !r.ok ? r.error.message : null).toBe(NETWORK_NOT_CHOSEN_MESSAGE);
      expect(reasonOf(r)).not.toBe('path_not_chosen');
    }
  });

  it('chemin du poste : jamais refusé ici ; chemin réseau choisi, ou dans le dossier des documents réseau : accepté', async () => {
    const g = new PathGrants({ platform: 'win32' });
    expect(await g.check('backup.checkDirectory', { path: 'C:\\Users\\camille\\Espaces' }, none)).toBeNull();
    expect(await g.check('backup.checkDirectory', { path: 'D:\\Espaces' }, none)).toBeNull();
    g.noteChoice('shell.chooseDirectory', { purpose: 'workspaceLocation' }, '\\\\nas\\Equipe');
    expect(await g.check('backup.checkDirectory', { path: '\\\\nas\\Equipe\\Espaces' }, none)).toBeNull();
    expect(await g.check('backup.checkDirectory', { path: '\\\\nas\\Docs\\Espaces' }, { workspaceDir: null, documentsDir: '\\\\NAS\\docs' })).toBeNull();
    // `..` : refusé même sous un dossier reconnu.
    const r = await g.check('backup.checkDirectory', { path: '\\\\nas\\Equipe\\..\\Autre' }, none);
    expect(r && !r.ok ? r.error.code : null).toBe('VALIDATION');
  });
});

describe('ouverture et affichage d’un fichier : chemin réseau jugé sur son texte (processus principal)', () => {
  it('networkPathWithin : texte normalisé, casse ignorée, strictement dedans, jamais avec `..`', () => {
    expect(networkPathWithin('\\\\nas\\docs', '\\\\NAS\\Docs\\a\\b.docx', 'win32')).toBe(true);
    expect(networkPathWithin('\\\\nas\\docs', '//nas/docs/b.docx', 'win32')).toBe(true);
    expect(networkPathWithin('\\\\nas\\docs', '\\\\nas\\docs', 'win32')).toBe(false);
    expect(networkPathWithin('\\\\nas\\docs', '\\\\nas\\docs2\\b.docx', 'win32')).toBe(false);
    expect(networkPathWithin('\\\\nas\\docs', '\\\\nas\\docs\\..\\autre\\b.docx', 'win32')).toBe(false);
    expect(networkPathWithin('C:\\docs', '\\\\nas\\docs\\b.docx', 'win32')).toBe(false);
    expect(networkPathWithin('\\\\nas\\docs', 'C:\\docs\\b.docx', 'win32')).toBe(false);
    // Hors de Windows, aucun chemin n'est « réseau » à ce sens.
    expect(networkPathWithin('//nas/docs', '//nas/docs/b', 'linux')).toBe(false);
  });

  it('isWithinAnyRoot : un chemin réseau hors des dossiers de l’espace est refusé sans être touché', () => {
    expect(isWithinAnyRoot('\\\\serveur\\piege\\x.docx', ['C:\\Espace', null], 'win32')).toBe(false);
    expect(isWithinAnyRoot('\\\\nas\\docs\\x.docx', ['C:\\Espace', '\\\\nas\\docs'], 'win32')).toBe(true);
    // Chemin du poste : règle d'avant (chemin réel).
    expect(isWithinAnyRoot(listed, [documents])).toBe(true);
    expect(isWithinAnyRoot(outside, [documents, null])).toBe(false);
  });

  it('shell.showItemInFolder : chemin réseau refusé hors du dossier des documents réseau, accepté dedans', () => {
    expect(canShowItemInFolder('\\\\serveur\\piege\\x.pdf', 'C:\\Espace', tmpdir(), null, 'win32')).toBe(false);
    expect(canShowItemInFolder('\\\\nas\\docs\\x.pdf', 'C:\\Espace', tmpdir(), '\\\\nas\\docs', 'win32')).toBe(true);
    expect(canShowItemInFolder(listed, null, tmpdir(), documents)).toBe(true);
    expect(canShowItemInFolder(outside, null, tmpdir(), documents)).toBe(false);
  });
});
