/**
 * Doc-B1 (mandat D-288, L2.3-b et L2.3-c) — génération réelle des deux nouveaux modèles neutres par l'API du produit :
 * ajout depuis la bibliothèque, association à la méthode fournie « Services et changements » 2.2.0, correspondances,
 * publication, génération dans un projet fictif, puis relecture du DOCX produit (partie `word/document.xml` relue dans le
 * paquet, et aperçu du produit).
 *
 * - Relevé de décisions : toutes les décisions du projet (choix de la session, à confirmer : filtre « tous »), décideur et
 *   date ; une décision sans décideur est signalée, jamais complétée ; une décision supprimée n'y est pas.
 * - Procès-verbal de mise en production : sans saisie, la décision go/no-go, sa date et les signataires sont rendus
 *   « [Valeur absente : …] », jamais une formulation choisie à la place d'une personne ; une valeur saisie par une
 *   personne dans le document est reprise telle quelle.
 * - Pannes : publication refusée tant que la décision n'est reliée à rien ; accès limité (compte en équipe qui ne lit pas
 *   les décisions) : génération du relevé refusée sans rien écrire, sans nommer la décision cachée.
 */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { AccessPermission } from '../../src/core/contracts/api/access';
import type { Binding } from '../../src/core/contracts/api/documents';
import { paragraphTexts } from '../../src/core/documents/wordml';
import { parseXml } from '../../src/core/documents/xml';
import { services_2_2_0 } from '../../src/core/methods/library/services-2.2.0';
import { readPart } from '../fixtures/documents/docx-builder';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

const col = (pairs: [string, string][]) => pairs.map(([column, source]) => ({ column, source, label: column }));
const LISTE_DECISIONS = {
  slot: 'decisions', kind: 'list', typeKey: 'decision', label: 'Décisions', filter: 'all',
  columns: [
    { column: 'ref', source: 'ref', label: 'Réf.' }, { column: 'titre', source: 'title', label: 'Titre' }, { column: 'decideur', source: 'fields.decideur', label: 'Décideur' },
    { column: 'date_decision', source: 'fields.date_decision', label: 'Date de décision' }, { column: 'statut', source: 'state', label: 'Statut' },
  ],
} as const;
const RELEVE_BINDINGS = [
  LISTE_DECISIONS,
  { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  { slot: 'code', kind: 'scalar', source: 'project.code', label: 'Projet — Code' },
  { slot: 'chef_projet', kind: 'scalar', source: 'project.fields.chef_projet', label: 'Projet — Chef de projet' },
  { slot: 'date', kind: 'scalar', source: 'generation.date', label: 'Date de génération' },
] as unknown as Binding[];
/** Procès-verbal : décision, date et signataires reliés à des champs du document, que la personne remplit (ou non). */
const PV_BINDINGS = [
  { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' },
  ...['objet', 'version_livree', 'fenetre', 'participants', 'retour_arriere', 'reserves'].map((slot) => ({ slot, kind: 'scalar', source: 'doc.fields.nature', label: 'Document — Nature du document' })),
  { slot: 'decision', kind: 'scalar', source: 'doc.fields.description', label: 'Document — Description' },
  { slot: 'date_decision', kind: 'scalar', source: 'doc.fields.echeance', label: 'Document — Échéance' },
  { slot: 'signataires', kind: 'scalar', source: 'doc.fields.redacteur', label: 'Document — Rédacteur' },
  { slot: 'mises_en_production', kind: 'list', typeKey: 'mise_en_production', label: 'Mises en production', filter: 'all', columns: col([['ref', 'ref'], ['titre', 'title'], ['changement', 'fields.changement'], ['debut', 'fields.debut'], ['fin', 'fields.fin'], ['statut', 'state']]) },
  { slot: 'reserves_suivies', kind: 'list', typeKey: 'risque', label: 'Risques', filter: 'open', columns: col([['ref', 'ref'], ['titre', 'title'], ['statut', 'state']]) },
] as unknown as Binding[];

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'Espace fictif' });
  await app.call('methods.importDefinition', { definition: services_2_2_0 });
  projectId = (await app.call('projects.create', { name: 'Messagerie fictive', code: 'SVC', methodKey: services_2_2_0.key, fields: { chef_projet: 'Camille Exemple' } })).id;
  const decision = async (title: string, fields: Record<string, string>, to?: string) => {
    const d = await app.call('items.create', { projectId, typeKey: 'decision', title, fields });
    if (to) await app.call('items.transition', { id: d.id, rev: d.rev, to, ...(to === 'abandonnee' ? { comment: 'Sans objet' } : {}) });
    return d;
  };
  await decision('Lancer le projet', { decideur: 'Alex Exemple', date_decision: '2026-10-01' }, 'prise');
  await decision('Choisir l’hébergement', { decideur: 'Dominique Exemple', date_decision: '2026-11-04' }, 'prise');
  await decision('Reporter la bascule', { decideur: 'Alex Exemple', date_decision: '2026-11-20' }, 'abandonnee');
  await decision('Arbitrer la formation', {});
  const supprimee = await decision('Décision retirée', { decideur: 'Alex Exemple', date_decision: '2026-11-21' });
  await app.call('items.delete', { id: supprimee.id, rev: supprimee.rev });
  const ch = await app.call('items.create', { projectId, typeKey: 'changement', title: 'Nouveau serveur de messagerie' });
  await app.call('items.create', { projectId, typeKey: 'mise_en_production', title: 'Bascule de la messagerie', fields: { changement: ch.id, debut: '2026-12-12', fin: '2026-12-13' } });
  await app.call('items.create', { projectId, typeKey: 'risque', title: 'Carnets d’adresses incomplets' });
});
afterEach(() => env.cleanup());

