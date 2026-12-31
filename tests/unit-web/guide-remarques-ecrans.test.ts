/**
 * Remarques relevées en écrivant le guide (points G-transverse) : un écran dit ce qui se passe vraiment, avec le nom que porte le bouton,
 * l'onglet ou la rubrique. Les gestes qui passent par la partie locale sont dans `tests/integration/guide-remarques.test.ts`.
 */
import { createElement } from 'react';
import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import installer from '../../docs/exploitation/INSTALLER.md?raw';
import nouveautes from '../../docs/guide/NOUVEAUTES.md?raw';
import { HISTORY_KINDS } from '../../src/core/contracts/api/core';
import type { AuditEvent } from '../../src/core/contracts/api/backup';
import type { FolderProject } from '../../src/core/contracts/project-copy';
import type { MethodDefinition } from '../../src/core/contracts/method';
import type { HistoryEvent, MethodVersionRecord } from '../../src/core/contracts/entities';
import { refusalSentence } from '../../src/core/domain/sharing-text';
import { simpleMethod } from '../../src/core/methods/builtin';
import { HOW_TO } from '../../src/core/ui/how-to';
import { UNPROTECTED_FILES } from '../../src/renderer/components/protection-scope';
import { restoreBlockedReason } from '../../src/renderer/components/restore-item';
import * as toast from '../../src/renderer/components/toast';
import { requestFromText, STATION_FOLDER_NOTICE } from '../../src/renderer/features/backup/RestoreDiagnostic';
import { FUNCTION_TOPICS } from '../../src/renderer/features/help/functions-help';
import { SHORTCUT_GROUPS } from '../../src/renderer/features/help/shortcuts-help';
import * as journal from '../../src/renderer/features/history/journal-labels';
import { PEOPLE_INTRO } from '../../src/renderer/features/people/people-messages';
import { OpenFolderDialog } from '../../src/renderer/features/projectfolder/OpenFolderDialog';
import * as closure from '../../src/renderer/features/projects/ClosurePanel';
import { HistoryEventsTable } from '../../src/renderer/features/projects/history-events-table';
import { describeProjectEvent } from '../../src/renderer/features/projects/history-text';
import { noDerogation } from '../../src/renderer/features/projects/views/kanban-menu-messages';
import * as raci from '../../src/renderer/features/stakeholders/RaciMatrix';
import { displayedTexts } from './textes-affiches';

const SOURCES = import.meta.glob('../../src/renderer/**/*.tsx', { query: '?raw', import: 'default', eager: true }) as Record<string, string>;
const source = (file: string): string => SOURCES[`../../src/renderer/${file}`]!;
const shown = (file: string): string => displayedTexts(source(file), file).map((t) => t.text).join('\n');
const everything = Object.keys(SOURCES).map((path) => shown(path.replace('../../src/renderer/', ''))).join('\n');

describe('aide', () => {
  const topic = (label: RegExp) => FUNCTION_TOPICS.map((t) => t.text).find((t) => label.test(t))!;
  it('Kanban : déplacer une carte change son statut, sauf colonne ajoutée ou réglage changé', () => {
    const text = topic(/Le tableau Kanban range/);
    expect(text).toContain('Déplacer une carte vers la colonne d’un statut de la méthode lui donne ce statut');
    expect(text).toContain('cliquez « Changer… », à côté de « Déplacer une carte change son statut »');
    expect(source('features/projects/views/KanbanBoardMenu.tsx') + source('features/projects/views/KanbanView.tsx')).toMatch(/Changer…/);
  });
  it('compte rendu : le bouton s’appelle « Valider le compte rendu »', () => {
    expect(topic(/brouillon de compte rendu/)).toContain('cliquez « Valider le compte rendu » pour le figer');
    expect(everything).not.toMatch(/publiez-le pour le figer/);
  });
  it('raccourcis : huit volets, dans l’aide et dans les nouveautés', () => {
    const row = SHORTCUT_GROUPS.flatMap((g) => g.rows).find((r) => r.keys === 'Ctrl + Maj + 1 à 8')!;
    expect(row.does).toContain('un des huit volets de son menu');
    expect(nouveautes.replace(/\s+/g, ' ')).toContain('Ctrl + Maj + 1 à 8 ouvre un des huit volets de son menu.');
  });
  it('« Comment faire… » cite les boutons « Changer » et « Modifier », avec leur endroit', () => {
    const steps = HOW_TO.flatMap((h) => Object.values(h).flat()).join('\n');
    expect(steps).toContain('cliquez « Changer », à côté du nom de l’Espace de travail');
    expect(steps).toContain('cliquez « Modifier », à côté de votre nom');
    expect(steps).not.toMatch(/« Modifier mon nom »|« Changer d’Espace de travail »/);
  });
});

