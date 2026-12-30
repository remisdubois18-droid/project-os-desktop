/**
 * Lecture du texte parlé d'une réunion pour le compte rendu (C1) : **lecture seule** des tables des enregistrements,
 * tolérante à l'absence des tables, sans jamais lire le texte pour l'empreinte (`text_sha256` seulement). Précédents :
 * `providers/service.ts` (lecture de `recording_transcripts`), `documents/service.ts` (`isShared`).
 */
import type { SessionCaptureTiming } from '../../../core/contracts/api/meetings';
import type { SpokenSegment } from '../../../core/meetings/spoken';
import { parseGaps } from '../../../core/recordings/collection-gaps';
import { parseJson } from '../../util/json';
import type { WorkspaceSession } from '../../workspace/session';

/** Borne du nombre de passages lus d'une transcription. */
export const SPOKEN_MAX_SEGMENTS = 20_000;

type Db = WorkspaceSession['db'];

/** Dernière transcription non supprimée d'un enregistrement de la réunion, sans son texte. */
export interface SpokenTranscript {
  recordingId: string;
  fileName: string;
  recordingCreatedAt: string;
  transcriptId: string;
  version: number;
  correctedFrom: number | null;
  characters: number;
  textSha256: string;
  segments: SpokenSegment[];
  /**
   * Mandat D-288, rd-4g : fin du dernier passage reçu d'une transcription **partielle** (moteur annulé ou arrêté) ; `null` ou
   * absent : complète (ou colonne absente, espace ancien).
   */
  partialUntilMs?: number | null;
}

export const hasTable = (db: Db, name: string) => !!db.get(`SELECT 1 AS x FROM sqlite_master WHERE type = 'table' AND name = ?`, name);

/** Borne de la longueur d'un nom d'intervenant repris au compte rendu (au-delà : passage gardé, sans intervenant). */
export const SPOKEN_SPEAKER_MAX_CHARS = 200;

/**
 * Passages d'une colonne JSON, contrôlés champ par champ ; un élément mal formé est écarté. Mandat D-288, r2-seance :
 * l'intervenant est gardé quand le passage le porte (nom non vide) ; sinon le passage n'a pas d'intervenant (jamais « inconnu »).
 */
export function parseSegments(raw: string): SpokenSegment[] {
  const list = parseJson<unknown>(raw, []);
  if (!Array.isArray(list)) return [];
  const out: SpokenSegment[] = [];
  for (const e of list.slice(0, SPOKEN_MAX_SEGMENTS)) {
    if (typeof e !== 'object' || e === null) continue;
    const { startMs, endMs, text, speaker } = e as Record<string, unknown>;
    if (typeof text !== 'string' || typeof startMs !== 'number' || typeof endMs !== 'number' || !Number.isFinite(startMs) || !Number.isFinite(endMs) || startMs < 0 || endMs < startMs) continue;
    const name = typeof speaker === 'string' ? speaker.trim() : '';
    out.push(name && name.length <= SPOKEN_SPEAKER_MAX_CHARS ? { startMs, endMs, text, speaker: name } : { startMs, endMs, text });
  }
  return out;
}

/**
 * Heure de début et intervalles de la capture du micro qui a produit l'enregistrement (lecture seule de
 * `recording_captures`) ; `null` : son ou transcription importés (aucune capture), table absente ou lecture en échec.
 */
export function readCaptureTiming(db: Db, recordingId: string): SessionCaptureTiming | null {
  try {
    if (!hasTable(db, 'recording_captures')) return null;
    const c = db.get<{ started_at: string; gaps: string | null }>('SELECT started_at, gaps FROM recording_captures WHERE recording_id = ? ORDER BY rowid LIMIT 1', recordingId);
    return c ? { startedAt: c.started_at, gaps: parseGaps(c.gaps) } : null;
  } catch {
    return null;
  }
}

/** Enregistrements réunis (`joined_ids`), dans l'ordre choisi ; un enregistrement sans texte est passé. Moins de deux : aucun n'est réuni. */
export function joinedOf(raw: string | null, transcripts: readonly SpokenTranscript[]): SpokenTranscript[] {
  const ids = raw ? parseJson<unknown>(raw, []) : [];
  if (!Array.isArray(ids)) return [];
  const out = [...new Set(ids)].flatMap((id) => transcripts.find((t) => t.recordingId === id) ?? []);
  return out.length > 1 ? out : [];
}

interface Row {
  rid: string;
  file_name: string;
  rec_at: string;
  id: string;
  version: number;
  corrected_from: number | null;
  partial_until_ms: number | null;
  characters: number;
  text_sha256: string;
  segments: string;
}

/**
 * Transcriptions des enregistrements **de cette réunion** (jamais d'une autre), une par enregistrement : la version la plus
 * récente non supprimée (`withSegments` faux : passages non lus, pour les appels qui n'en ont pas besoin). Vide sans les tables, ou en cas d'erreur de lecture.
 */
export function readSpokenTranscripts(db: Db, meetingId: string, withSegments = true): SpokenTranscript[] {
  try {
    if (!hasTable(db, 'recordings') || !hasTable(db, 'recording_transcripts')) return [];
    // rd-4g : lecture tolérante de la colonne de la partielle (absente avant `recordings.0012_partial`).
    const partial = !!db.get(`SELECT 1 AS x FROM pragma_table_info('recording_transcripts') WHERE name = 'partial_until_ms'`);
    const rows = db.all<Row>(
      `SELECT r.id AS rid, r.file_name AS file_name, r.created_at AS rec_at, t.id AS id, t.version AS version, t.corrected_from AS corrected_from, ${partial ? 't.partial_until_ms' : 'NULL'} AS partial_until_ms,
              t.characters AS characters, t.text_sha256 AS text_sha256, ${withSegments ? 't.segments' : "'[]'"} AS segments
         FROM recordings r JOIN recording_transcripts t ON t.recording_id = r.id
        WHERE r.meeting_id = ? AND t.meeting_id = ? AND t.deleted_at IS NULL
        ORDER BY r.created_at, r.rowid, t.version`,
      meetingId,
      meetingId,
    );
    const latest = new Map<string, Row>();
    for (const r of rows) latest.set(r.rid, r);
    return [...latest.values()].map((r) => ({
      recordingId: r.rid,
      fileName: r.file_name,
      recordingCreatedAt: r.rec_at,
      transcriptId: r.id,
      version: Number(r.version),
      correctedFrom: r.corrected_from === null ? null : Number(r.corrected_from),
      partialUntilMs: r.partial_until_ms === null || r.partial_until_ms === undefined ? null : Number(r.partial_until_ms),
      characters: Number(r.characters),
      textSha256: r.text_sha256,
      segments: parseSegments(r.segments),
    }));
  } catch {
    return [];
  }
}
