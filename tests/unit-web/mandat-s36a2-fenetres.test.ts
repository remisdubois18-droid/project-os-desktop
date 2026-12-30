/**
 * Mandat D-288, tranche s36a2 (S36-a, suite) — fenêtre « Ouvrir un dossier exporté » et raccourci « Exporter le dossier du projet… »
 * de la fiche du projet.
 *
 * Rendu statique (`react-dom/server`, les effets ne s'exécutent pas), comme l'essai de la carte de s36a1 ; `call` ne répond jamais et
 * `useQuery` reste en chargement : aucune lecture de droit (V1, D-313). Les gestes sont éprouvés par les règles exportées ; le parcours
 * complet est dans `tests/e2e/mandat-s36a2-dossier-relu.spec.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import backupPageSource from '../../src/renderer/features/backup/BackupPage.tsx?raw';
import projectSheetSource from '../../src/renderer/features/projects/ProjectSheet.tsx?raw';
import backupIndexSource from '../../src/renderer/features/backup/index.tsx?raw';
import type { ProjectDossierCheck, ProjectDossierResult } from '../../src/core/contracts/api/backup';

const calls: string[] = [];

vi.mock('../../src/renderer/api/client', async (orig) => ({
  ...(await orig<typeof import('../../src/renderer/api/client')>()),
  call: (m: string) => (calls.push(m), new Promise(() => undefined)),
}));
vi.mock('../../src/renderer/api/hooks', () => ({
  useQuery: () => {
    return { data: undefined, error: null, loading: true, reload: () => undefined };
  },
}));
vi.mock('../../src/renderer/components/toast', () => ({ useToast: () => ({ success: () => undefined, error: () => undefined, info: () => undefined }) }));

const open = await import('../../src/renderer/features/backup/ProjectDossierOpen');
const exp = await import('../../src/renderer/features/backup/ProjectDossierExport');

beforeEach(() => {
  calls.length = 0;
});

const check = (over: Partial<ProjectDossierCheck> = {}): ProjectDossierCheck => ({
  path: '/bureau/intranet.posdossier',
  encrypted: true,
  project: { name: 'Intranet', code: 'INT' },
  generatedAt: '2026-12-09T10:00:00.000Z',
  generatedBy: 'Claire',
  appVersion: '1.0.0',
  counts: { conforming: 2, altered: 1, missing: 0, notCopied: 1, unexpected: 0 },
  summary: '2 pièces conformes, 1 altérée, 0 manquante',
  problems: [{ entry: 'documents/DOC-1/v1.docx', label: 'Version 1 de « Cahier.docx »', state: 'altered' }],
  total: 1,
  output: { kind: 'directory', path: '/bureau/Intranet' },
  index: '/bureau/Intranet/index.html',
  ...over,
});

describe('« Ouvrir une archive de projet » : carte et fenêtre', () => {
  it('carte dans « Sauvegarde et restauration », après la carte de l’export du dossier ; aucun appel au rendu', () => {
    const html = renderToStaticMarkup(createElement(open.ProjectDossierOpenCard, { busy: false }));
    expect(html).toContain('id="backup-dossier-open"');
    expect(html).toContain('Ouvrir une archive de projet…');
    const dossier = backupPageSource.indexOf('<ProjectDossierExport busy={running} />');
    const opening = backupPageSource.indexOf('<ProjectDossierOpenCard busy={running} />');
    expect(dossier).toBeGreaterThan(0);
    expect(opening).toBeGreaterThan(dossier);
    expect(calls).toEqual([]);
  });

  it('accueil sans espace ouvert : « Ouvrir une archive de projet… » déclaré dans `welcomeActions`', () => {
    expect(backupIndexSource).toContain("{ key: 'backup-dossier-open', order: 50, render: () => <WelcomeDossierOpen /> }");
    const html = renderToStaticMarkup(createElement(open.WelcomeDossierOpen));
    expect(html).toContain('Ouvrir une archive de projet…');
    expect(calls).toEqual([]);
  });

  it('fenêtre au départ : aucun fichier, extraction recommandée cochée, bouton désactivé, pas de champ de mot de passe', () => {
    const html = renderToStaticMarkup(createElement(open.ProjectDossierOpenDialog, { onClose: () => undefined }));
    expect(html).toContain('Ouvrir une archive de projet');
    expect(html).toContain('Choisir le fichier de l’archive…');
    expect(html).toContain('Aucun fichier choisi');
    expect(html).toMatch(/<input type="radio" name="dossier-open-mode" checked=""[^>]*\/> L’extraire dans un/);
    expect(html).not.toContain('Enregistrer l’archive');
    expect(html).not.toContain('Mot de passe de l’archive');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Ouvrir et vérifier…<\/button>/);
    expect(html).not.toContain('(s)');
  });

  it('bouton actif : fichier choisi, mot de passe pour un .posdossier, archive déchiffrée seulement pour un dossier chiffré', () => {
    const base = { path: 'C:\\Bureau\\intranet.posdossier', password: 'x', mode: 'directory' as const, busy: false };
    expect(open.dossierCanOpen(base)).toBe(true);
    expect(open.dossierCanOpen({ ...base, password: '' })).toBe(false);
    expect(open.dossierCanOpen({ ...base, path: null })).toBe(false);
    expect(open.dossierCanOpen({ ...base, busy: true })).toBe(false);
    expect(open.dossierCanOpen({ ...base, mode: 'zip' })).toBe(true);
    expect(open.dossierCanOpen({ path: '/b/intranet.zip', password: '', mode: 'check', busy: false })).toBe(true);
    expect(open.dossierCanOpen({ path: '/b/intranet.zip', password: '', mode: 'zip', busy: false })).toBe(false);
    expect(open.isEncryptedDossierName('X.POSDOSSIER')).toBe(true);
    // Dossier chiffré renommé en « .zip » : le service l'a dit, le mot de passe est demandé.
    expect(open.dossierCanOpen({ path: '/b/renomme.zip', password: '', mode: 'check', busy: false, encrypted: true })).toBe(false);
    expect(open.dossierOpenParams('/b/renomme.zip', 'pw', 'check', null, false, true)).toEqual({ path: '/b/renomme.zip', password: 'pw' });
  });

  it('paramètres : mot de passe seulement si chiffré ; sortie selon le mode ; noms proposés', () => {
    expect(open.dossierOpenParams('/b/a.posdossier', 'pw', 'directory', '/b/A', false)).toEqual({ path: '/b/a.posdossier', password: 'pw', output: 'directory', destination: '/b/A' });
    expect(open.dossierOpenParams('/b/a.posdossier', 'pw', 'zip', '/b/a.zip', true)).toEqual({ path: '/b/a.posdossier', password: 'pw', output: 'zip', destination: '/b/a.zip', overwrite: true });
    expect(open.dossierOpenParams('/b/a.zip', 'reste', 'check', null, false)).toEqual({ path: '/b/a.zip' });
    expect(open.dossierOpenSaveRequest('C:\\Bureau\\20261209-Intranet-dossier.posdossier', 'directory').defaultPath).toBe('20261209-Intranet-dossier');
    expect(open.dossierOpenSaveRequest('/b/x.posdossier', 'zip').defaultPath).toBe('x.zip');
  });

  it('résultat : projet, auteur, date, décompte ; pièces absentes dès l’export ; chemin de l’index', () => {
    const r = check();
    expect(open.dossierCheckHeadline(r)).toBe('Archive du projet « Intranet », exportée par Claire le 09/12/2026 (chiffrée) : 2 pièces conformes, 1 altérée, 0 manquante.');
    const notes = open.dossierCheckNotes(r);
    expect(notes[0]).toBe('1 pièce était déjà absente à l’export : l’index la nomme.');
    expect(notes.at(-1)).toBe('Dossier extrait : /bureau/Intranet. Ouvrez « index.html » dans un navigateur : /bureau/Intranet/index.html');
    expect(open.dossierCheckNotes(check({ counts: { ...r.counts, notCopied: 0, unexpected: 2 }, output: null, index: null }))).toEqual(['2 fichiers inattendus dans l’archive, ni vérifiés ni extraits.']);
    expect(open.dossierCheckNotes(check({ counts: { ...r.counts, notCopied: 2, unexpected: 1 }, output: null, index: null }))).toEqual(['2 pièces étaient déjà absentes à l’export : l’index les nomme.', '1 fichier inattendu dans l’archive, ni vérifié ni extrait.']);
  });
});

describe('raccourci « Exporter une archive du projet (à lire)… » de la fiche du projet', () => {
  const project = { id: 'p1', name: 'Intranet' };
  const shortcut = (p: Record<string, unknown> = project) => renderToStaticMarkup(createElement(exp.ProjectDossierShortcut, { project: p as never }));

  it('V1 locale sans droits (D-428) : présent sans lecture de droit ; le rendu n’appelle rien', () => {
    expect(shortcut()).toContain('Exporter une archive du projet (à lire)…');
    expect(calls).toEqual([]);
  });

  it('présent dans la fiche ; absent pour une copie partielle ou un projet à la corbeille', () => {
    expect(shortcut()).toContain('Exporter une archive du projet (à lire)…');
    expect(shortcut({ ...project, copy: { from: 'x' } })).toBe('');
    expect(shortcut({ ...project, deletedAt: '2026-11-01T00:00:00.000Z' })).toBe('');
    // Fiche : encarts des modules (`projectSheetPanels`) sous « Autres réglages du projet » (D-1188), après « Clôturer » ; le module
    // « backup » y déclare le raccourci.
    const fold = projectSheetSource.indexOf('className="sheet-more"');
    expect(projectSheetSource).toContain('projectSheetPanels()');
    expect(fold).toBeGreaterThan(projectSheetSource.indexOf('<ClosurePanel'));
    expect(projectSheetSource.indexOf('{panels(false)}')).toBeGreaterThan(fold);
    expect(projectSheetSource).not.toContain('features/backup');
    expect(projectSheetSource).not.toContain("'../backup/");
    expect(backupIndexSource).toContain("projectSheetPanels: [{ key: 'backup-dossier-shortcut'");
    expect(backupIndexSource).toContain('<ProjectDossierShortcut project={ctx.project.project} opening={ctx.project.opening} />');
  });

  it('même fenêtre que la carte, projet déjà choisi (aucune liste de projets)', () => {
    const html = renderToStaticMarkup(createElement(exp.ProjectDossierDialog, { project, onClose: () => undefined }));
    expect(html).toContain('Exporter une archive du projet (à lire)');
    expect(html).toContain('Projet : <strong>Intranet</strong>');
    expect(html).not.toContain('Choisir un projet…');
    expect(html).toContain('Archive chiffrée par un mot de passe');
    expect(html).toMatch(/<button[^>]*disabled=""[^>]*>Exporter l’archive…<\/button>/);
  });

  it('résultat de l’export : pièces jointes dites quand il y en a', () => {
    const r = { encrypted: true, replaced: false, counts: { documents: 1, versions: 2, pieces: 2, attachments: 1, missing: 0, altered: 0, unverified: 0, circuits: 0, visas: 0, events: 5, tables: 3 } } as ProjectDossierResult;
    expect(exp.dossierResultText(r)).toBe('Archive exportée (chiffrée) : 1 document, 2 versions, 2 pièces, 1 pièce jointe, 0 visa, 5 événements.');
    expect(exp.dossierResultText({ ...r, counts: { ...r.counts, attachments: 0 } })).toBe('Archive exportée (chiffrée) : 1 document, 2 versions, 2 pièces, 0 visa, 5 événements.');
  });
});