/** Ajout depuis la bibliothèque, association au type Document de la méthode, correspondances, publication. */
async function prepare(libraryKey: string, bindings: Binding[]) {
  const t = await app.call('documents.addFromLibrary', { libraryKey });
  expect(t).toMatchObject({ origin: 'library', originRef: `${libraryKey} v1`, methodKey: null, draftVersion: 1 });
  const v = t.versions[0]!;
  await app.call('documents.associateTemplate', { templateId: t.id, methodKey: services_2_2_0.key, typeKey: 'document' });
  await app.call('documents.setBindings', { versionId: v.id, bindings });
  return { templateId: t.id, versionId: v.id };
}

/** Texte de chaque paragraphe du DOCX produit, relu dans le paquet. */
const relire = (path: string) => paragraphTexts(parseXml(readPart(path)));

describe('Doc-B1 — relevé de décisions (L2.3-b), génération réelle', () => {
  it('toutes les décisions du projet avec décideur, date et statut ; décideur absent signalé ; décision supprimée absente', async () => {
    const { templateId, versionId } = await prepare('generique.releve_decisions', RELEVE_BINDINGS);
    await app.call('documents.publishTemplateVersion', { versionId });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Relevé de décisions' });
    expect(g.version.version).toBe(1);
    const lignes = relire(g.version.absolutePath);
    const texte = lignes.join('\n');
    expect(lignes).toContain('Relevé de décisions — Messagerie fictive');
    expect(lignes).toContain('Code : SVC');
    expect(lignes).toContain('Responsable : Camille Exemple');
    expect(lignes.filter((l) => /^Date du relevé : \d{2}\/\d{2}\/\d{4}$/.test(l))).toHaveLength(1);
    expect(texte).toMatch(/D-1\nLancer le projet\nAlex Exemple\n01\/10\/2026\nPrise/);
    expect(texte).toMatch(/D-2\nChoisir l’hébergement\nDominique Exemple\n04\/11\/2026\nPrise/);
    expect(texte).toMatch(/D-3\nReporter la bascule\nAlex Exemple\n20\/11\/2026\nAbandonnée/);
    expect(texte).toMatch(/D-4\nArbitrer la formation\n\[Valeur absente : D-4 — Décideur\]\n\[Valeur absente : D-4 — Date de décision\]\nÀ instruire/);
    expect(texte).not.toContain('Décision retirée');
    expect(texte).not.toContain('{{');
    expect(g.report.lists).toEqual(expect.arrayContaining([expect.objectContaining({ slot: 'decisions', rows: 4 })]));
    expect(g.report.missing.map((m) => `${m.slot}[${m.rowKey}].${m.column}`)).toEqual(['decisions[D-4].decideur', 'decisions[D-4].date_decision']);
    // Même texte vu par l'aperçu du produit.
    const apercu = (await app.call('documents.previewFile', { documentId: g.document.item.id })).paragraphs.join('\n');
    expect(apercu).toContain('Dominique Exemple');
    expect(apercu).toContain('[Valeur absente : D-4 — Décideur]');
  });

  it('accès limité : un compte qui ne lit pas les décisions ne génère pas le relevé, rien n’est écrit, rien n’est nommé', async () => {
    const { templateId, versionId } = await prepare('generique.releve_decisions', RELEVE_BINDINGS);
    await app.call('documents.publishTemplateVersion', { versionId });
    await app.call('items.create', { projectId, typeKey: 'decision', title: 'Décision CACHEE-B1', fields: { decideur: 'Personne Cachée' } });
    await app.call('access.enableTeam', { confirm: true });
    const WS = { kind: 'workspace' } as const;
    const readProject: AccessPermission = { grant: { kind: 'capability', method: 'projects.get' }, scope: WS };
    const type = (nature: 'read', typeKey: string): AccessPermission => ({ grant: { kind: 'nature', nature }, scope: { kind: 'type', typeKey } });
    const compte = async (name: string, permissions: AccessPermission[]) => {
      const acc = await app.call('access.createAccount', { name });
      const role = await app.call('access.createRole', { name: `Rôle ${name}`, permissions });
      await app.call('access.assign', { accountId: acc.id, roleId: role.id, scope: WS });
      return acc.id;
    };
    // Créer un document exige d'écrire dans le projet (comme `acces-regeneration`) ; seule la lecture des décisions diffère.
    const writeAll: AccessPermission = { grant: { kind: 'nature', nature: 'write' }, scope: WS };
    const sans = await compte('Lou', [readProject, type('read', 'document'), writeAll]);
    const avec = await compte('Sam', [readProject, type('read', 'document'), type('read', 'decision'), writeAll]);
    const n = () => app.requireSession().db.get<{ n: number }>('SELECT COUNT(*) AS n FROM document_versions')!.n;
    const avant = n();
    await app.call('access.selectAccount', { accountId: sans });
    const refus = await app.call('documents.generate', { projectId, templateId, title: 'Relevé de Lou' }).then(
      () => null,
      (e: { code: string; message: string; details?: unknown }) => e,
    );
    expect(refus).toMatchObject({ code: 'FORBIDDEN', details: { capability: 'documents.generate', reason: 'generation_unread' } });
    expect(refus!.message).not.toContain('CACHEE');
    expect(refus!.message).not.toMatch(/décision/i);
    expect(n()).toBe(avant);
    // Le même modèle, pour un compte qui lit les décisions : accepté, décision comprise.
    await app.call('access.selectAccount', { accountId: avec });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'Relevé de Sam' });
    expect(relire(g.version.absolutePath).join('\n')).toContain('Décision CACHEE-B1');
  });
});

