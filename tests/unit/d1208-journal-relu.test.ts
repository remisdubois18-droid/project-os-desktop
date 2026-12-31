/**
 * D-1208 : tout ce que l'application relit dans son Journal est rangé ici. Une relecture nouvelle fait échouer cet essai : dire alors si une fausse ligne y
 * changerait quelque chose, et, si oui, ranger son action dans `journal-lines.ts` avant de la compter.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { BY_ACTION, journalPlace } from '../../src/core/team/rights/journal-lines';

const RACINE = join(__dirname, '../../src/backend');
/** Relectures dont dépend un écran, une date ou un geste : sorte et actions, jamais laissées à une personne en Lecture. */
const JUGEES: Readonly<Record<string, { n: number; lit: readonly (readonly [string, string])[] }>> = {
  'modules/boards/look.ts': { n: 1, lit: [['item', 'transitioned'], ['item', 'updated'], ['item', 'migrated']] },
  'modules/core/decision-sources.ts': { n: 1, lit: [['project', 'reopened']] },
  'modules/core/expected-items.ts': { n: 1, lit: [['item', 'expected_created']] },
  'modules/core/items.ts': { n: 2, lit: [['item', 'transitioned'], ['item', 'updated']] },
  'modules/core/links.ts': { n: 3, lit: [['link', 'deleted'], ['link', 'created'], ['link', 'updated']] },
  'modules/core/phases.ts': { n: 2, lit: [['project', 'migrated'], ['project', 'updated']] },
  'modules/core/project-migration.ts': { n: 3, lit: [['project', 'migrated'], ['project', 'updated'], ['item', 'updated']] },
  'modules/docreviews/service.ts': { n: 1, lit: [['document_review', 'docReview.opened'], ['document_review', 'docReview.visaInscribed']] },
  'modules/documents/migrations.ts': { n: 2, lit: [['document', 'documents.imported'], ['autre', 'documents.version_imported']] },
  'modules/documents/service-reuse.ts': { n: 1, lit: [['document', 'documents.imported'], ['document', 'documents.version_imported']] },
  'modules/documents/service-versions.ts': { n: 4, lit: [['autre', 'documents.versions_seen'], ['autre', 'documents.version_imported'], ['autre', 'documents.imported']] },
  'modules/documents/service.ts': { n: 1, lit: [['item', 'expected_created']] },
  'modules/finance/earned-value.ts': { n: 1, lit: [['item', 'updated'], ['item', 'created'], ['item', 'transitioned']] },
  'modules/imports/service.ts': { n: 1, lit: [['link', 'updated']] },
  'modules/meetings/service-base.ts': { n: 1, lit: [['meeting', 'meetings.proposal_presented']] },
  'modules/meetings/service-minutes-input.ts': { n: 2, lit: [['item', 'transitioned'], ['item', 'created'], ['item', 'deleted'], ['item', 'restored']] },
  'modules/procurement/service.ts': { n: 1, lit: [['item', 'amount_agreed'], ['item', 'transitioned'], ['item', 'updated']] },
  'modules/projectcopy/deposit.ts': { n: 6, lit: [['project', 'purged']] },
  'modules/retention/service.ts': { n: 3, lit: [['project', 'closed']] },
  'modules/runsheets/service.ts': { n: 1, lit: [['runsheet', 'runsheet.moved']] },
  'modules/guests/service.ts': { n: 1, lit: [['item', 'guests.arrival_noted']] },
  'modules/sitelog/service.ts': { n: 1, lit: [['item', 'sitelog.notes_imported']] },
  'modules/visits/service.ts': { n: 1, lit: [['item', 'visits.notes_imported']] },
  'workspace/import-twins.ts': { n: 1, lit: [['item', 'deleted']] },
  'modules/backup/schedule.ts': { n: 1, lit: [['workspace', 'backup.created']] },
  'modules/backup/erased-copies.ts': { n: 1, lit: [['workspace', 'backup.created']] },
  'workspace/aside-events.ts': { n: 3, lit: [['project', 'purged'], ['item', 'created']] },
  'workspace/document-contents.ts': { n: 1, lit: [['autre', 'documents.imported']] },
  // Base abîmée (D-1403) : une fiche ou un projet perdu se refait d'après ses lignes ; les traces y sont écartées.
  'modules/backup/salvage/repair.ts': { n: 3, lit: [['item', 'created'], ['item', 'updated'], ['item', 'transitioned'], ['item', 'deleted'], ['item', 'restored'], ['project', 'created'], ['project', 'updated'], ['project', 'closed']] },
  'modules/backup/last-copies.ts': { n: 1, lit: [['autre', 'documents.imported'], ['autre', 'documents.version_imported']] },
};
/** Le reste, et pourquoi une fausse ligne n'y change rien. */
const SANS_EFFET: Readonly<Record<string, number>> = {
  // Affichage du Journal et de l'historique, export et contrôle de leur suite : la ligne s'y lit avec son auteur.
  'modules/backup/anonymize.ts': 1, 'modules/backup/archive.ts': 1, 'modules/backup/audit.ts': 8, 'modules/backup/export.ts': 1, 'modules/core/history.ts': 1,
  'modules/portfolio/service.ts': 2, 'util/shared-history.ts': 1, 'workspace/event-chain.ts': 9, 'workspace/integrity.ts': 1,
  // Nouvelles d'un élément suivi, « quelqu'un s'en est servi depuis » : un commentaire, permis en Lecture, y compte déjà.
  'modules/flows/undo.ts': 1, 'modules/myday/service.ts': 2,
  // Ordre de la page « Projets », d'après la même ligne que « Dernière activité » du portefeuille (D-1317) : un commentaire y compte déjà aussi.
  'modules/core/projects.ts': 1,
  // La création d'un élément par un automatisme se lit avec l'élément ; la suivre plus loin ne fait qu'éviter une répétition.
  'modules/flows/service.ts': 2,
  // Annuler un déplacement remet une date déjà écrite sur la ligne ; une réservation annulée avec sa réunion se propose, elle ne revient pas seule.
  'modules/bookings/service.ts': 2,
  // Textes écrits par l'assistant : la ligne se trouve par l'identifiant gardé sur cet ordinateur, pour marquer un document produit.
  'modules/providers/ai-texts.ts': 1,
  // Import défait, d'après des lignes propres à cet ordinateur.
  'modules/imports/service-base.ts': 1,
  // Avancement saisi depuis un import (D-1442) : une ligne de trop ne fait que l'annoncer, si l'élément en porte un.
  'modules/imports/added-since.ts': 1,
  // Accords, versions de méthode, fiches : lignes sans projet, qui ne voyagent pas.
  'modules/core/migrations.ts': 1, 'modules/extensions/service.ts': 1, 'modules/people/fiches.ts': 1,
  // Reprise d'un fichier de projet : la suite entière est comparée ou recopiée, sans croire une action.
  'modules/projectcopy/take-over.ts': 3, 'modules/projectfile/common-state.ts': 1, 'modules/projectfile/refresh.ts': 1, 'modules/projectfile/update.ts': 5, 'modules/projectfile/verify.ts': 2,
  // Échange de l'équipe lui-même, effacements, rangement des fichiers : la ligne sert de repère, pas de preuve.
  'modules/team/changes/arrange.ts': 3, 'modules/team/changes/arrival.ts': 1, 'modules/team/changes/capture.ts': 1, 'modules/team/changes/engine.ts': 1, 'modules/team/changes/same-view.ts': 1, 'modules/team/changes/set-aside.ts': 1,
  'modules/team/files/provenance.ts': 1, 'modules/team/rights/journal.ts': 1, 'modules/reports/migrations.ts': 1, 'modules/trash/files.ts': 1, 'modules/trash/purge-project.ts': 1, 'modules/trash/purge.ts': 1,
  'workspace/orphan-files.ts': 1, 'workspace/share-run.ts': 2,
};

