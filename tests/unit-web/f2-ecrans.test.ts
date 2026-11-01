/**
 * F2 étape 5 — rubrique « Partage de projets » : fonctions pures seulement (vitest n'inclut que `tests/unit-web/**\/*.test.ts`, pas de
 * `.tsx`). Choix du texte de chaque état, mise en phrase de l'aperçu, ordre du focus décrit comme une suite d'états, textes de
 * « Mon nom », états d'équipe, balayages statiques du module. **Cet essai ne prouve ni un focus réel ni une réinitialisation réelle des
 * états du détail : c'est l'essai de bout en bout de l'étape 6.**
 */
import { describe, expect, it } from 'vitest';
import type { ProjectFileInspection, ProjectFileList, ProjectFileListEntry } from '../../src/core/contracts/api/projectfile';
import type { NameStatus } from '../../src/core/contracts/api/core';
import { SHARING_FORBIDDEN_WORDS } from '../../src/core/domain/sharing-text';
import {
  FOCUS_IDS,
  PLAIN_WARNING,
  TEAM_GESTURES,
  TEAM_NAME,
  countsLine,
  createResultView,
  depositResultView,
  entryDetail,
  entryExplanation,
  entryOpenable,
  entryWord,
  focusTarget,
  listView,
  nameHistoryItems,
  nameView,
  previewView,
  refusalMessage,
  sharedFolderView,
  viewButtonName,
  type FocusEvent,
} from '../../src/renderer/features/sharing/sharing-messages';

