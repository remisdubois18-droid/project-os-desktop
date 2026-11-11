/**
 * SM-21 — aides d'essai : un espace qui porte les objets du Studio (versions publiées avec note, brouillon archivé, filiation,
 * documents attendus rattachés à des éléments, décisions de points) et ses **empreintes lues dans la base** (`summarize` de la
 * sauvegarde ne compte ni les brouillons archivés, ni les décisions de points, ni `items.method_element`). Fichier sans essai.
 */
import { createHash } from 'node:crypto';
import { join } from 'node:path';
import type { BackendApp } from '../../src/backend/app/backend-app';
import type { MethodDefinition } from '../../src/core/contracts/method';
import { phasesMethod } from '../../src/core/methods/builtin';
import type { TestEnv } from './backend';

type Souple = any; // eslint-disable-line @typescript-eslint/no-explicit-any

/** Mot de passe des archives `.posbackup` des essais. */
export const MOT_DE_PASSE = 'mot-de-passe-de-test';

const sha = (v: unknown): string => createHash('sha256').update(JSON.stringify(v)).digest('hex');

/** Méthode v2 d'essai : une étape « Cadrage » avec deux points, deux documents attendus rattachés, une étape sans point. */
export function methodeStudio(key = 'user.sm21_studio'): MethodDefinition {
  const d: Souple = structuredClone(phasesMethod);
  d.key = key;
  d.version = '1.0.0';
  d.name = 'Méthode d’essai SM-21';
  d.formatVersion = 2;
  d.phases = [
    {
      key: 'cadrage',
      label: 'Cadrage',
      exit: { id: 'sortie_cadrage', label: 'Validation du cadrage', derogable: true, checks: [] },
      points: [
        { id: 'pt_recette', label: 'Recette prononcée', level: 'required', derogable: true, checks: [] },
        { id: 'pt_info', label: 'Point d’information', level: 'info', checks: [] },
      ],
    },
    { key: 'realisation', label: 'Réalisation', exit: { id: 'sortie_real', label: 'Fin de réalisation', checks: [] } },
  ];
  d.closure = { id: 'fin_projet', derogable: true, checks: [] };
  d.deliverableCategories = [{ id: 'cat_pilotage', label: 'Pilotage' }];
  d.deliverables = [
    { id: 'doc_pv', label: 'Procès-verbal de recette', phase: 'cadrage', point: 'pt_recette', category: 'cat_pilotage', typeKey: 'livrable', obligation: 'required' },
    { id: 'doc_note', label: 'Note de cadrage', phase: 'cadrage', typeKey: 'livrable', obligation: 'required' },
  ];
  return d as MethodDefinition;
}

export interface EspaceStudio {
  directory: string;
  projectId: string;
  methodKey: string;
}

/** Fabrique l'espace : dossier `<nom>` sous les espaces de l'essai. */
export async function construireEspaceStudio(env: TestEnv, app: BackendApp, nom = 'studio'): Promise<EspaceStudio> {
  const directory = join(env.workspacesDir, nom);
  await app.call('workspace.create', { directory, name: 'Espace Studio' });
  const def = methodeStudio();
  await app.call('methods.importDefinition', { definition: def });
  // Version suivante publiée avec note de version, puis une copie (filiation) et un brouillon archivé.
  const suivante = await app.call('methods.createDraft', { from: { key: def.key, version: def.version } });
  await app.call('methods.publish', { key: def.key, version: suivante.version, releaseNote: 'Deuxième version d’essai' });
  const copie = await app.call('methods.createDraft', { from: { key: def.key, version: suivante.version }, key: 'user.sm21_copie', name: 'Copie d’essai' });
  await app.call('methods.publish', { key: 'user.sm21_copie', version: copie.version });
  const brouillon = await app.call('methods.createDraft', { from: { key: def.key, version: suivante.version } });
  await app.call('methods.archiveDraft', { key: def.key, version: brouillon.version, checksum: brouillon.checksum });
  await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: '1.6.0' } }); // un brouillon vivant, jamais archivé

  const projet = await app.call('projects.create', { name: 'Projet du Studio', methodKey: def.key, methodVersion: def.version } as never);
  const rev = async () => (await app.call('projects.get', { id: projet.id })).project.rev as number;
  const doc = async (methodElement: string, title: string, etat?: string) => {
    const it = (await app.call('items.create', { projectId: projet.id, typeKey: 'livrable', title, methodElement } as never)) as Souple;
    return etat ? ((await app.call('items.transition', { id: it.id, rev: it.rev, to: etat })) as Souple) : it;
  };
  await doc('doc_pv', 'Procès-verbal signé', 'valide');
  await doc('doc_note', 'Note de cadrage rédigée');
  await app.call('items.create', { projectId: projet.id, typeKey: 'action', title: 'Action libre' });
  await app.call('phases.decide', { projectId: projet.id, rev: await rev(), phaseKey: 'cadrage', pointKey: 'pt_recette', kind: 'approved' } as never);
  await app.call('phases.decide', { projectId: projet.id, rev: await rev(), phaseKey: 'cadrage', pointKey: 'pt_info', kind: 'approved' } as never).catch(() => undefined);
  return { directory, projectId: projet.id, methodKey: def.key };
}

export interface Empreintes {
  /** Nombre de lignes par table observée. */
  nombres: Record<string, number>;
  /** Empreinte du contenu de chaque table (lignes triées, colonnes nommées). */
  empreintes: Record<string, string>;
}

/** Tables observées : ce que la restauration doit rendre à l'identique (les dates d'ouverture et de session n'y sont pas). */
export const TABLES_OBSERVEES: Record<string, { sql: string }> = {
  method_versions: { sql: 'SELECT method_key, version, status, origin, name, checksum, definition, release_note, applies_to, method_uid, derived_from_key, derived_from_version FROM method_versions ORDER BY method_key, version' },
  method_draft_archive: { sql: 'SELECT id, method_key, version, origin, name, checksum, definition, method_uid, derived_from_key, derived_from_version, archived_by FROM method_draft_archive ORDER BY id' },
  items_documents: { sql: 'SELECT id, ref, type_key, title, state, method_element FROM items ORDER BY id' },
  milestone_decisions: { sql: 'SELECT id, project_id, phase_key, point_key, kind, comment FROM milestone_decisions ORDER BY id' },
  projects: { sql: 'SELECT id, name, method_key, method_version FROM projects ORDER BY id' },
};

/** Lit les nombres et les empreintes dans la base de la session ouverte de `app`. */
export function empreintesDe(app: BackendApp): Empreintes {
  const db = app.requireSession().db;
  const nombres: Record<string, number> = {};
  const empreintes: Record<string, string> = {};
  for (const [nom, { sql }] of Object.entries(TABLES_OBSERVEES)) {
    const lignes = db.all<Record<string, unknown>>(sql);
    nombres[nom] = lignes.length;
    empreintes[nom] = sha(lignes);
  }
  return { nombres, empreintes };
}
