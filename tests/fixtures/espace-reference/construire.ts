/**
 * SM-02 — fabrication de l'espace de référence « avant Studio » (étape 3). Utilise le code de la tête actuelle, avant
 * toute migration du Studio (la dernière migration du noyau est `core.0013` ; `core.0014` n'existe pas encore). Appelé par
 * `scripts/fixtures/espace-reference.mjs` (via l'essai `tests/integration/sm02-espace-reference.test.ts`, mode écriture) ;
 * ne modifie rien dans `src/`.
 *
 * Petit et sans donnée personnelle : un nom de compte fictif (« Référence »), des textes d'exemple, aucun document, aucune
 * pièce jointe. Ce que contient l'espace est décrit par `contenu.json` (écrit avec l'archive) : c'est ce contenu que l'essai
 * de restauration contrôle, jamais un identifiant ni une date (ils changent à chaque fabrication).
 */
import { join } from 'node:path';
import { checksumOf } from '../../../src/backend/util/hash';
import { testEnv } from '../../helpers/backend';
import type { MethodDefinition } from '../../../src/core/contracts/method';
import { phasesMethod, simpleMethod } from '../../../src/core/methods/builtin';
import { etapes_1_0_0 } from '../../../src/core/methods/library';

export const NOM_ARCHIVE = 'espace-avant-studio.zip';
export const NOM_CONTENU = 'contenu.json';
export const NOM_ESPACE = 'Espace de référence avant Studio';

export interface ContenuEspace {
  espace: string;
  /** Migrations appliquées dans l'archive, dans l'ordre : la preuve de « avant Studio » (aucune `core.0014` ni suivante). */
  migrations: string[];
  /** Comptes rendus par `backup.create`. */
  resume: Record<string, number>;
  projets: { nom: string; methode: string; version: string; elements: number; etapes: [string, string][] }[];
  methodes: { cle: string; version: string; statut: string; origine: string; empreinte: string }[];
}

export async function construireEspace(destination: string): Promise<ContenuEspace> {
  const env = testEnv();
  try {
    const app = env.makeApp({ defaultUserName: 'Référence' });
    await app.call('workspace.create', { directory: join(env.workspacesDir, 'ref'), name: NOM_ESPACE });
    await app.call('methods.importDefinition', { definition: etapes_1_0_0 });

    const simple = await app.call('projects.create', { name: 'Projet simple', methodKey: 'builtin.simple' });
    const a1 = await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Première action', fields: { priorite: 'haute' } });
    await app.call('items.create', { projectId: simple.id, typeKey: 'action', title: 'Deuxième action' });
    await app.call('items.create', { projectId: simple.id, typeKey: 'decision', title: 'Première décision' });
    await app.call('items.transition', { id: a1.id, rev: a1.rev, to: 'en_cours' });

    const phases = await app.call('projects.create', { name: 'Projet par étapes', methodKey: 'builtin.phases' });
    await app.call('items.create', { projectId: phases.id, typeKey: 'action', title: 'Action d’une étape' });
    const o = await app.call('phases.overview', { projectId: phases.id });
    const rev = (await app.call('projects.get', { id: phases.id })).project.rev;
    await app.call('phases.decide', { projectId: phases.id, rev, phaseKey: o.current!, kind: o.canApprove ? 'approved' : 'derogation', comment: 'Passage de l’espace de référence' });

    await app.call('projects.create', { name: 'Projet étapes contrôlées', methodKey: 'pret.etapes' });
    await app.call('projects.create', { name: 'Projet vierge', methodKey: 'builtin.blank' });

    // Une méthode d'espace publiée (copie de « Étapes » avec un autre nom) et un brouillon.
    const copie = await app.call('methods.createDraft', { from: { key: 'builtin.phases', version: phasesMethod.version } });
    const def = structuredClone(copie.definition) as MethodDefinition;
    def.name = 'Méthode d’espace de référence';
    await app.call('methods.updateDraft', { key: copie.key, version: copie.version, definition: def });
    await app.call('methods.publish', { key: copie.key, version: copie.version });
    await app.call('methods.createDraft', { from: { key: 'builtin.simple', version: simpleMethod.version } });

    const info = await app.call('backup.create', { destination });
    const projets = [];
    for (const p of (await app.call('projects.list', {})) as { id: string; name: string; methodKey: string; methodVersion: string }[]) {
      const items = await app.call('items.list', { projectId: p.id });
      const ov = await app.call('phases.overview', { projectId: p.id });
      projets.push({ nom: p.name, methode: p.methodKey, version: p.methodVersion, elements: items.length, etapes: ov.phases.map((x) => [x.key, x.status] as [string, string]) });
    }
    projets.sort((a, b) => a.nom.localeCompare(b.nom, 'fr'));
    const methodes = [];
    for (const m of await app.call('methods.list', {})) {
      const rec = await app.call('methods.get', { key: m.key, version: m.version });
      methodes.push({ cle: m.key, version: m.version, statut: m.status, origine: m.origin, empreinte: checksumOf(rec.definition) });
    }
    methodes.sort((a, b) => `${a.cle}@${a.version}`.localeCompare(`${b.cle}@${b.version}`));
    return { espace: NOM_ESPACE, migrations: info.migrations, resume: info.summary as unknown as Record<string, number>, projets, methodes };
  } finally {
    env.cleanup();
  }
}
