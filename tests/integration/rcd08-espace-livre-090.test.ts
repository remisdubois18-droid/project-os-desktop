/**
 * RCD-08 (audit du 21/12/2026) : mise à jour d'un espace RÉEL de la dernière version livrée (0.9.0), et non d'un petit espace
 * fabriqué avec le code actuel. L'archive `tests/fixtures/espaces-livres/0.9.0.posbackup` a été produite par le code du commit
 * bb119e7 (dernière révision en 0.9.0) : quatre projets de trois méthodes, actions dans tous les états, risques, liens,
 * budget, réunions, documents et versions, cartes, corbeille, projet archivé (détail : `0.9.0.json`, script de fabrication
 * `fabriquer-0.9.0.ts.txt`). Sauvegarde chiffrée, espace protégé par mot de passe (valeurs d'essai).
 *
 * L'essai, sur un poste neuf : restaure l'archive, lit TOUTES les tables dans le fichier de base avant toute ouverture,
 * ouvre l'espace avec le code actuel (mise à jour), puis relit tout. Chaque ligne d'avant doit se retrouver à l'identique
 * sur ses colonnes d'avant, dans chaque table d'avant ; les seules différences admises sont listées et expliquées
 * (`ADMIS`). La copie de sécurité « avant-migration » est faite et contient l'espace d'avant.
 *
 * À chaque installateur remis, ajouter l'espace de cette version (même script, adapté) et son essai.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';
import { CONTENTS_KEY_META } from '../../src/backend/workspace/contents-key';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { BACKEND_MODULES } from '../../src/backend/modules/registry';
import { DOCUMENT_USES } from '../../src/backend/workspace/document-contents';
import { workspacePaths } from '../../src/backend/workspace/layout';
import { PENDING_WRITES_KEY_META } from '../../src/backend/workspace/pending-writes-key';
import { AUTO_BACKUP_DIR } from '../../src/core/backup/format';
import { openWorkspaceDbWithPassword, testEnv, type TestEnv } from '../helpers/backend';

const DOSSIER = join(__dirname, '..', 'fixtures', 'espaces-livres');
const ARCHIVE = join(DOSSIER, '0.9.0.posbackup');
interface Description { version: string; commit: string; espace: string; motDePasseEspace: string; motDePasseSauvegarde: string; migrations: string[]; tables: Record<string, number> }
const description = JSON.parse(readFileSync(join(DOSSIER, '0.9.0.json'), 'utf8')) as Description;

type Ligne = Record<string, unknown>;
interface Base { colonnes: Record<string, string[]>; lignes: Record<string, Ligne[]> }

let env: TestEnv;
beforeEach(() => {
  env = testEnv();
});
afterEach(() => env.cleanup());

function lireTout(directory: string): Base {
  const db = openWorkspaceDbWithPassword(directory, description.motDePasseEspace, { readOnly: true });
  try {
    const tables = db.all<{ name: string }>("SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite_%' ORDER BY name").map((t) => t.name);
    const base: Base = { colonnes: {}, lignes: {} };
    for (const t of tables) {
      base.colonnes[t] = db.all<{ name: string }>(`SELECT name FROM pragma_table_info('${t.replace(/'/g, "''")}')`).map((c) => c.name);
      base.lignes[t] = db.all<Ligne>(`SELECT * FROM "${t.replace(/"/g, '""')}"`);
    }
    return base;
  } finally {
    db.close();
  }
}

/** Lignes projetées sur des colonnes, en texte trié : comparaison sans dépendre de l'ordre de lecture. */
const projeter = (lignes: Ligne[], colonnes: string[]) =>
  lignes.map((l) => JSON.stringify(colonnes.map((c) => (Buffer.isBuffer(l[c]) ? `octets:${(l[c] as Buffer).toString('base64')}` : l[c])))).sort();

/**
 * Colonnes retirées par des migrations postérieures à 0.9.0 (V1 sans comptes, D-313 et D-428 : identifiants de compte
 * écrits sans être lus ; leurs noms d'auteur restent dans d'autres colonnes). Toute autre colonne disparue fait échouer.
 */