/** Sources du module lues en texte par Vite (`?raw`) : le projet TypeScript de l'interface n'a pas les types de Node. */
const RAW = import.meta.glob('../../src/renderer/features/sharing/*.{ts,tsx,css}', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const SOURCES: Record<string, string> = Object.fromEntries(Object.entries(RAW).map(([k, v]) => [k.slice(k.lastIndexOf('/') + 1), v]));

const entry = (over: Partial<ProjectFileListEntry> = {}): ProjectFileListEntry => ({
  path: '/partage/projets-partages/a.posprojet',
  fileName: 'a.posprojet',
  size: 1000,
  modifiedAt: '2026-10-29T10:00:00.000Z',
  status: 'ok',
  compat: 'same',
  alreadyHere: false,
  signature: null,
  summary: { projectId: 'p1', name: 'Déménagement', code: 'DEM', status: 'active', createdAt: '2026-10-29T09:00:00.000Z', createdBy: { id: 'u1', name: 'Paul' }, workspaceName: 'Espace de Paul', events: 10, counts: { items: 7, meeting_details: 1, document_details: 2 }, bodySha256: 'a'.repeat(64), relay: null },
  ...over,
});
const list = (over: Partial<ProjectFileList> = {}): ProjectFileList => ({ folder: { state: 'ready', path: '/partage/projets-partages', message: null }, entries: [entry()], ignored: 0, truncatedList: 0, tooManyEntries: false, ...over });
const status = (over: Partial<NameStatus> = {}): NameStatus => ({ name: 'Paul', confirmed: false, locked: false, changesLeft: 1, history: [], ...over });

describe('F2 — état du dossier partagé', () => {
  it('aucun dossier, joignable, injoignable', () => {
    expect(sharedFolderView({ folder: null, status: 'none', message: null })).toMatchObject({ text: 'Aucun dossier partagé n’est choisi sur ce poste.', word: null, chooseLabel: 'Choisir le dossier partagé' });
    expect(sharedFolderView({ folder: '/partage', status: 'reachable', message: null })).toMatchObject({ text: 'Dossier partagé de ce poste : /partage', word: 'joignable', chooseLabel: 'Changer le dossier partagé' });
    expect(sharedFolderView({ folder: '/partage', status: 'unreachable', message: 'Il ne répond pas.' })).toMatchObject({ word: 'injoignable', message: 'Il ne répond pas.' });
  });
});

describe('F2 — liste : le texte de chaque état', () => {
  it('aucun dossier, injoignable, liste vide, liste', () => {
    expect(listView(list({ folder: { state: 'none', path: null, message: null }, entries: [] })).kind).toBe('none');
    expect(listView(list({ folder: { state: 'unreachable', path: '/x', message: 'Le dossier partagé est injoignable.' }, entries: [] }))).toMatchObject({ kind: 'unreachable', text: 'Le dossier partagé est injoignable.' });
    expect(listView(list({ entries: [] }))).toMatchObject({ kind: 'empty', text: 'Aucun fichier de projet dans le dossier partagé pour l’instant.' });
    expect(listView(list()).kind).toBe('list');
  });
  it('notes : trop de fichiers (distinct d’injoignable), anciens non affichés, éléments ignorés, accord du nombre', () => {
    const v = listView(list({ tooManyEntries: true, truncatedList: 1, ignored: 3 }));
    expect(v.kind).toBe('list');
    expect(v.notes).toHaveLength(3);
    expect(v.notes[0]).toMatch(/beaucoup trop de fichiers/);
    expect(v.notes[0]).not.toMatch(/injoignable/);
    expect(v.notes[1]).toBe('1 fichier plus ancien n’est pas affiché.');
    expect(v.notes[2]).toBe('3 éléments du dossier ne sont pas des fichiers de projet et sont ignorés.');
    expect(listView(list({ truncatedList: 2 })).notes[0]).toBe('2 fichiers plus anciens ne sont pas affichés.');
  });
  it('entrée ordinaire : sans mot, ouvrable, avec son détail (auteur, date, décomptes)', () => {
    const e = entry();
    expect(entryWord(e)).toBeNull();
    expect(entryExplanation(e)).toBeNull();
    expect(entryOpenable(e)).toBe(true);
    expect(entryDetail(e)).toBe('enregistré par Paul le 29 octobre 2026 · 7 éléments, 1 réunion, 2 documents');
    expect(countsLine({ items: 1, meeting_details: 0, document_details: 1, milestone_decisions: 2 })).toBe('1 élément, 0 réunion, 1 document, 2 décisions de jalon');
  });
  it('« Déjà sur ce poste », « autre version », « incomplet » : un mot, jamais la couleur seule, et la phrase qui l’explique', () => {
    expect(entryWord(entry({ alreadyHere: true }))).toBe('Déjà sur ce poste');
    expect(entryExplanation(entry({ alreadyHere: true }))).toContain('Ce projet est déjà sur ce poste. Project OS ne le remplace pas.');
    for (const compat of ['file-newer', 'here-newer', 'both'] as const) {
      const e = entry({ compat });
      expect(entryWord(e)).toBe('Enregistré avec une autre version de Project OS');
      expect(entryOpenable(e)).toBe(true); // le fichier n'est pas masqué : l'ouverture dira le refus
    }
    expect(entryExplanation(entry({ compat: 'file-newer' }))).toContain('version plus récente de Project OS que la vôtre');
    expect(entryExplanation(entry({ compat: 'here-newer' }))).toContain('Demandez à la personne qui l’a enregistré de mettre à jour Project OS');
    expect(entryWord(entry({ status: 'incomplete', summary: null }))).toBe('Fichier incomplet');
    expect(entryOpenable(entry({ status: 'incomplete' }))).toBe(false);
    expect(entryWord(entry({ status: 'not-project-file', summary: null }))).toBe('Pas un fichier de projet');
    expect(entryWord(entry({ status: 'too-big', summary: null }))).toBe('Trop gros');
    expect(entryWord(entry({ status: 'too-new', summary: null }))).toBe('Plus récent que votre Project OS');
    expect(entryWord(entry({ status: 'unreadable', summary: null }))).toBe('Illisible avec vos droits');
    expect(entryExplanation(entry({ status: 'unreadable', summary: null }))).toMatch(/n’a pas le droit de le lire.*d’en ouvrir la lecture/);
  });
  it('un nom de fichier venu du dossier est nettoyé avant d’être montré (titre, détail, résultat du dépôt)', () => {
    const e = entry({ summary: null, status: 'not-project-file', fileName: 'x\u202Ey\u0007z.posprojet' });
    expect(entryDetail(e)).toBe('xyz.posprojet');
    expect(viewButtonName(e)).toBe('Voir ce que contient le fichier du projet xyz.posprojet');
    expect(depositResultView({ fileName: 'a\u202Eb.posprojet', unchanged: true, warnings: [] }, 'X').headline).toBe('Ce projet est déjà enregistré tel quel dans le fichier ab.posprojet : rien n’a été écrit.');
  });
  it('entrée sans résumé : le nom du fichier tient lieu de titre', () => {
    expect(entryDetail(entry({ summary: null, status: 'not-project-file' }))).toBe('a.posprojet');
  });
  it('le nom accessible du bouton contient le nom du projet', () => {
    expect(viewButtonName(entry())).toBe('Voir ce que contient le fichier du projet Déménagement');
    expect(viewButtonName(entry({ summary: null }))).toContain('a.posprojet');
  });
});

const inspection = (over: Partial<ProjectFileInspection> = {}): ProjectFileInspection =>
  ({
    path: '/x',
    size: 1,
    bodySha256: 'b'.repeat(64),
    createdAt: '2026-10-29T09:00:00.000Z',
    createdBy: { id: 'u1', name: 'Paul' },
    origin: { workspaceId: 'w1', workspaceName: 'Espace de Paul' },
    appVersion: '1',
    project: { id: 'p1', name: 'Déménagement', code: 'DEM', status: 'active', methodKey: 'k', methodVersion: '1' },
    counts: { items: 7, meeting_details: 1, document_details: 2 },
    events: 10,
    head: null,
    notCarried: {},
    authors: [{ id: 'u1', name: 'Paul', events: 10 }],
    homonyms: [],
    method: { key: 'k', version: '1', status: 'present', name: 'Méthode simple' },
    files: [],
    documentsFolderSet: true,
    deletedItems: 0,
    relation: 'absent',
    warnings: [],
    blockers: [],
    canApply: true,
    ...over,
  }) as ProjectFileInspection;

describe('F2 — aperçu : la mise en phrase', () => {
  it('documents retrouvés / seulement sur un autre poste / non vérifiés, pièces qui restent chez l’auteur', () => {
    const files = [
      { table: 'document_versions', name: 'v1', itemRef: null, location: 'shared', presentAtOrigin: 'found', state: 'found' },
      { table: 'document_versions', name: 'v2', itemRef: null, location: 'shared', presentAtOrigin: 'found', state: 'missing' },
      { table: 'document_versions', name: 'v3', itemRef: null, location: 'shared', presentAtOrigin: 'found', state: 'unreachable' },
      { table: 'card_files', name: 'liste.txt', itemRef: 'A-1', location: 'workspace', presentAtOrigin: 'found', state: 'missing' },
      { table: 'meeting_attachments', name: 'ordre.pdf', itemRef: null, location: 'workspace', presentAtOrigin: 'found', state: 'missing' },
    ] as ProjectFileInspection['files'];
    const v = previewView(inspection({ files }), null);
    expect(v.documents[0]).toBe('1 document retrouvé dans le dossier partagé.');
    expect(v.documents[1]).toMatch(/^1 document n’est seulement sur un autre poste|1 document n’est seulement/);
    expect(v.documents[1]).toContain('seulement sur un autre poste');
    expect(v.documents[2]).toMatch(/pas pu être vérifié/);
    expect(v.attachments).toEqual(['2 pièces jointes restent sur le poste d’origine : elles ne voyagent pas avec le projet.']);
    expect(previewView(inspection({ files: files.slice(3, 4) }), null).attachments[0]).toBe('1 pièce jointe reste sur le poste d’origine : elle ne voyage pas avec le projet.');
  });
  it('ce qui n’est pas repris : une phrase par décompte, clé inconnue sans clé', () => {
    const v = previewView(inspection({ notCarried: { links: 2, 'station:secret_table': 1, ui_preferences: 0 } }), null);
    expect(v.notCarried).toHaveLength(2);
    expect(v.notCarried.join(' ')).not.toContain('secret_table');
    expect(v.notCarried.join(' ')).not.toContain('ui_preferences');
  });
  it('auteurs, méthode, espace d’origine, décomptes', () => {
    const v = previewView(inspection(), null);
    expect(v.title).toBe('Déménagement');
    expect(v.meta.join(' | ')).toContain('Méthode simple');
    expect(v.meta.join(' | ')).toContain('Enregistré par Paul le 29 octobre 2026, dans l’espace « Espace de Paul »');
    expect(v.meta.join(' | ')).toContain('Paul (10 actions)');
    expect(v.meta.join(' | ')).toContain('7 éléments, 1 réunion, 2 documents');
    expect(v.canCreate).toBe(true);
  });
  it('l’attribution est déclarative : dite avant « Créer le projet » ; homonymes : constat de l’aperçu puis conduite selon le nom de ce poste', () => {
    const hom = ['Des actions du fichier portent le même nom que le vôtre (« Paul ») mais ont été faites sous un autre profil.'];
    expect(previewView(inspection(), null).identity[0]).toMatch(/ne sont pas vérifiés/);
    const free = previewView(inspection({ homonyms: hom }), status({ confirmed: true }));
    expect(free.identity).toContain(hom[0]);
    expect(free.identity.join(' ')).toContain('Vous pouvez encore changer votre nom une fois');
    const locked = previewView(inspection({ homonyms: hom }), status({ confirmed: true, locked: true, changesLeft: 0 }));
    expect(locked.identity.join(' ')).toContain('Votre nom ne peut plus être changé : prévenez la personne.');
    expect(locked.identity.join(' ')).not.toContain('changer votre nom une fois');
  });
  it('obstacles dits par la table du noyau ; un projet déjà présent ne propose rien d’autre', () => {
    const v = previewView(inspection({ blockers: [{ reason: 'already_present', message: 'x' }, { reason: 'documents_folder_required', message: 'y' }], canApply: false, relation: 'identical' }), null);
    expect(v.canCreate).toBe(false);
    expect(v.blockers[0]).toContain('Ce projet est déjà sur ce poste. Project OS ne le remplace pas.');
    expect(v.blockers[1]).toContain('Ce projet contient des documents. Choisissez d’abord le dossier partagé de ce poste');
  });
  it('éléments supprimés : l’avertissement de l’aperçu est gardé ; celui des fichiers non retrouvés n’est pas répété', () => {
    const v = previewView(inspection({ warnings: ['2 éléments supprimés voyagent avec le projet, avec leur contenu.', '2 fichiers du projet ne sont pas retrouvés sur ce poste : ils apparaîtront comme manquants jusqu’à ce que les fichiers soient rangés dans le Dossier des documents.'] }), null);
    expect(v.warnings).toEqual(['2 éléments supprimés voyagent avec le projet, avec leur contenu.']);
  });
});

describe('F2 — dépôt, création, refus', () => {
  it('résultat du dépôt : enregistré, ou déjà enregistré tel quel (rien d’écrit) ; la phrase du retrait manuel', () => {
    const done = depositResultView({ fileName: 'a.posprojet', unchanged: false, warnings: ['1 pièce jointe reste sur ce poste (x) : elle ne voyage pas avec le projet.'] }, 'Déménagement');
    expect(done.headline).toBe('Le projet « Déménagement » est enregistré dans le dossier partagé. Fichier : a.posprojet');
    expect(done.lines).toEqual(['1 pièce jointe reste sur ce poste (x) : elle ne voyage pas avec le projet.', 'Pour retirer un ancien fichier, supprimez-le dans le dossier partagé.']);
    expect(depositResultView({ fileName: 'b.posprojet', unchanged: true, warnings: [] }, 'X').headline).toBe('Ce projet est déjà enregistré tel quel dans le fichier b.posprojet : rien n’a été écrit.');
  });
  it('création : le projet est créé avec ses décomptes', () => {
    expect(createResultView({ name: 'Déménagement', counts: { items: 3 }, warnings: ['w'] })).toEqual({ headline: 'Le projet « Déménagement » est créé sur ce poste (3 éléments, 0 réunion, 0 document).', lines: ['w'] });
  });
  it('un refus de l’API est dit par la table du noyau, avec son côté ; sinon le message du serveur', () => {
    expect(refusalMessage({ message: 'x', details: { reason: 'schema_differs', side: 'here-newer' } })).toContain('version plus ancienne de Project OS que la vôtre');
    expect(refusalMessage({ message: 'x', details: { reason: 'schema_differs' } })).toContain('ne sont pas à la même version');
    expect(refusalMessage({ message: 'x', details: { reason: 'folder_not_set' } })).toContain('Aucun dossier partagé n’est choisi');
    expect(refusalMessage({ message: 'Ce projet n’existe pas dans cet espace.', details: undefined })).toBe('Ce projet n’existe pas dans cet espace.');
    expect(refusalMessage({ message: 'm', details: { reason: 'inconnue' } })).toBe('m');
  });
  it('l’avertissement du fichier en clair est la phrase exacte', () => {
    expect(PLAIN_WARNING).toBe('Ce fichier est en clair : toute personne qui a accès au dossier partagé peut lire tout le projet.');
  });
});

describe('F2 — Mon nom, équipe, lecture seule', () => {
  it('non confirmé, confirmé (modifiable une fois), verrouillé', () => {
    expect(nameView(status())).toMatchObject({ canChange: false, state: 'proposé par ce poste, pas encore confirmé' });
    expect(nameView(status()).hint).toContain('« Modifier mon nom »');
    expect(nameView(status({ confirmed: true }))).toMatchObject({ canChange: true, state: 'confirmé : modifiable une seule fois' });
    const l = nameView(status({ confirmed: true, locked: true, changesLeft: 0 }));
    expect(l).toMatchObject({ canChange: false, state: 'confirmé : ne peut plus être changé' });
    expect(l.hint).toBe('Votre nom a déjà été changé une fois : il ne peut plus l’être. Les actions déjà faites gardent leur nom dans l’historique.');
  });
  it('« Mes noms » : les noms adoptés, du plus ancien au plus récent', () => {
    expect(nameHistoryItems(status({ history: [{ name: 'Paul', at: '2026-10-29T10:00:00.000Z' }, { name: 'Pierre', at: '2026-11-02T10:00:00.000Z' }] }))).toEqual(['Paul · depuis le 29 octobre 2026', 'Pierre · depuis le 2 novembre 2026']);
    expect(nameHistoryItems(status())).toEqual([]);
  });
  it('espace d’équipe : phrases de remplacement exactes, aucun geste', () => {
    expect(TEAM_GESTURES).toBe('Dans un espace d’équipe, les projets se partagent par les droits et le point de synchronisation.');
    expect(TEAM_NAME).toBe('Dans un espace d’équipe, votre nom est celui de votre compte.');
    const page = SOURCES['SharingPage.tsx']!;
    expect(page).toMatch(/team \? \(/);
    expect(page.indexOf('TEAM_GESTURES')).toBeLessThan(page.indexOf('<SaveProjectPanel'));
    expect(SOURCES['NameBlock.tsx']).toContain('TEAM_NAME');
  });
});

describe('F2 — ordre du focus (suite d’états ; le focus réel est prouvé à l’étape 6)', () => {
  const at = (e: FocusEvent): string | null => focusTarget(e);
  it('ouvrir un détail → titre du détail ; revenir → l’entrée qui l’avait ouvert', () => {
    expect(at({ kind: 'detail-opened' })).toBe(FOCUS_IDS.detailTitle);
    expect(at({ kind: 'back-to-list', entry: 'a.posprojet', entryStillListed: true })).toBe(FOCUS_IDS.entry('a.posprojet'));
  });
  it('l’entrée a disparu : titre de la rubrique, jamais body', () => {
    expect(at({ kind: 'back-to-list', entry: 'a.posprojet', entryStillListed: false })).toBe(FOCUS_IDS.title);
    expect(at({ kind: 'entry-gone' })).toBe(FOCUS_IDS.title);
  });
  it('Actualiser → le bouton ; refus du dépôt → le message ; échec du détail → titre de la rubrique', () => {
    expect(at({ kind: 'refreshed' })).toBe(FOCUS_IDS.refresh);
    expect(at({ kind: 'deposit-refused' })).toBe(FOCUS_IDS.depositError);
    expect(at({ kind: 'detail-failed' })).toBe(FOCUS_IDS.title);
  });
  it('dépôt réussi → le résultat ; Créer réussi → le résultat, « Ouvrir le projet » est le contrôle suivant', () => {
    expect(at({ kind: 'deposit-done' })).toBe(FOCUS_IDS.depositResult);
    expect(at({ kind: 'create-done' })).toBe(FOCUS_IDS.createResult);
    const detail = SOURCES['FileDetailPanel.tsx']!;
    expect(detail.indexOf('id={FOCUS_IDS.createResult}')).toBeLessThan(detail.indexOf('Ouvrir le projet'));
  });
  it('fenêtre du nom (confirmer, annuler, Échap) : `Modal` rend le focus au bouton d’origine, l’écran ne pose rien', () => {
    expect(at({ kind: 'name-dialog-closed' })).toBeNull();
    const dialog = SOURCES['NameDialog.tsx']!;
    expect(dialog).toContain('<Modal');
    expect(dialog.match(/onClose=\{onCancel\}/g)?.length).toBe(2); // Échap annule dans les deux fenêtres
  });
  it('chaque cible du focus existe dans le code des composants avec un tabIndex ou un contrôle', () => {
    const all = Object.values(SOURCES).join('\n');
    for (const id of ['title', 'detailTitle', 'refresh', 'depositResult', 'depositError', 'createResult'] as const) expect(all, id).toContain(`FOCUS_IDS.${id}`);
    expect(all).toContain('FOCUS_IDS.entry(');
    expect(SOURCES['SharingPage.tsx']).toMatch(/h1 id=\{FOCUS_IDS\.title\} tabIndex=\{-1\}/);
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/h2 id=\{FOCUS_IDS\.detailTitle\} tabIndex=\{-1\}/);
  });
  it('le panneau de détail est réinitialisé par la clé du fichier (aucun état d’un fichier précédent)', () => {
    expect(SOURCES['OpenProjectPanel.tsx']).toMatch(/<FileDetailPanel key=\{entry\.path\}/);
  });
});

describe('F2 — balayages statiques du module', () => {
  /** Textes visibles : chaînes littérales et texte entre balises ; hors importations et commentaires. */
  const visibleTexts = (src: string): string[] => {
    const code = src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/.*$/gm, '$1').replace(/^\s*import[^\n]*$/gm, '');
    const out: string[] = [];
    for (const m of code.matchAll(/'((?:[^'\\\n]|\\.)*)'|`((?:[^`\\]|\\.)*)`|"((?:[^"\\\n]|\\.)*)"/g)) out.push(m[1] ?? m[2] ?? m[3] ?? '');
    for (const m of code.matchAll(/>([^<>{}\n][^<>{}]*)</g)) out.push(m[1]!);
    return out.filter((t) => /[a-zéèà]{3}/i.test(t) && /\s/.test(t.trim()));
  };
  it('aucun mot interdit dans les textes du module (paquet, empreinte, migration, identifiant, table, rejeu, « (s) », synchroniser, « fabriqué »)', () => {
    for (const [file, src] of Object.entries(SOURCES)) {
      if (!/\.tsx?$/.test(file)) continue;
      for (const t of visibleTexts(src)) {
        // « point de synchronisation » est le nom français du serveur de l'équipe (glossaire) : le verbe « synchroniser » reste interdit.
        expect(SHARING_FORBIDDEN_WORDS.test(t), `${file} : « ${t} »`).toBe(false);
      }
    }
  });
  it('aucun appel de shell.openPath ni de shell.openExternal ; aucun bouton n’ouvre le fichier du projet dans un autre programme', () => {
    for (const [file, src] of Object.entries(SOURCES)) {
      expect(src, file).not.toMatch(/openPath|openExternal|showItemInFolder|revealInFolder/);
    }
  });
  it('aucune construction de chemin dans les composants : tout chemin vient de la liste (`entry.path`)', () => {
    for (const [file, src] of Object.entries(SOURCES)) {
      if (!file.endsWith('.tsx')) continue;
      expect(src, file).not.toMatch(/from 'node:path'|\bjoin\(|\bresolve\(|path\.join|\+ ?['"`][\\/]|\.split\(['"`][\\/]/);
    }
    const filePaths = Object.values(SOURCES).join('\n').match(/filePath:\s*[^,}]+/g) ?? [];
    expect(filePaths.length).toBeGreaterThan(0);
    for (const f of filePaths) expect((f as string).trim()).toMatch(/^filePath:\s*entry\.path$/);
  });
  it('aucun appel du module à l’API en dehors des méthodes prévues', () => {
    const all = Object.values(SOURCES).join('\n');
    const methods = [...all.matchAll(/call\('([a-zA-Z.]+)'/g)].map((m) => m[1]!);
    expect([...new Set(methods)].sort()).toEqual(['access.status', 'documents.getFolder', 'profile.confirmName', 'profile.nameStatus', 'profile.update', 'projectfile.createSigner', 'projectfile.deposit', 'projectfile.extend', 'projectfile.give', 'projectfile.givePreview', 'projectfile.handBack', 'projectfile.inspect', 'projectfile.list', 'projectfile.reclaim', 'projectfile.recognize', 'projectfile.retire', 'projectfile.take', 'projects.list']);
    // F1B : les lectures facultatives du bloc « Personnes reconnues » et la remise à jour automatique passent aussi par `callIfAllowed`.
    for (const m of ['projectfile.signers', 'projectfile.signer', 'projectfile.refreshOwn']) {
      expect(all).toContain(`callIfAllowed('${m}'`);
      expect(all).not.toContain(`call('${m}'`);
    }
    // `projectfile.relays` n'est appelée que par `callIfAllowed` (droit lu sans trace : aucun refus inscrit pour un compte limité).
    expect(all).toMatch(/callIfAllowed\('projectfile\.relays'/);
    expect(all).not.toMatch(/\bcall\('projectfile\.relays'/);
    expect(methods).not.toContain('shell.openPath');
  });
  it('un titre de niveau 1 et des zones nommées ; l’état d’une opération est annoncé (role=status, aria-live) ; aria-busy sur les boutons d’opération', () => {
    expect(SOURCES['SharingPage.tsx']).toMatch(/<h1 /);
    expect(SOURCES['SaveProjectPanel.tsx']).toMatch(/role="status" aria-live="polite"/);
    expect(SOURCES['FileDetailPanel.tsx']).toMatch(/role="status" aria-live="polite"/);
    expect(SOURCES['SaveProjectPanel.tsx']).toContain('aria-busy={busy}');
    expect(SOURCES['FileDetailPanel.tsx']).toContain('aria-busy={busy}');
    for (const f of ['SharedFolderBlock.tsx', 'SaveProjectPanel.tsx', 'OpenProjectPanel.tsx', 'NameBlock.tsx']) expect(SOURCES[f], f).toMatch(/<section aria-labelledby=/);
    expect(SOURCES['OpenProjectPanel.tsx']).toMatch(/<ul className="sharing-entries" aria-label=/);
  });
  it('le bloc de dépôt montre l’avertissement du fichier en clair avant le bouton', () => {
    const save = SOURCES['SaveProjectPanel.tsx']!;
    expect(save.indexOf('PLAIN_WARNING')).toBeGreaterThan(0);
    expect(save.indexOf('PLAIN_WARNING')).toBeLessThan(save.search(/Enregistrer le projet\s*<\/Button>/));
  });
  it('le module n’a pas d’icône propre et ne se déclare que sous la clé « sharing », juste après « Dossier des documents »', () => {
    expect(SOURCES['index.tsx']).toMatch(/key: 'sharing'.*order: 23/);
  });
});
