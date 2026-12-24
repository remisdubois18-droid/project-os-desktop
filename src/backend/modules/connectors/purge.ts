/**
 * Suppression définitive (D-326, D-379) dans les tables des connecteurs.
 *
 * - Élément effacé : ce que l'agenda ou l'outil garde de lui doit rester reconnu, sinon l'événement passe pour celui d'un autre projet et
 *   l'enregistrement revient comme nouveau. Le lien reste donc, vidé de son contenu : ni élément, ni titre, ni date, ni valeur.
 * - Projet effacé : ses liens partent tous (celui d'un jalon ne cite aucun élément), et ses clés du coffre sont notées dans la même
 *   transaction. Le coffre n'est touché qu'ensuite : un effacement annulé garde ses mots de passe.
 */
import type { SecretStore } from '../../app/secrets';
import { deleteRowsWhere, owned } from '../../util/purge-rows';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';
import type { PurgeOwned } from '../types';
import { linkKeyName } from './service-support';

/** Clés du coffre qu'une liaison peut avoir, par table. */
const SECRETS: Readonly<Record<string, (id: string) => string[]>> = {
  connector_connections: (id) => [`connectors/${id}`, linkKeyName(id), `connectors/tool-${id}`],
  connector_agenda_connections: (id) => [`connectors/agenda-${id}`],
  connector_channels: (id) => [`connectors/channel-${id}`],
  connector_mail_accounts: (id) => [`connectors/mail-${id}`, `connectors/mail-${id}-app`],
};

/** L'historique des synchronisations garde le titre et les valeurs de chaque ligne : celles d'un élément effacé partent. */
function forgetSyncRows(db: WorkspaceSession['db'], itemIds: readonly string[]): void {
  const erased = new Set(itemIds);
  for (const { id } of db.all<{ id: string }>('SELECT id FROM connector_syncs')) {
    const details = parseJson<{ rows?: { itemId?: string | null }[] }>(db.get<{ details: string | null }>('SELECT details FROM connector_syncs WHERE id = ?', id)?.details ?? null, {});
    const kept = details.rows?.filter((r) => !r.itemId || !erased.has(r.itemId));
    if (kept && kept.length < details.rows!.length) db.run('UPDATE connector_syncs SET details = ? WHERE id = ?', JSON.stringify({ ...details, rows: kept }), id);
  }
}

export function purgeConnectorItems(s: WorkspaceSession, itemIds: readonly string[]): PurgeOwned {
  const { db } = s;
  for (const id of itemIds) {
    // Événement écrit par Project OS : gardé pour pouvoir le retirer. Né dans l'agenda, il redevient un événement ordinaire.
    db.run("UPDATE connector_agenda_links SET item_id = NULL, base = NULL WHERE item_id = ? AND origin = 'project' AND event_id IS NOT NULL", id);
    // Enregistrement né dans l'outil : sa clé ne cite pas l'élément. Un fichier d'échange ou un agenda exporté, si : rien à garder.
    db.run("UPDATE connector_links SET item_id = NULL, base = '{}' WHERE item_id = ? AND instr(entry_key, item_id) = 0", id);
  }
  forgetSyncRows(db, itemIds);
  return owned(
    deleteRowsWhere(db, 'connector_links', 'item_id', itemIds),
    deleteRowsWhere(db, 'connector_writeback_sends', 'item_id', itemIds),
    deleteRowsWhere(db, 'connector_mail_sends', 'meeting_id', itemIds),
    deleteRowsWhere(db, 'connector_m365_sends', 'meeting_id', itemIds),
    deleteRowsWhere(db, 'connector_agenda_links', 'item_id', itemIds),
    deleteRowsWhere(db, 'connector_channel_sends', 'item_id', itemIds),
    deleteRowsWhere(db, 'connector_mail_files', 'document_id', itemIds),
  );
}

export function purgeConnectorProject(s: WorkspaceSession, projectId: string): number {
  const { db } = s;
  for (const [table, keys] of Object.entries(SECRETS)) {
    for (const { id } of db.all<{ id: string }>(`SELECT id FROM ${table} WHERE project_id = ?`, projectId)) {
      for (const key of keys(id)) db.run('INSERT OR IGNORE INTO connector_secrets_to_forget (secret_key) VALUES (?)', key);
    }
  }
  return (
    db.run('DELETE FROM connector_links WHERE connection_id IN (SELECT id FROM connector_connections WHERE project_id = ?)', projectId).changes +
    db.run('DELETE FROM connector_agenda_links WHERE connection_id IN (SELECT id FROM connector_agenda_connections WHERE project_id = ?)', projectId).changes
  );
}

/** Retire du coffre les clés notées. Coffre verrouillé ou illisible : elles restent notées, le prochain changement ou la prochaine ouverture reprend. */
function forgetSecrets(s: WorkspaceSession, secrets: SecretStore): void {
  // Aucun coffre en service : rien ne serait retiré, la clé reste notée pour quand il reviendra.
  if (!secrets.available()) return;
  const done: string[] = [];
  for (const { secret_key: key } of s.db.all<{ secret_key: string }>('SELECT secret_key FROM connector_secrets_to_forget')) {
    try {
      secrets.delete(key);
      done.push(key);
    } catch {
      // Reste notée.
    }
  }
  if (done.length > 0) s.tx(() => done.forEach((key) => s.db.run('DELETE FROM connector_secrets_to_forget WHERE secret_key = ?', key)));
}

export function keepForgettingSecrets(s: WorkspaceSession, secrets: SecretStore): void {
  const run = () => {
    try {
      if (!s.isClosed) forgetSecrets(s, secrets);
    } catch (e) {
      // Jamais un obstacle à l'ouverture ni à un geste déjà validé.
      console.error('[connectors] clés du coffre à retirer', e instanceof Error ? e.message : e);
    }
  };
  s.onChange(run);
  run();
}