const COLONNES_RETIREES: Record<string, string[]> = {
  people: ['account_id'],
  provider_answers: ['account_id'],
  provider_data_consents: ['account_id'],
  provider_data_settings: ['set_by_account_id'],
  provider_fills: ['account_id'],
  provider_formula_runs: ['account_id'],
  provider_runs: ['account_id'],
  recording_transcripts: ['created_by_account_id'],
  recordings: ['created_by_account_id'],
  timesheets_visas: ['created_by_account_id'],
};
/** Tables du mode équipe retirées par `ui.0005` (RCD-11). Dans l'espace livré, elles ne portent aucune saisie. */
const TABLES_RETIREES = ['ui_meta', 'ui_station_preferences', 'ui_team_templates'];
/**
 * Tables dont l'ouverture AJOUTE des lignes (jamais n'en retire ni n'en change) : migrations appliquées, journal des
 * événements (ouverture et mise à jour tracées), compte du poste qui ouvre, méthodes fournies parues depuis 0.9.0, clé du carnet des
 * écritures en attente (D-499), clé du magasin des contenus (D-500).
 */
const AJOUTS_ADMIS = new Set(['_migrations', 'events', 'actors', 'method_versions', 'workspace_meta']);

/** Multiensemble : chaque ligne d'avant compte autant de fois après. */
function manquantes(avant: string[], apres: string[]): string[] {
  const reste = new Map<string, number>();
  for (const x of apres) reste.set(x, (reste.get(x) ?? 0) + 1);
  return avant.filter((x) => {
    const n = reste.get(x) ?? 0;
    if (n === 0) return true;
    reste.set(x, n - 1);
    return false;
  });
}

const poste = (nom: string) => env.makeApp({ settingsDir: join(env.root, `poste-${nom}`), defaultWorkspacesDir: join(env.root, 'espaces'), defaultUserName: 'Poste de recette' });

