/**
 * Application d'un fichier du projet dans l'espace du receveur (F1A, UC-42 partiel) : après une vérification complète, le
 * projet est reconstitué en **une transaction**, avec ses identifiants, ses lignes, son historique et les auteurs d'origine.
 * Rien n'est jamais écrasé (`INSERT` simples, jamais `OR REPLACE` ni reprise de conflit, sauf l'inscription des personnes
 * vues, qui ne modifie aucune ligne existante). Le fichier n'est qu'une source de lignes : aucun octet de document n'est
 * écrit, lu pour être joint ou supprimé.
 */
import { extendEventChain, lastEventSeq as lastSeqWritten } from '../../workspace/event-chain';
import type { ProjectFileApplied, ProjectFileState } from '../../../core/contracts/api/projectfile';
import type { Actor } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { plural } from '../../../core/domain/text';
import type { WorkspaceSession } from '../../workspace/session';
import type { BackendModule } from '../types';
import { fileError, type ReadFile } from './read';
import { refusal } from './service';
import { verifyProjectFile, type FolderSource, type Verified } from './verify';
import { PROJECT_FILE_PHRASES } from '../../../core/contracts/project-file';

export interface ApplyInput {
  session: WorkspaceSession;
  modules: readonly BackendModule[];
  /** Profil de l'installation du receveur : auteur de la trace de réception. */
  profile: Actor;
  path: string;
  read: ReadFile;
  /** Copie du dossier du projet (D-485). */
  folder?: FolderSource;
  /** Code de contrôle donné par l'aperçu. */
  expectedSha256: string;
  /** Signataire vu à l'aperçu (F1B) : un autre fichier reconnu mis à la place entre l'aperçu et la reprise est refusé. */
  expectedSigner: string;
  /**
   * Crochets internes de `projectfile.take` (F3), appelés **dans la transaction** : `afterReceived` après la trace de réception
   * (rend le numéro du dernier événement de trace, que `project_migrations.event_seq` prend à la place de la réception), et
   * `beforeIntegrity` avant le contrôle des clés étrangères. `projectfile.apply` n'en passe aucun : son comportement ne change pas.
   */
  hooks?: {
    /** Fichier entièrement vérifié, rien d'écrit encore : dernier moment pour préparer ce qui n'est pas dans la base. */
    beforeWrite?: (verified: Verified) => Promise<void>;
    afterReceived?: (ctx: { projectId: string; receivedSeq: number }) => number;
    beforeIntegrity?: (ctx: { projectId: string }) => void;
  };
}

/** Aides internes des essais (échec simulé) : jamais lues d'une variable d'environnement. */
export interface ApplyInternals {
  afterTable?: (name: string) => void;
}

const RECEIVED_SUMMARY = 'Fichier du projet repris dans cet Espace de travail.';

