/** BAO-13 — catalogue des quatre modèles de livrables, via l'API réelle : bibliothèque, ajout, génération sans valeur inventée. */
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import type { BackendApp } from '../../src/backend/app/backend-app';
import { readPart } from '../fixtures/documents/docx-builder';
import { NOTE_METHOD_KEY, noteMethod } from '../fixtures/documents/method';
import { testEnv, type TestEnv } from '../helpers/backend';

let env: TestEnv;
let app: BackendApp;
let projectId: string;

beforeEach(async () => {
  env = testEnv();
  app = env.makeApp();
  await app.call('workspace.create', { directory: join(env.workspacesDir, 'ws'), name: 'WS' });
  await app.call('methods.importDefinition', { definition: noteMethod() });
  projectId = (await app.call('projects.create', { name: 'Refonte intranet', code: 'PRJ', methodKey: NOTE_METHOD_KEY, fields: { objectif: 'Moderniser l’intranet' } })).id;
});
afterEach(() => env.cleanup());

const NOUVEAUX = ['generique.note_cadrage', 'generique.fiche_projet', 'generique.pv_recette', 'generique.bilan_projet'];

describe('BAO-13 R1 — catalogue', () => {
  it('trois modèles d’avant inchangés dans le même ordre, puis les quatre nouveaux (procès-verbal en version 3, bilan en version 2)', async () => {
    const lib = await app.call('documents.library');
    // MANDAT-AUTONOMIE Doc-B1 (D-288) : deux livrables ajoutés à la fin (passage de la coordination).
    // Mandat D-288, x-e (EXT-E3) : dossier d'exploitation ajouté à la fin (essai recalé, dit dans la note x-e).
    expect(lib.map((l) => l.key)).toEqual(['generique.note', 'generique.compte_rendu', 'generique.suivi', ...NOUVEAUX, 'generique.releve_decisions', 'generique.pv_mep', 'generique.dossier_exploitation']);
    expect(lib.slice(0, 3).map((l) => l.version)).toEqual([1, 1, 1]);
    expect(lib.slice(3).map((l) => l.version)).toEqual([1, 1, 3, 2, 1, 1, 1]);
    expect(lib[0]!.slots.map((x) => x.slot)).toEqual(['contenu', 'date', 'objet', 'projet', 'redacteur', 'reference', 'titre']);
    expect(lib.map((l) => l.name).join(' ')).not.toMatch(/expression/i);
  });
});