describe('RCD-08 — espace réel de la version 0.9.0 mis à jour par la version courante', () => {
  it('aucune ligne perdue ni changée dans aucune table ; seuls des ajouts expliqués ; copie de sécurité d’avant faite', { timeout: 120_000 }, async () => {
    const app = poste('recette');
    const directory = join(env.root, 'espace-090');
    await app.call('backup.restore', { path: ARCHIVE, directory, password: description.motDePasseSauvegarde });
    const avant = lireTout(directory);
    // Garde contre un essai vide : c'est bien l'espace livré décrit, peuplé, aux migrations de 0.9.0.
    expect(Object.fromEntries(Object.entries(avant.lignes).map(([t, l]) => [t, l.length]))).toEqual(description.tables);
    expect(avant.lignes._migrations!.map((m) => m.id)).toEqual(description.migrations);
    expect(avant.lignes.items!.length).toBeGreaterThan(40);
    expect(avant.lignes.document_versions!.length).toBeGreaterThan(0);

    const ouvert = await app.call('workspace.open', { directory, password: description.motDePasseEspace });
    expect(ouvert.name).toBe(description.espace);
    // Copie de sécurité faite AVANT la mise à jour (chiffrée avec la clé de l'espace, tenue par ce poste tant que l'espace est
    // ouvert) : restaurée ailleurs, elle doit rendre l'espace d'avant (retour arrière).
    const auto = readdirSync(join(directory, AUTO_BACKUP_DIR)).filter((f) => f.startsWith('avant-migration-'));
    expect(auto).toHaveLength(1);
    const retour = join(env.root, 'retour-arriere');
    await app.call('backup.restore', { path: join(directory, AUTO_BACKUP_DIR, auto[0]!), directory: retour });
    app.dispose();
    const apres = lireTout(directory);

    // Toutes les migrations de la version courante sont appliquées.
    const attendu = BACKEND_MODULES.flatMap((m) => m.migrations.map((x) => x.id));
    expect(apres.lignes._migrations!.map((m) => String(m.id)).sort()).toEqual([...attendu].sort());

    expect(Object.keys(avant.lignes).filter((t) => !apres.lignes[t]).sort()).toEqual(TABLES_RETIREES);
    expect(avant.lignes.ui_team_templates).toEqual([]);
    expect(avant.lignes.ui_station_preferences).toEqual([]);
    expect(avant.lignes.ui_meta!.map((r) => r.key)).toEqual(['installed_at']);

    const colonnesRetirees: Record<string, string[]> = {};
    for (const t of Object.keys(avant.lignes)) {
      if (TABLES_RETIREES.includes(t)) continue;
      expect(apres.lignes[t], `table ${t} disparue`).toBeDefined();
      const gardees = avant.colonnes[t]!.filter((c) => apres.colonnes[t]!.includes(c));
      const retirees = avant.colonnes[t]!.filter((c) => !apres.colonnes[t]!.includes(c));
      if (retirees.length) colonnesRetirees[t] = retirees;
      // Chaque ligne d'avant se retrouve à l'identique sur ses colonnes d'avant (même nombre de fois).
      expect(manquantes(projeter(avant.lignes[t]!, gardees), projeter(apres.lignes[t]!, gardees)), `lignes de ${t} perdues ou changées`).toEqual([]);
      if (!AJOUTS_ADMIS.has(t)) expect(apres.lignes[t]!.length, `lignes ajoutées dans ${t}`).toBe(avant.lignes[t]!.length);
    }
    expect(colonnesRetirees).toEqual(COLONNES_RETIREES);
    // Ajouts admis, chacun borné : le compte du poste seul ; les clés du carnet et du magasin seules ; des méthodes fournies seulement.
    // D-500 : la table des contenus dit exactement ce que disent les colonnes des pièces jointes, des versions et des modèles, et, pour un
    // fichier d'origine, l'événement de son import.
    const cites = ([['card_files', 'cardfile'], ['meeting_attachments', 'meetingfile'], ['document_versions', DOCUMENT_USES.version], ['document_template_versions', DOCUMENT_USES.template]] as const).flatMap(([t, use]) => apres.lignes[t]!.map((r) => [r.sha256, use, r.id, r.size].join(' ')));
    expect(cites.length).toBeGreaterThan(avant.lignes.document_versions!.length);
    const versions = new Set(apres.lignes.document_versions!.map((r) => r.id));
    for (const { action, data } of apres.lignes.events!) {
      if (action !== 'documents.imported' && action !== 'documents.version_imported') continue;
      const { original } = JSON.parse(String(data)) as { original?: { sha256: string; versionId: string; size: number } };
      if (original && versions.has(original.versionId)) cites.push([original.sha256, DOCUMENT_USES.original, original.versionId, original.size].join(' '));
    }
    expect(apres.lignes.stored_contents!.map((r) => [r.sha256, r.use, r.owner_id, r.size].join(' ')).sort()).toEqual(cites.sort());
    expect(apres.lignes.actors!.length).toBe(avant.lignes.actors!.length + 1);
    const reglagesDAvant = new Set(avant.lignes.workspace_meta!.map((r) => r.key));
    expect(apres.lignes.workspace_meta!.map((r) => r.key).filter((k) => !reglagesDAvant.has(k))).toEqual(expect.arrayContaining([PENDING_WRITES_KEY_META, CONTENTS_KEY_META]));
    expect(apres.lignes.workspace_meta!.length).toBe(avant.lignes.workspace_meta!.length + 2);
    const nouvellesMethodes = apres.lignes.method_versions!.filter((r) => !avant.lignes.method_versions!.some((a) => a.method_key === r.method_key && a.version === r.version));
    expect(nouvellesMethodes.every((r) => r.origin === 'builtin' || r.origin === 'library' || String(r.method_key).startsWith('builtin.')), JSON.stringify(nouvellesMethodes.map((r) => [r.method_key, r.version, r.origin]))).toBe(true);

    // Retour arrière : la copie de sécurité restaurée a les migrations et les lignes d'avant.
    const restaure = lireTout(retour);
    expect(restaure.lignes._migrations!.map((m) => m.id)).toEqual(description.migrations);
    for (const t of Object.keys(avant.lignes)) {
      if (t === 'events' || t === 'actors') continue; // la restauration elle-même est tracée, et ajoute le poste qui restaure
      expect(manquantes(projeter(avant.lignes[t]!, avant.colonnes[t]!), projeter(restaure.lignes[t]!, avant.colonnes[t]!)), `copie de sécurité : ${t}`).toEqual([]);
    }
    expect(existsSync(workspacePaths(retour).db)).toBe(true);
  });
});