describe('relectures du Journal', () => {
  it('chacune est rangée', () => {
    const lues = Object.fromEntries(
      readdirSync(RACINE, { recursive: true, encoding: 'utf8' })
        .filter((f) => f.endsWith('.ts'))
        .map((f) => [f.replaceAll('\\', '/'), readFileSync(join(RACINE, f), 'utf8').split('\n').filter((l) => /\b(FROM|JOIN) events\b/.test(l)).length] as const)
        .filter(([, n]) => n > 0),
    );
    expect(lues).toEqual({ ...SANS_EFFET, ...Object.fromEntries(Object.entries(JUGEES).map(([f, { n }]) => [f, n])) });
  });
  it('ce dont dépend l’application demande un droit', () => {
    const libres = Object.entries(JUGEES).flatMap(([f, { lit }]) => lit.filter(([kind, action]) => journalPlace(kind, action, 2) === 'trace').map((l) => `${f} ${l.join(' ')}`));
    expect(libres).toEqual([]);
  });
  it('une relecture qui ne dit pas la sorte de la ligne ne compte qu’une action jugée seule', () => {
    // La sorte est écrite par qui envoie : sans elle dans la recherche, une ligne d'une sorte inconnue, que personne ne juge, passerait pour une vraie.
    const sans = Object.keys(JUGEES).filter((f) => {
      const source = readFileSync(join(RACINE, f), 'utf8');
      return [...source.matchAll(/(`[^`]*`|'[^'\n]*'|"[^"\n]*")/g)].some(([sql]) => /\b(FROM|JOIN) events\b/.test(sql) && /\baction\b/.test(sql) && !/entity_kind/.test(sql));
    });
    // Le dépôt d'une copie cherche une ligne par son identifiant, et lit la sorte de celles qu'il compte.
    expect(sans.filter((f) => f !== 'modules/projectcopy/deposit.ts').sort()).toEqual(['modules/backup/last-copies.ts', 'modules/documents/service-versions.ts', 'workspace/document-contents.ts']);
    for (const action of ['documents.imported', 'documents.version_imported', 'documents.versions_seen']) expect(Object.hasOwn(BY_ACTION, action), action).toBe(true);
  });
});