describe('réglages, sauvegarde et protection', () => {
  it('mises à jour non activées : dit comment installer une nouvelle version', () => {
    expect(shown('features/updates/UpdatesPanel.tsx')).toMatch(/pas encore activées pour cette version\. Pour en installer une nouvelle, fermez Project OS, puis lancez son installateur\./);
  });
  it('verrouillage : une extension au travail le retarde aussi', () => {
    expect(shown('features/vault/EncryptionPanel.tsx')).toContain('Rien ne se verrouille pendant un enregistrement, une projection, une sauvegarde ou le travail d’une extension.');
  });
  it('protection : les modèles de documents sont dits chiffrés', () => {
    expect(UNPROTECTED_FILES).toContain('Les anciennes versions, les modèles de documents, le son des réunions et les fichiers importés y sont chiffrés.');
  });
  it('diagnostic d’une restauration : service informatique, Espace de travail restauré et chemin de l’écran', () => {
    expect(requestFromText('2026-12-01T10:00:00.000Z')).toMatch(/^Demandez à votre service informatique/);
    expect(STATION_FOLDER_NOTICE).toContain('pas dans l’Espace de travail restauré');
    expect(STATION_FOLDER_NOTICE).toContain('depuis « Sauvegarde et restauration »');
    expect(everything).not.toMatch(/\bDSI\b/);
  });
  it('sauvegarde et export : aucune demande de congé, les notes privées citées, pas de format dans le résultat', () => {
    const page = shown('features/backup/BackupPage.tsx');
    expect(page).not.toMatch(/congé/);
    expect(page).toMatch(/L’export contient les données.*Vos notes privées de réunion, vos tâches personnelles et votre plan du jour n’y sont pas/);
    expect(page).toContain('fichier lisible, non chiffré');
    expect(page).not.toMatch(/JSON en clair|Document JSON/);
  });
  it('fiche d’installation : comparer l’empreinte y est expliqué, et l’essai sous Windows y est dit sans renvoi', () => {
    expect(installer).toContain('Get-FileHash');
    expect(installer).toContain('`.sha256`');
    expect(installer).not.toMatch(/expliqué dans le \[guide\]|c'est dit dans le guide/);
  });
  it('nouveautés : aucune ligne dite deux fois', () => {
    const starts = nouveautes.split('\n').filter((l) => l.startsWith('- ')).map((l) => l.slice(0, 90));
    expect(starts.filter((l, i) => starts.indexOf(l) !== i)).toEqual([]);
  });
});

describe('projet', () => {
  it('les volets du menu d’un projet ne sont pas nommés « onglet »', () => {
    expect(everything).not.toMatch(/onglet « (Réunions|Actions|Risques|Recette|Cockpit|Marchés|Budget|Temps passés|Fiche projet|Étapes et jalons) »/);
  });
  it('restaurer un élément d’un projet archivé : les deux gestes, dans l’ordre', () => {
    expect(restoreBlockedReason({ status: 'archived' })).toBe('Ce projet est archivé : sortez-le des archives, puis rouvrez-le pour restaurer cet élément.');
  });
  it('livrable attendu : « pas encore terminé »', () => {
    expect(shown('features/projects/ExpectedDocuments.tsx')).toContain('un élément existe, pas encore terminé');
  });
  it('clôture refusée : l’exception justifiée est dite quand la méthode la permet, sinon non', () => {
    expect(closure.phasesFirstNote({ derogable: true })).toBe(`${closure.PHASES_FIRST_NOTE} Sinon, clôturez avec une exception justifiée.`);
    expect(closure.phasesFirstNote({ derogable: false })).toBe(closure.PHASES_FIRST_NOTE);
  });
  it('personnes : la fiche garde le nom et la capacité ; les jours de travail se notent ailleurs, dit où', () => {
    expect(PEOPLE_INTRO).toContain('Ses jours de travail se notent dans Paramètres, « Mes jours de travail ».');
    expect(PEOPLE_INTRO).not.toMatch(/ne contient que son nom/);
  });
  it('parties prenantes absentes : l’onglet et le bloc existent sous ces noms', () => {
    expect(shown('features/stakeholders/StakeholdersTab.tsx')).toMatch(/onglet « Types d’éléments » : dépliez « Ajouts prêts à l’emploi et réglages des modules », puis allez au bloc « Parties prenantes »/);
    expect(Object.entries(SOURCES).some(([p, s]) => !p.includes('stakeholders/StakeholdersTab') && s.includes('Ajouts prêts à l’emploi et réglages des modules'))).toBe(true);
  });
  it('conservation : « Ouvrir pour exporter » mène à la carte de l’archive du projet', () => {
    expect(source('features/retention/RetentionPage.tsx')).toMatch(/tab: 'sheet', anchor: PROJECT_ARCHIVE_ANCHOR/);
    expect(source('features/backup/ProjectDossierExport.tsx')).toMatch(/data-anchor=\{PROJECT_ARCHIVE_ANCHOR\}/);
    expect(source('features/backup/index.tsx')).toMatch(/opening=\{ctx\.project\.opening\}/);
  });
});

describe('historique', () => {
  const event = (over: Partial<HistoryEvent>): HistoryEvent => ({ id: 'e', seq: 1, at: '2026-12-01T10:00:00.000Z', projectId: 'p', entityKind: 'item', entityId: 'x', action: 'created', actor: { kind: 'human', id: 'u', name: 'Paul' }, changes: [], data: {}, ...over }) as unknown as HistoryEvent;
  it('aucun genre d’événement ne s’affiche par son code', () => {
    const method = { name: 'Simple', version: '1', definition: simpleMethod } as unknown as MethodVersionRecord;
    const raw = HISTORY_KINDS.filter((k) => k !== 'item' && k !== 'link' && describeProjectEvent(event({ entityKind: k }), method, new Map()).subject === k);
    expect(raw).toEqual([]);
  });
  it('un jalon ou une clôture par exception est montré comme une exception ; une décision ordinaire, non', () => {
    const method = { name: 'Simple', version: '1', definition: simpleMethod } as unknown as MethodVersionRecord;
    const row = (action: string, kind: string) =>
      renderToStaticMarkup(createElement(HistoryEventsTable, { events: [event({ entityKind: 'project', action, data: { kind, summary: 'Ce qui a été décidé' } })], method, byId: new Map(), projectName: new Map(), projectId: 'p' }));
    for (const action of ['milestone_decided', 'closed']) {
      expect(row(action, 'derogation')).toMatch(/row-derogation.*<td>exception justifiée<\/td><td>Ce qui a été décidé/);
      expect(row(action, 'approved')).not.toMatch(/row-derogation|exception justifiée/);
    }
  });
  it('aucune exception : une copie partielle ne parle que de votre périmètre', () => {
    expect(noDerogation(false)).toBe('Aucune exception justifiée dans ce projet.');
    expect(noDerogation(true)).toBe('Aucune exception justifiée visible dans votre périmètre.');
    expect(source('features/projects/ProjectHistory.tsx')).toMatch(/noDerogation\(copy\)/);
  });
  it('un champ écrit avec la même valeur avant et après n’est pas montré comme un changement', () => {
    const ev = { entityKind: 'workcal_team', changes: [{ field: 'rhythm', before: null, after: null }, { field: 'alsaceMoselle', before: false, after: true }] } as unknown as AuditEvent;
    expect(journal.shownChanges(ev).map((c) => journal.changeLabel(ev, c.field, null))).toEqual(['Jours fériés d’Alsace-Moselle']);
  });
  it('les anciens événements, écrits en code, se lisent aussi', () => {
    const ev = { entityKind: 'workcal_team', changes: [] } as unknown as AuditEvent;
    expect(journal.changeValue(ev, 'rhythm', '{"weeks":[[{"day":1,"part":"day"},{"day":5,"part":"am"}]],"anchor":null}', null)).toBe('lundi, vendredi (matin)');
  });
});

describe('annonce « Annuler » après un effacement définitif', () => {
  const one = (id: number, about?: string[]): toast.Toast => ({ id, tone: 'success', title: 'x', ...(about ? { about } : {}) });
  it('elle part quand tous ses éléments sont effacés ; les autres restent', () => {
    const left = toast.withoutErased([one(1, ['a']), one(2, ['a', 'b']), one(3)], new Set(['a']));
    expect(left.map((t) => t.id)).toEqual([2, 3]);
  });
  it('supprimer depuis la fiche nomme l’élément que « Annuler » rendrait', () => {
    expect(source('features/projects/ItemEditor.tsx')).toMatch(/est dans la corbeille \(\$\{deleted\.ref\}\)`, \{\s*about: \[item\.id\],/);
  });
  it('vider la corbeille retire ces annonces', () => {
    expect(source('features/trash/TrashPanel.tsx')).toMatch(/call\('trash\.purge'[\s\S]{0,160}dropToastsAbout/);
  });
});

describe('dossier et partage', () => {
  const project: FolderProject = { folder: '/d', projectId: 'p', projectName: 'École', mine: false, begun: false, holder: null, here: 'present', opens: false, opensFromBefore: false, keyChanged: false, proofs: { password: true, recovery: false }, keyProblem: null };
  const html = (over: Partial<FolderProject>, keepWithout?: string) =>
    renderToStaticMarkup(createElement(OpenFolderDialog, { initial: { ...project, ...over }, onClose: () => undefined, onOpenProject: () => undefined, ...(keepWithout ? { keepWithout } : {}) }));
  it('sans mot de passe ni feuille : la fenêtre dit quel bouton de la carte garde le projet', () => {
    expect(html({}, 'Reprendre sans le dossier…')).toContain('cliquez « Reprendre sans le dossier… » dans la carte « Dossier du projet »');
    expect(html({ opens: true }, 'Reprendre sans le dossier…')).not.toContain('Reprendre sans le dossier');
    expect(html({})).not.toContain('Dossier du projet »');
  });
  it('dossier partagé choisi : sa liste, « injoignable » et « Actualiser » sont dans la page, pas dans « Autres gestes »', () => {
    const page = source('features/sharing/SharingPage.tsx');
    expect(page).toMatch(/const listShown = folderSet \|\|/);
    expect(page.indexOf('{listShown && openPanel}')).toBeLessThan(page.indexOf('data-sharing-more'));
  });
  it('don sans fichier : reprendre la main, puis donner de nouveau', () => {
    expect(shown('features/sharing/RelaysPanel.tsx')).toContain('Choisissez « Reprendre la main », puis donnez le projet de nouveau.');
  });
  it('coffre inutilisable : la page s’appelle « Protection et mots de passe »', () => {
    expect(refusalSentence('signing_unavailable')).toContain('Paramètres › Protection et mots de passe');
  });
  it('partager avec l’équipe et protéger la copie du dossier ont deux noms', () => {
    expect(shown('features/team/ProjectAccess.tsx')).toContain('Partager avec l’équipe…');
  });
  it('matrice des responsabilités : la raison est celle de l’état du projet', () => {
    const def = simpleMethod as MethodDefinition;
    const types = [{ typeKey: 'action' }] as never;
    const reason = (over: object) => raci.raciReadOnlyReason({ status: 'active', ...over } as never, def, { raci: null, types } as never);
    expect(reason({})).toBeNull();
    expect(reason({ status: 'closed' })).toMatch(/clôturé/);
    expect(reason({ teamRights: { owner: false, rights: {} } })).not.toMatch(/clôturé/);
  });
});