describe('BAO-13 R2-R6 — emplacements et intitulés attendus (écrits à la main)', () => {
  const ATTENDU: Record<string, { slots: string[]; lists: Record<string, string[]>; paragraphes: string[] }> = {
    'generique.note_cadrage': {
      slots: ['besoin', 'chef_projet', 'code', 'contexte', 'contraintes', 'criteres_reussite', 'date', 'decisions_attendues', 'enveloppe_budgetaire', 'exclusions', 'hypotheses', 'jalons', 'moyens', 'nom', 'objectifs', 'organisation', 'parties_prenantes', 'perimetre', 'risques'],
      lists: { risques: ['ref', 'statut', 'titre'] },
      paragraphes: ['Contexte', 'Besoin et objectifs', 'Périmètre', 'Parties prenantes', 'Contraintes et hypothèses', 'Risques initiaux', 'Jalons envisagés', 'Estimation des moyens', 'Organisation et décisions attendues', 'Critères de réussite'],
    },
    'generique.fiche_projet': {
      slots: ['actions', 'chef_projet', 'code', 'date', 'date_debut', 'date_fin', 'description_projet', 'enveloppe_budgetaire', 'etape_en_cours', 'methode', 'nom', 'objectifs'],
      lists: { actions: ['echeance', 'ref', 'responsable', 'statut', 'titre'] },
      paragraphes: ['Identité', 'Dates', 'Objectifs', 'Budget envisagé', 'Étape en cours', 'Prochaines actions'],
    },
    'generique.pv_recette': {
      slots: ['anomalies_campagne', 'date_decision', 'decision', 'nom', 'objet', 'participants', 'periode', 'reserves', 'reserves_campagne', 'signataires', 'verifications', 'version_recettee'],
      lists: { anomalies_campagne: ['ref', 'statut', 'titre'], reserves_campagne: ['ref', 'statut', 'titre'], verifications: ['ref', 'statut', 'titre'] },
      paragraphes: ['Vérifications', 'Anomalies', 'Réserves', 'Décision', 'Visas', 'Nom, fonction, date, visa : '],
    },
    'generique.bilan_projet': {
      slots: ['chef_projet', 'code', 'date', 'decisions', 'ecarts_couts', 'ecarts_delais', 'ecarts_perimetre', 'elements_ouverts', 'elements_termines', 'en_retard', 'enseignements', 'etape_actuelle', 'etapes', 'jalon_a_franchir', 'livre', 'nom', 'objectifs', 'ouverts', 'risques', 'suites', 'termines', 'totaux_du_budget'],
      lists: { decisions: ['ref', 'statut', 'titre'], elements_ouverts: ['echeance', 'ref', 'responsable', 'statut', 'titre'], elements_termines: ['echeance', 'ref', 'responsable', 'statut', 'titre'], etapes: ['etape', 'fin_prevue', 'jalon', 'statut', 'validee_le'], risques: ['ref', 'statut', 'titre'] },
      // Totaux du budget : un paragraphe seul, sans intitulé de section (vide pour un compte qui ne lit pas tout le budget).
      paragraphes: ['Rappel des objectifs', 'Étapes et jalons', 'Étape actuelle : ‹etape_actuelle›', 'Jalon à franchir : ‹jalon_a_franchir›', 'Ce qui a été livré', 'Éléments en retard : ‹en_retard›', 'Éléments terminés : ‹termines›', 'Éléments ouverts : ‹ouverts›', 'Écarts', '‹totaux_du_budget›', 'Décisions', 'Risques rencontrés', 'Enseignements', 'Suites à donner'],
    },
  };
  for (const key of NOUVEAUX) {
    it(`${key} : aperçu sans problème, emplacements et intitulés attendus`, async () => {
      const lib = await app.call('documents.library');
      const m = lib.find((l) => l.key === key)!;
      expect(m.slots.map((s) => s.slot)).toEqual(ATTENDU[key]!.slots);
      for (const s of m.slots) expect(s.slot).toMatch(/^[a-z_]+$/);
      for (const [list, cols] of Object.entries(ATTENDU[key]!.lists)) expect(m.slots.find((s) => s.slot === list)).toMatchObject({ kind: 'list', columns: cols });
      for (const p of ATTENDU[key]!.paragraphes) expect(m.paragraphs).toContain(p);
    });
  }
  it('le procès-verbal porte en texte d’aide les trois formulations, jamais préremplies', async () => {
    const m = (await app.call('documents.library')).find((l) => l.key === 'generique.pv_recette')!;
    expect(m.paragraphs.join('\n')).toContain('« prononcée », « prononcée avec réserves », « refusée »');
    expect(m.paragraphs).toContain('Décision : ‹decision›');
  });
});

/** La publication exige une correspondance par emplacement : tout est relié à une source sans valeur (rédacteur du document), sauf le nom. */
async function lierTout(templateId: string, versionId: string, slots: { slot: string; kind: string; columns?: string[] }[], avecNom: boolean, reliesA: Record<string, string> = {}) {
  const bindings = slots.map((s) =>
    s.kind === 'list'
      ? // Colonnes sans champ de même nom dans les actions (étapes du bilan v2) : reliées au titre.
        { slot: s.slot, kind: 'list', typeKey: 'action', label: 'Actions', filter: 'all', columns: s.columns!.map((c) => ({ column: c, source: c === 'ref' ? 'ref' : c === 'statut' ? 'state' : c === 'titre' || !['responsable', 'echeance'].includes(c) ? 'title' : `fields.${c}`, label: c })) }
      : s.slot in reliesA
        ? { slot: s.slot, kind: 'scalar', source: reliesA[s.slot]!, label: reliesA[s.slot]! }
        : s.slot === 'nom' && avecNom
        ? { slot: 'nom', kind: 'scalar', source: 'project.name', label: 'Projet — Nom' }
        : { slot: s.slot, kind: 'scalar', source: 'doc.fields.redacteur', label: 'Note — Rédacteur' },
  );
  await app.call('documents.associateTemplate', { templateId, methodKey: NOTE_METHOD_KEY, typeKey: 'note' });
  await app.call('documents.setBindings', { versionId, bindings: bindings as never });
  await app.call('documents.publishTemplateVersion', { versionId });
}