describe('Doc-B1 — procès-verbal de mise en production (L2.3-c), génération réelle', () => {
  it('sans saisie : décision go/no-go, date et signataires signalés absents, jamais préremplis ; mises en production listées', async () => {
    const { templateId, versionId } = await prepare('generique.pv_mep', PV_BINDINGS);
    await app.call('documents.publishTemplateVersion', { versionId });
    const g = await app.call('documents.generate', { projectId, templateId, title: 'PV de mise en production' });
    const lignes = relire(g.version.absolutePath);
    const texte = lignes.join('\n');
    expect(lignes).toContain('Procès-verbal de mise en production — Messagerie fictive');
    expect(texte).toMatch(/MEP-1\nBascule de la messagerie\nCH-1 — Nouveau serveur de messagerie\n12\/12\/2026\n13\/12\/2026\nPlanifiée/);
    expect(texte).toMatch(/RQ-1\nCarnets d’adresses incomplets\n/);
    expect(lignes).toContain('Décision (go / no-go) : [Valeur absente : Document — Description]');
    expect(lignes).toContain('Date de la décision : [Valeur absente : Document — Échéance]');
    expect(lignes).toContain('Signataires : [Valeur absente : Document — Rédacteur]');
    expect(texte).toContain('Formulations possibles : « go », « go avec réserves », « no-go ».');
    expect(lignes.filter((l) => l.startsWith('Décision (go / no-go) : ') && !l.includes('[Valeur absente'))).toEqual([]);
    expect(g.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'date_decision', 'signataires']));
  });

  it('valeurs saisies par une personne dans le document : reprises telles quelles', async () => {
    const { templateId, versionId } = await prepare('generique.pv_mep', PV_BINDINGS);
    await app.call('documents.publishTemplateVersion', { versionId });
    const g = await app.call('documents.generate', {
      projectId, templateId, title: 'PV complété', fields: { description: 'Go avec réserves', echeance: '2026-12-11', redacteur: 'Alex Exemple' },
    });
    const lignes = relire(g.version.absolutePath);
    expect(lignes).toContain('Décision (go / no-go) : Go avec réserves');
    expect(lignes).toContain('Date de la décision : 11/12/2026');
    expect(lignes).toContain('Signataires : Alex Exemple');
    expect(g.report.missing.map((m) => m.slot)).not.toContain('decision');
  });

  it('panne : tant que la décision n’est reliée à rien, la publication est refusée (rien n’est rempli d’office)', async () => {
    const { versionId } = await prepare('generique.pv_mep', PV_BINDINGS.filter((b) => b.slot !== 'decision'));
    const refus = await app.call('documents.publishTemplateVersion', { versionId }).then(
      () => null,
      (e: { message: string }) => e,
    );
    expect(refus).not.toBeNull();
    expect(JSON.stringify(refus)).toContain('decision');
  });
});