export async function applyProjectFile(input: ApplyInput, internals: ApplyInternals = {}): Promise<ProjectFileApplied> {
  const { session, modules, read } = input;
  // Le fichier remplacé entre l'aperçu et l'application est refusé (garde contre la substitution, pas contre un faux fichier).
  if (input.expectedSha256 !== read.bodySha256) throw fileError('altered');
  if (input.expectedSigner !== read.signer.fingerprint) throw fileError('offer_changed');
  const verified = await verifyProjectFile({ session, modules, profile: input.profile, path: input.path, read, folder: input.folder });
  const { inspection, header, body } = verified;
  if (inspection.blockers.length > 0) {
    const first = inspection.blockers[0]!;
    throw new PosError('CONFLICT', first.message, { reason: first.reason, blockers: inspection.blockers });
  }
  await input.hooks?.beforeWrite?.(verified);
  const P = header.project.id;
  let cleared = 0;
  let methodAdded = false;
  const received = { id: '' };

  try {
    session.tx(() => {
      const db = session.db;
      // Revérifié dans la transaction : un autre appel a pu s'intercaler depuis la vérification.
      if (db.get('SELECT 1 AS x FROM projects WHERE id = ?', P)) throw refusal('VALIDATION', 'already_present', PROJECT_FILE_PHRASES.already_present);
      if (inspection.method.status === 'to-add') {
        session.methods.importDefinition(body.method);
        methodAdded = true;
      }
      db.exec('PRAGMA defer_foreign_keys = ON');
      const byName = new Map(body.tables.map((t) => [t.name, t]));
      // L'historique d'abord : les numéros locaux sont attribués dans l'ordre d'origine ; la trace de réception vient juste
      // après, puis les autres lignes. Les colonnes qui portent un numéro d'historique (migration de méthode) sont remappées.
      const events = byName.get('events')!;
      const eventSeq = new Map<string, number>();
      const insertInto = (name: string, row: (string | number | null)[], cols: string[]): number => {
        const sql = `INSERT INTO "${name}" (${cols.map((c) => `"${c}"`).join(', ')}) VALUES (${cols.map(() => '?').join(', ')})`;
        return db.run(sql, ...row).lastInsertRowid;
      };
      const corr = events.columns.indexOf('correlation_id');
      let lastEventSeq = 0;
      const chainFrom = lastSeqWritten(db);
      for (const row of events.rows) {
        lastEventSeq = insertInto('events', row, events.columns);
        if (typeof row[corr] === 'string' && !eventSeq.has(row[corr] as string)) eventSeq.set(row[corr] as string, lastEventSeq);
      }
      // Lignes reprises chaînées dans l'ordre de leurs numéros locaux, avant la trace de réception (D-397).
      extendEventChain(db, chainFrom);
      internals.afterTable?.('events');
      // Une seule trace de réception, au nom du receveur : texte fixe et nombres seulement, aucun nom saisi.
      const receivedAt = session.record({
        projectId: P,
        entityKind: 'project_file',
        entityId: P,
        action: 'received',
        data: {
          summary: RECEIVED_SUMMARY,
          bodySha256: read.bodySha256,
          originWorkspaceId: header.origin.workspaceId,
          authorId: header.createdBy.id,
          events: header.history.events,
          counts: header.counts,
          head: header.history.head,
        },
      });
      received.id = receivedAt.id;
      const traceSeq = input.hooks?.afterReceived?.({ projectId: P, receivedSeq: receivedAt.seq }) ?? receivedAt.seq;
      for (const t of body.tables) {
        if (t.name === 'events') continue;
        const tpl = t.name === 'document_details' ? t.columns.indexOf('template_id') : t.name === 'document_versions' ? t.columns.indexOf('template_version_id') : -1;
        const tplTable = t.name === 'document_details' ? 'document_templates' : 'document_template_versions';
        const seqCol = t.name === 'project_migrations' ? t.columns.indexOf('event_seq') : -1;
        const idCol = t.columns.indexOf('id');
        for (const row of t.rows) {
          const values = [...row];
          if (tpl >= 0 && typeof values[tpl] === 'string' && !db.get(`SELECT 1 AS x FROM "${tplTable}" WHERE id = ?`, values[tpl])) {
            values[tpl] = null;
            cleared += 1;
          }
          if (seqCol >= 0) {
            // La trace de réception ne compte pas comme une modification : sans événement d'origine après la migration, le
            // retour arrière reste possible, comme dans l'espace d'origine (UC-14).
            const own = eventSeq.get(String(values[idCol])) ?? 0;
            values[seqCol] = own > 0 && own >= lastEventSeq ? traceSeq : own;
          }
          insertInto(t.name, values, t.columns);
        }
        internals.afterTable?.(t.name);
      }
      // Les personnes vues : insertion si absente, jamais de mise à jour d'une ligne existante.
      const now = session.now();
      for (const a of inspection.authors) {
        if (a.id === '') continue;
        db.run('INSERT INTO actors (id, name, first_seen_at, last_seen_at) SELECT ?, ?, ?, ? WHERE NOT EXISTS (SELECT 1 FROM actors WHERE id = ?)', a.id, a.name, now, now, a.id);
      }
      input.hooks?.beforeIntegrity?.({ projectId: P });
      if (db.all('PRAGMA foreign_key_check').length > 0) throw new PosError('INTERNAL', 'Le projet repris contient une référence rompue : rien n’a été appliqué.');
    });
  } catch (e) {
    // Une contrainte de la base ou une erreur système : jamais recopiée (elle pourrait citer une valeur du fichier).
    if (PosError.is(e)) throw e;
    throw new PosError('INTERNAL', 'Le projet n’a pas pu être repris : rien n’a été modifié.');
  }

  const files: Record<ProjectFileState, number> = { found: 0, 'size-differs': 0, missing: 0, unreachable: 0 };
  for (const f of inspection.files) files[f.state] += 1;
  const warnings = [...inspection.warnings];
  if (cleared > 0) warnings.push(`${plural(cleared, 'lien vers un modèle de document a été vidé', 'liens vers un modèle de document ont été vidés')} : ${cleared > 1 ? 'ces modèles n’existent' : 'ce modèle n’existe'} pas dans cet Espace de travail.`);
  return {
    projectId: P,
    name: header.project.name,
    bodySha256: read.bodySha256,
    counts: header.counts,
    events: header.history.events,
    head: header.history.head,
    origin: header.origin,
    createdBy: header.createdBy,
    authors: inspection.authors,
    methodAdded,
    clearedTemplateLinks: cleared,
    files,
    notCarried: body.notCarried,
    warnings,
  };
}