describe('BAO-13 R7 — ajout puis génération pour chacun des quatre modèles, sans valeur inventée', () => {
  for (const key of NOUVEAUX) {
    it(`${key} : addFromLibrary, association, correspondances partielles, génération`, async () => {
      const t = await app.call('documents.addFromLibrary', { libraryKey: key });
      const version = key === 'generique.pv_recette' ? 3 : key === 'generique.bilan_projet' ? 2 : 1;
      expect(t).toMatchObject({ origin: 'library', originRef: `${key} v${version}`, methodKey: null, draftVersion: 1 });
      const v = t.versions[0]!;
      await lierTout(t.id, v.id, v.slots as never, true);
      const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Livrable' });
      expect(g.version.version).toBe(1);
      const xml = readPart(g.version.absolutePath);
      expect(xml).toContain('Refonte intranet');
      expect(xml).not.toContain('{{');
      expect(xml).toMatch(/[\u200c\u200d]{24}À (?:compléter|rédiger) : /);
      expect(g.report.missing.length).toBeGreaterThan(0);
      // Aucune valeur inventée : l'objectif du projet n'est cité que si un emplacement lui est relié (aucun ici).
      expect(xml).not.toContain('Moderniser l’intranet');
    });
  }
  it('une valeur réelle reliée est rendue, à côté d’une valeur absente signalée comme telle', async () => {
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.note_cadrage' });
    const v = t.versions[0]!;
    await lierTout(t.id, v.id, v.slots as never, true, { objectifs: 'project.fields.objectif' });
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'Cadrage' });
    const xml = readPart(g.version.absolutePath);
    expect(xml).toMatch(/w:tag w:val="pos:objectifs"\/>.*?<w:t xml:space="preserve">Moderniser l’intranet</);
    expect(xml).toMatch(/w:tag w:val="pos:contexte"\/>.*?<w:t xml:space="preserve">[\u200c\u200d]{24}À compléter : /);
    const absents = g.report.missing.map((m) => m.slot);
    expect(absents).toContain('contexte');
    expect(absents).not.toContain('objectifs');
    expect(absents).not.toContain('nom');
  });
  it('note de cadrage : le périmètre porte un libellé neutre, sans « Inclus »', async () => {
    const m = (await app.call('documents.library')).find((l) => l.key === 'generique.note_cadrage')!;
    expect(m.paragraphs).toContain('Périmètre : ‹perimetre›');
    expect(m.paragraphs.join('\n')).not.toContain('Inclus');
  });
  it('procès-verbal : sans valeur saisie, la décision rend « À compléter : … », jamais une décision', async () => {
    const t = await app.call('documents.addFromLibrary', { libraryKey: 'generique.pv_recette' });
    const v = t.versions[0]!;
    await lierTout(t.id, v.id, v.slots as never, false);
    const g = await app.call('documents.generate', { projectId, templateId: t.id, title: 'PV' });
    const xml = readPart(g.version.absolutePath);
    expect(xml).toMatch(/w:tag w:val="pos:decision"\/>.*?<w:t xml:space="preserve">[\u200c\u200d]{24}À compléter : /);
    expect(g.report.missing.map((m) => m.slot)).toEqual(expect.arrayContaining(['decision', 'reserves', 'signataires', 'date_decision']));
    expect(xml).not.toMatch(/w:tag w:val="pos:decision"\/>.*?<w:t xml:space="preserve">(prononcée|refusée)/);
  });
});
