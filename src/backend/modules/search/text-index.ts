/**
 * Index plein texte de la recherche globale (audit du 2026-12-11, FUN-09 / US-038 ; architecture cible A4) : **en mémoire,
 * propre à la connexion**, jamais écrit dans l'espace.
 *
 * Pourquoi en mémoire : l'index ne contient que des textes déjà dans la base (dérivés, recalculables). Gardé hors du fichier de
 * l'espace, il n'ajoute ni table, ni migration, ni objet au schéma contrôlé par la sauvegarde et le fichier de projet, et ne
 * laisse aucun texte en clair à côté d'une base chiffrée (`PRAGMA temp_store = MEMORY` : même les pages temporaires restent en
 * mémoire). Il est reconstruit à la première recherche de chaque ouverture, par lots qui cèdent la main.
 *
 * Forme : base `temp` de la connexion.
 * - `search_docs` : une ligne par source cherchée (`IndexKind`) ;
 * - `search_fts` : FTS5 sans contenu, découpe en **trigrammes**, sur le texte **déjà plié** par `searchFold` (sans accents ni
 *   casse, « œ → oe », apostrophes droites) : un mot plié de trois signes ou plus est trouvé partout où `matchText` le trouverait
 *   (morceau de mot compris, « union » trouve « réunion ») ;
 * - `search_dirty` : sources à relire, tenue par des **déclencheurs temporaires** posés sur les tables lues (`sources.ts`) :
 *   toute écriture de cette connexion, quel que soit le module qui la fait (saisie, import, rejeu, corbeille), marque la source ;
 *   la recherche suivante relit les seules sources marquées. Une écriture faite par une autre connexion (`PRAGMA data_version`)
 *   fait tout relire.
 *
 * Pièces jointes des cartes et des réunions : nom du fichier et texte lu en tâche de fond (`attachment-text.ts`) ; tant que le texte
 * n'est pas lu, la pièce n'est trouvée que par son nom.
 *
 * L'index ne décide de rien : il rend des **candidats** (un sur-ensemble des lignes trouvées) ; le service relit chaque candidat
 * et applique la règle de mots de toujours (`matchText`), les états (corbeille, archives) et le filtre. Un mot de deux lettres ne
 * passe pas par l'index (un trigramme en exige trois) : il est vérifié sur les candidats des autres mots ; une requête faite
 * seulement de mots de deux lettres est lue comme avant, sans index. Index indisponible (FTS5 absent, erreur) : lecture directe,
 * jamais une erreur montrée.
 */
import type { MethodDefinition } from '../../../core/contracts/method';
import type { FieldValues } from '../../../core/contracts/entities';
import { findType, roleValue } from '../../../core/domain/method-model';
import { renderPlain } from '../../../core/domain/rich-text';
import { searchFold } from '../../../core/domain/search-text';
import { meetingTypeOf, resolveMeetingsConfig } from '../../../core/meetings/config';
import type { Db } from '../../db/sqlite';
import type { AttachmentRef, AttachmentTexts } from './attachment-text';
import { projectFoldersOf } from '../../workspace/project-folders';
import { fieldTexts, itemSkip, parseFields } from './field-text';
import type { SheetRow, StepRow } from '../../../core/runsheets/rows';
import { sheetTexts, supplierTexts, thingTexts, type FieldText, type SupplierRow, type ThingRow } from './shared-rows';
import { bookingTexts, formTexts, modelTexts, reminderTexts, surveyTexts } from './placed-rows';
import { SQL } from './sources';
import { spokenText } from './spoken-rows';

/** Familles de sources de l'index (une version de document est une source à part entière). */
export type IndexKind = 'project' | 'item' | 'comment' | 'case' | 'version' | 'cardfile' | 'meetingfile' | 'supplier' | 'thing' | 'runsheet' | 'spoken' | 'booking' | 'form' | 'reminder' | 'model' | 'survey';

/** « Projet » des sources de l'Espace de travail (fournisseurs, salles et matériel, modèles de projet, et ce qui n'a pas de projet ici). */
export const NO_PROJECT_ID = '';

/** Candidats d'une requête : par projet, identifiants des sources par famille. */
export type Candidates = Map<string, Map<IndexKind, string[]>>;

/** Nombre minimal de signes d'un mot pour passer par l'index (trigrammes). */
export const INDEX_WORD_MIN = 3;
/** Sources relues par lot ; la main est rendue entre deux lots. */
const BATCH = 500;

const yieldTurn = (): Promise<void> => new Promise((resolve) => setImmediate(resolve));

interface TriggerSpec {
  table: string;
  /** Instructions `INSERT OR IGNORE INTO search_dirty …` du corps, `R` remplacé par `NEW` ou `OLD`. */
  marks: string[];
  /** Colonnes dont la modification déclenche (UPDATE OF) ; toutes par défaut. */
  updateOf?: string[];
  /** Seuls événements suivis ; tous par défaut. */
  only?: readonly ('INSERT' | 'UPDATE' | 'DELETE')[];
}

const mark = (kind: IndexKind, idExpr: string): string => `INSERT OR IGNORE INTO search_dirty (kind, source_id) VALUES ('${kind}', ${idExpr});`;

/**
 * Déclencheurs posés sur les tables lues par la recherche. Chaque écriture marque la source dont le texte cherché peut changer :
 * la carte d'une note de réunion, les versions d'un document dont le titre change, les cases d'une liste renommée, les éléments
 * d'un projet qui change de méthode (rôles et libellés lus d'après la méthode).
 */
const TRIGGERS: readonly TriggerSpec[] = [
  { table: 'projects', marks: [mark('project', 'R.id')] },
  { table: 'projects', updateOf: ['method_key', 'method_version'], marks: ["INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'item', id FROM main.items WHERE project_id = R.id;"] },
  { table: 'items', marks: [mark('item', 'R.id')] },
  { table: 'items', updateOf: ['title'], marks: ["INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'version', id FROM main.document_versions WHERE document_id = R.id;"] },
  { table: 'meeting_details', marks: [mark('item', 'R.meeting_id')] },
  { table: 'meeting_agenda', marks: [mark('item', 'R.meeting_id')] },
  { table: 'meeting_participants', marks: [mark('item', 'R.meeting_id')] },
  { table: 'card_comments', marks: [mark('comment', 'R.id')] },
  { table: 'checklist_items', marks: [mark('case', 'R.id')] },
  { table: 'checklist_lists', marks: ["INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'case', id FROM main.checklist_items WHERE list_id = R.id;"] },
  { table: 'document_versions', marks: [mark('version', 'R.id')] },
  { table: 'card_files', marks: [mark('cardfile', 'R.id')] },
  { table: 'meeting_attachments', marks: [mark('meetingfile', 'R.id')] },
  { table: 'suppliers_cards', marks: [mark('supplier', 'R.id')] },
  { table: 'bookings_things', marks: [mark('thing', 'R.id')] },
  { table: 'runsheets', marks: [mark('runsheet', 'R.id')] },
  { table: 'runsheet_steps', marks: [mark('runsheet', 'R.runsheet_id')] },
  // D-1380. Le projet d'une réservation peut arriver après elle : elle change alors de place.
  { table: 'bookings_slots', marks: [mark('booking', 'R.id')] },
  { table: 'projects', only: ['INSERT', 'DELETE'], marks: ["INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'booking', id FROM main.bookings_slots WHERE project_id = R.id;"] },
  { table: 'form_defs', marks: [mark('form', 'R.id')] },
  { table: 'survey_defs', marks: [mark('survey', 'R.id')] },
  { table: 'personal_reminders', marks: [mark('reminder', 'R.id')] },
  { table: 'project_templates', marks: [mark('model', 'R.id')] },
  // Une version nouvelle, ou supprimée, change celle qui est cherchée : toutes celles de l'enregistrement sont relues.
  { table: 'recording_transcripts', marks: [mark('spoken', 'R.id'), "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'spoken', id FROM main.recording_transcripts WHERE recording_id = R.recording_id;"] },
  // D-1084 : texte reconnu d'un scan, gardé par empreinte.
  {
    table: 'search_scans',
    marks: [
      "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'version', id FROM main.document_versions WHERE sha256 = R.sha256 AND content_text = '';",
      "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'cardfile', id FROM main.card_files WHERE sha256 = R.sha256;",
      "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'meetingfile', id FROM main.meeting_attachments WHERE sha256 = R.sha256;",
    ],
  },
  // Méthode installée ou changée après ses projets (reçue d'un poste plus récent) : rôles et libellés lus d'après elle.
  // D-386 : le texte d'un projet (valeurs de sa fiche) dépend aussi de la méthode.
  {
    table: 'method_versions',
    marks: [
      "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'item', i.id FROM main.items i JOIN main.projects p ON p.id = i.project_id WHERE p.method_key = R.method_key AND p.method_version = R.version;",
      "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'project', p.id FROM main.projects p WHERE p.method_key = R.method_key AND p.method_version = R.version;",
    ],
  },
];

/** Tables dont toutes les lignes sont à indexer à la construction. */
const FULL: readonly { kind: IndexKind; sql: string; table: string }[] = [
  { kind: 'project', table: 'projects', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'project', id FROM main.projects" },
  { kind: 'item', table: 'items', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'item', id FROM main.items" },
  { kind: 'comment', table: 'card_comments', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'comment', id FROM main.card_comments" },
  { kind: 'case', table: 'checklist_items', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'case', id FROM main.checklist_items" },
  { kind: 'version', table: 'document_versions', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'version', id FROM main.document_versions" },
  { kind: 'cardfile', table: 'card_files', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'cardfile', id FROM main.card_files" },
  { kind: 'meetingfile', table: 'meeting_attachments', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'meetingfile', id FROM main.meeting_attachments" },
  { kind: 'supplier', table: 'suppliers_cards', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'supplier', id FROM main.suppliers_cards" },
  { kind: 'thing', table: 'bookings_things', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'thing', id FROM main.bookings_things" },
  { kind: 'runsheet', table: 'runsheets', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'runsheet', id FROM main.runsheets" },
  { kind: 'spoken', table: 'recording_transcripts', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'spoken', id FROM main.recording_transcripts WHERE deleted_at IS NULL" },
  { kind: 'booking', table: 'bookings_slots', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'booking', id FROM main.bookings_slots WHERE label <> ''" },
  { kind: 'form', table: 'form_defs', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'form', id FROM main.form_defs WHERE removed_at IS NULL" },
  { kind: 'survey', table: 'survey_defs', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'survey', id FROM main.survey_defs WHERE deleted_at IS NULL" },
  { kind: 'reminder', table: 'personal_reminders', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'reminder', id FROM main.personal_reminders WHERE note <> ''" },
  { kind: 'model', table: 'project_templates', sql: "INSERT OR IGNORE INTO search_dirty (kind, source_id) SELECT 'model', id FROM main.project_templates" },
];

/** Texte d'un champ de rôle : une chaîne, ou une liste de chaînes jointes (même lecture que le service). */
function textOf(value: unknown): string {
  if (typeof value === 'string') return value;
  if (Array.isArray(value)) return value.filter((v): v is string => typeof v === 'string').join(' ');
  return '';
}

const bodyOf = (texts: readonly FieldText[]): string => texts.map(([, text]) => text).join('\n');

/** Phrase FTS5 d'un mot plié : entre guillemets, guillemets doublés (aucun signe de la requête n'est un opérateur). */
const phrase = (word: string): string => `"${word.replace(/"/g, '""')}"`;

export class SearchTextIndex {
  private state: 'none' | 'ready' | 'broken' = 'none';
  private pending: Promise<void> | null = null;
  private dataVersion = -1;
  private readonly definitions = new Map<string, MethodDefinition | null>();
  private tables = new Set<string>();

  /** Empreintes des pièces jointes lues depuis la dernière mise à jour : leurs pièces sont à relire. */
  private readonly filesRead = new Set<string>();

  constructor(
    private readonly db: Db,
    private readonly definition: (key: string, version: string) => MethodDefinition,
    private readonly files: AttachmentTexts,
  ) {
    files.onRead((sha256) => this.filesRead.add(sha256));
  }

  private broken(): boolean {
    return this.state === 'broken';
  }

  /**
   * Index utilisable (construit puis tenu à jour) ; `false` : lecture directe, cette fois-ci. Jamais d'erreur rendue. Pendant un lot
   * d'écritures encore ouvert sur la connexion (`session.begin`), l'index n'est pas touché : lecture directe. Un échec passager
   * (fichier occupé, session qui se ferme) retire l'index, reconstruit à la recherche suivante ; seul un index impossible à créer
   * (FTS5 absent) le coupe pour toute la session.
   */
  async prepare(): Promise<boolean> {
    if (this.broken()) return false;
    while (this.pending) {
      try {
        await this.pending;
      } catch {
        // l'échec du travail attendu est traité par celui qui l'a lancé
      }
    }
    if (this.broken() || this.db.inTransaction) return false;
    const job = this.refresh();
    this.pending = job;
    try {
      await job;
    } catch {
      if (!this.broken()) this.state = 'none';
      this.drop();
    } finally {
      if (this.pending === job) this.pending = null;
    }
    return this.state === 'ready';
  }

  /**
   * Écritures de la seule base temporaire, groupées : `BEGIN` différé, aucun verrou d'écriture pris sur le fichier de l'espace.
   * Décomptées de `dbStamp` jusqu'au `COMMIT` compris (FTS5 y écrit ses segments) : préparer l'index n'est pas un changement.
   */
  private tempWrite(fn: () => void): void {
    this.db.temporary(() => this.writeTemp(fn));
  }

  private writeTemp(fn: () => void): void {
    if (this.db.inTransaction) throw new Error('Lot d’écritures ouvert : index non mis à jour.');
    this.db.exec('BEGIN');
    try {
      fn();
      this.db.exec('COMMIT');
    } catch (e) {
      try {
        this.db.exec('ROLLBACK');
      } catch {
        // transaction déjà annulée par SQLite
      }
      throw e;
    }
  }

  /**
   * Candidats des mots pliés `words` ; `null` : aucun mot assez long pour l'index (lecture directe). À appeler après `prepare`.
   */
  candidates(words: readonly string[], projectId?: string): Candidates | null {
    const long = words.filter((w) => [...w].length >= INDEX_WORD_MIN);
    if (long.length === 0 || this.state !== 'ready') return null;
    const query = long.map(phrase).join(' AND ');
    const rows = projectId === undefined
      ? this.db.all<{ kind: IndexKind; id: string; project_id: string }>(
        'SELECT d.kind AS kind, d.source_id AS id, d.project_id AS project_id FROM temp.search_fts JOIN temp.search_docs d ON d.rowid = search_fts.rowid WHERE search_fts MATCH ?',
        query,
      )
      : this.db.all<{ kind: IndexKind; id: string; project_id: string }>(
        'SELECT d.kind AS kind, d.source_id AS id, d.project_id AS project_id FROM temp.search_fts JOIN temp.search_docs d ON d.rowid = search_fts.rowid WHERE search_fts MATCH ? AND d.project_id = ?',
        query,
        projectId,
      );
    const out: Candidates = new Map();
    for (const r of rows) {
      const kinds = out.get(r.project_id) ?? out.set(r.project_id, new Map()).get(r.project_id)!;
      (kinds.get(r.kind) ?? kinds.set(r.kind, []).get(r.kind)!).push(r.id);
    }
    return out;
  }

  /* ------------------------------------------------------------------ Construction et mise à jour */

  private async refresh(): Promise<void> {
    // Relevé **avant** toute lecture : une écriture d'une autre connexion validée pendant la mise à jour (entre deux lots) change
    // la marque et fait tout relire la fois suivante, au lieu d'être tenue pour vue.
    const version = this.readDataVersion();
    if (this.state === 'none' || !this.installed()) {
      try {
        this.db.temporary(() => this.install());
      } catch (e) {
        this.state = 'broken'; // FTS5 ou base temporaire indisponible : lecture directe pour toute la session
        throw e;
      }
      this.tempWrite(() => {
        for (const f of FULL) if (this.hasTable(f.table)) this.db.run(f.sql);
      });
      this.state = 'ready';
    } else if (version !== this.dataVersion) {
      // Écriture d'une autre connexion : aucun déclencheur de celle-ci ne l'a vue, tout est relu.
      this.tempWrite(() => {
        for (const f of FULL) if (this.hasTable(f.table)) this.db.run(f.sql);
      });
    }
    this.dataVersion = version;
    if (this.filesRead.size > 0) {
      const read = [...this.filesRead];
      this.filesRead.clear();
      this.tempWrite(() => {
        for (const sha of read) {
          if (this.hasTable('card_files')) this.db.run("INSERT OR IGNORE INTO temp.search_dirty (kind, source_id) SELECT 'cardfile', id FROM main.card_files WHERE sha256 = ?", sha);
          if (this.hasTable('meeting_attachments')) this.db.run("INSERT OR IGNORE INTO temp.search_dirty (kind, source_id) SELECT 'meetingfile', id FROM main.meeting_attachments WHERE sha256 = ?", sha);
        }
      });
    }
    this.definitions.clear();
    for (;;) {
      const batch = this.db.all<{ kind: IndexKind; source_id: string }>('SELECT kind, source_id FROM temp.search_dirty LIMIT ?', BATCH);
      if (batch.length === 0) break;
      this.tempWrite(() => {
        for (const b of batch) {
          this.reindex(b.kind, b.source_id);
          this.db.run('DELETE FROM temp.search_dirty WHERE kind = ? AND source_id = ?', b.kind, b.source_id);
        }
      });
      if (batch.length === BATCH) await yieldTurn();
    }
  }

  private readDataVersion(): number {
    return Number(this.db.get<{ data_version: number }>('PRAGMA main.data_version')?.data_version ?? -1);
  }

  private installed(): boolean {
    return !!this.db.get("SELECT 1 AS x FROM temp.sqlite_master WHERE type = 'table' AND name = 'search_docs'");
  }

  /** Tables de l'espace, relevées à l'installation (un module absent n'a ni déclencheur ni lecture). */
  private hasTable(name: string): boolean {
    return this.tables.has(name);
  }

  private install(): void {
    // Pages temporaires en mémoire, jamais dans un fichier du poste (base chiffrée : aucun texte en clair à côté). Changer ce
    // réglage efface les objets temporaires de la connexion : posé seulement s'il diffère, avant toute création.
    if (Number(this.db.get<{ temp_store: number }>('PRAGMA temp_store')?.temp_store) !== 2) this.db.exec('PRAGMA temp_store = MEMORY');
    this.drop();
    this.tables = new Set(this.db.all<{ name: string }>("SELECT name FROM main.sqlite_master WHERE type = 'table'").map((r) => r.name));
    this.db.exec(`
      CREATE TEMP TABLE search_docs (rowid INTEGER PRIMARY KEY, kind TEXT NOT NULL, source_id TEXT NOT NULL, project_id TEXT NOT NULL, UNIQUE (kind, source_id));
      CREATE TEMP TABLE search_dirty (kind TEXT NOT NULL, source_id TEXT NOT NULL, PRIMARY KEY (kind, source_id)) WITHOUT ROWID;
      CREATE VIRTUAL TABLE temp.search_fts USING fts5(body, content = '', contentless_delete = 1, tokenize = 'trigram');
    `);
    TRIGGERS.forEach((t, n) => {
      if (!this.hasTable(t.table)) return;
      for (const [event, row] of [['INSERT', 'NEW'], ['UPDATE', 'NEW'], ['UPDATE', 'OLD'], ['DELETE', 'OLD']] as const) {
        if ((t.updateOf && event !== 'UPDATE') || (t.only && !t.only.includes(event))) continue;
        const on = event === 'UPDATE' && t.updateOf ? `UPDATE OF ${t.updateOf.join(', ')}` : event;
        const body = t.marks.map((m) => m.replace(/\bR\./g, `${row}.`)).join(' ');
        this.db.exec(`CREATE TEMP TRIGGER pos_search_${n}_${event.toLowerCase()}_${row.toLowerCase()} AFTER ${on} ON main.${t.table} BEGIN ${body} END`);
      }
    });
  }

  private drop(): void {
    try {
      this.db.temporary(() => this.dropAll());
    } catch {
      // connexion fermée : rien à retirer
    }
  }

  private dropAll(): void {
    for (const t of this.db.all<{ name: string }>("SELECT name FROM temp.sqlite_master WHERE type = 'trigger' AND name LIKE 'pos\\_search\\_%' ESCAPE '\\'")) {
      this.db.exec(`DROP TRIGGER IF EXISTS temp."${t.name}"`);
    }
    this.db.exec('DROP TABLE IF EXISTS temp.search_fts; DROP TABLE IF EXISTS temp.search_docs; DROP TABLE IF EXISTS temp.search_dirty;');
  }

  /** Relit une source et remplace sa ligne de l'index (retirée si la source n'existe plus ou n'a plus de texte). */
  private reindex(kind: IndexKind, id: string): void {
    const found = this.sourceText(kind, id);
    const existing = this.db.get<{ rowid: number }>('SELECT rowid FROM temp.search_docs WHERE kind = ? AND source_id = ?', kind, id);
    if (existing) this.db.run('DELETE FROM temp.search_fts WHERE rowid = ?', existing.rowid);
    if (!found || found.text.trim() === '') {
      if (existing) this.db.run('DELETE FROM temp.search_docs WHERE rowid = ?', existing.rowid);
      return;
    }
    let rowid: number;
    if (existing) {
      rowid = existing.rowid;
      this.db.run('UPDATE temp.search_docs SET project_id = ? WHERE rowid = ?', found.projectId, rowid);
    } else {
      rowid = this.db.run('INSERT INTO temp.search_docs (kind, source_id, project_id) VALUES (?, ?, ?)', kind, id, found.projectId).lastInsertRowid;
    }
    this.db.run('INSERT INTO temp.search_fts (rowid, body) VALUES (?, ?)', rowid, searchFold(found.text));
  }

  /** Texte cherchable d'une source : au moins tout ce que le service lit pour elle (sur-ensemble, jamais moins). */
  private sourceText(kind: IndexKind, id: string): { projectId: string; text: string } | null {
    switch (kind) {
      case 'project': {
        const p = this.db.get<{ name: string; code: string | null; description: string; fields: string; method_key: string; method_version: string }>(
          'SELECT name, code, description, fields, method_key, method_version FROM main.projects WHERE id = ?',
          id,
        );
        if (!p) return null;
        // FUN-N22 : textes de la fiche du projet, comme la recherche directe.
        const def = this.methodOf(p.method_key, p.method_version);
        const sheet = def ? fieldTexts(def.projectFields, parseFields(p.fields) ?? {}) : [];
        return { projectId: id, text: [p.name, p.code ?? '', p.description, ...sheet].join('\n') };
      }
      case 'item':
        return this.itemText(id);
      case 'comment': {
        const c = this.db.get<{ project_id: string; text: string }>('SELECT project_id, text FROM main.card_comments WHERE id = ? AND deleted_at IS NULL', id);
        return c ? { projectId: c.project_id, text: c.text } : null;
      }
      case 'case': {
        const c = this.db.get<{ project_id: string; text: string; list_title: string | null }>(
          'SELECT c.project_id AS project_id, c.text AS text, l.title AS list_title FROM main.checklist_items c ' +
            'LEFT JOIN main.checklist_lists l ON l.id = c.list_id AND l.item_id = c.item_id AND l.project_id = c.project_id WHERE c.id = ?',
          id,
        );
        return c ? { projectId: c.project_id, text: [c.text, c.list_title ?? ''].join('\n') } : null;
      }
      case 'cardfile':
      case 'meetingfile': {
        const f = this.fileRow(kind, id);
        if (!f) return null;
        const text = this.files.text(f.ref.sha256);
        // Pas encore lue : trouvée par son nom, lecture demandée ; l'index la relira une fois le texte lu.
        if (text === null) this.files.request(f.ref);
        return { projectId: f.projectId, text: [f.ref.fileName, text || this.scanText(f.ref.sha256)].join('\n') };
      }
      case 'supplier': {
        const r = this.db.get<SupplierRow>('SELECT * FROM main.suppliers_cards WHERE id = ?', id);
        return r ? { projectId: NO_PROJECT_ID, text: bodyOf(supplierTexts(r)) } : null;
      }
      case 'thing': {
        const r = this.db.get<ThingRow>('SELECT * FROM main.bookings_things WHERE id = ?', id);
        return r ? { projectId: NO_PROJECT_ID, text: bodyOf(thingTexts(r)) } : null;
      }
      case 'runsheet': {
        const r = this.db.get<SheetRow>('SELECT * FROM main.runsheets WHERE id = ?', id);
        return r ? { projectId: r.project_id, text: bodyOf(sheetTexts(r, this.db.all<StepRow>(SQL.runsheetSteps, id))) } : null;
      }
      case 'booking': {
        const r = this.db.get<{ project: string; label: string }>("SELECT IFNULL(p.id, '') AS project, b.label AS label FROM main.bookings_slots b LEFT JOIN main.projects p ON p.id = b.project_id WHERE b.id = ? AND b.label <> '' AND (b.project_id IS NULL OR p.id IS NOT NULL)", id);
        return r ? { projectId: r.project, text: bodyOf(bookingTexts(r)) } : null;
      }
      case 'form': {
        const r = this.db.get<{ project_id: string | null; title: string; definition: string }>('SELECT project_id, title, definition FROM main.form_defs WHERE id = ? AND removed_at IS NULL', id);
        return r ? { projectId: r.project_id ?? NO_PROJECT_ID, text: bodyOf(formTexts(r)) } : null;
      }
      case 'survey': {
        const r = this.db.get<{ project_id: string; title: string; intro: string; questions: string }>('SELECT project_id, title, intro, questions FROM main.survey_defs WHERE id = ? AND deleted_at IS NULL', id);
        return r ? { projectId: r.project_id, text: bodyOf(surveyTexts(r)) } : null;
      }
      case 'reminder': {
        const r = this.db.get<{ project_id: string | null; note: string }>("SELECT project_id, note FROM main.personal_reminders WHERE id = ? AND note <> ''", id);
        return r ? { projectId: r.project_id ?? NO_PROJECT_ID, text: bodyOf(reminderTexts(r)) } : null;
      }
      case 'model': {
        const r = this.db.get<{ title: string; method_name: string; content: string }>('SELECT title, method_name, content FROM main.project_templates WHERE id = ?', id);
        return r ? { projectId: NO_PROJECT_ID, text: bodyOf(modelTexts(r)) } : null;
      }
      case 'spoken': {
        const t = this.db.get<{ project_id: string; text: string; segments: string }>(
          'SELECT project_id, text, segments FROM main.recording_transcripts t WHERE id = ? AND deleted_at IS NULL AND NOT EXISTS ' +
            '(SELECT 1 FROM main.recording_transcripts n WHERE n.recording_id = t.recording_id AND n.deleted_at IS NULL AND n.version > t.version)',
          id,
        );
        return t ? { projectId: t.project_id, text: spokenText(t) } : null;
      }
      case 'version': {
        const v = this.db.get<{ project_id: string; content_text: string; sha256: string; title: string | null }>(
          'SELECT v.project_id AS project_id, v.content_text AS content_text, v.sha256 AS sha256, i.title AS title FROM main.document_versions v LEFT JOIN main.items i ON i.id = v.document_id WHERE v.id = ?',
          id,
        );
        // Une version sans texte n'est jamais trouvée (le titre seul ne fait pas trouver une version).
        const text = v ? v.content_text || this.scanText(v.sha256) : '';
        return v && text !== '' ? { projectId: v.project_id, text: [text, v.title ?? ''].join('\n') } : null;
      }
    }
  }

  private scanText(sha256: string): string {
    return this.hasTable('search_scans') ? (this.db.get<{ text: string }>('SELECT text FROM main.search_scans WHERE sha256 = ?', sha256)?.text ?? '') : '';
  }

  private fileRow(kind: 'cardfile' | 'meetingfile', id: string): { projectId: string; ref: AttachmentRef } | null {
    const r = kind === 'cardfile'
      ? this.db.get<{ project_id: string; item_id: string; file_name: string; relative_path: string; sha256: string }>(
        'SELECT project_id, item_id, file_name, relative_path, sha256 FROM main.card_files WHERE id = ?',
        id,
      )
      : this.db.get<{ project_id: string; item_id: string; file_name: string; relative_path: string; sha256: string }>(
        'SELECT i.project_id AS project_id, a.meeting_id AS item_id, a.file_name AS file_name, a.relative_path AS relative_path, a.sha256 AS sha256 ' +
          'FROM main.meeting_attachments a JOIN main.items i ON i.id = a.meeting_id WHERE a.id = ?',
        id,
      );
    return r ? { projectId: r.project_id, ref: { kind, id, itemId: r.item_id, fileName: r.file_name, relativePath: r.relative_path, sha256: r.sha256, inFolder: (projectFoldersOf(this.db)?.placeOf(r.relative_path) ?? null) !== null } } : null;
  }

  private methodOf(key: string, version: string): MethodDefinition | null {
    const k = `${key}\u0000${version}`;
    if (!this.definitions.has(k)) {
      let def: MethodDefinition | null = null;
      try {
        def = this.definition(key, version);
      } catch {
        def = null;
      }
      this.definitions.set(k, def);
    }
    return this.definitions.get(k)!;
  }

  private itemText(id: string): { projectId: string; text: string } | null {
    const item = this.db.get<{ project_id: string; type_key: string; ref: string; title: string; fields: string; method_key: string; method_version: string }>(
      'SELECT i.project_id AS project_id, i.type_key AS type_key, i.ref AS ref, i.title AS title, i.fields AS fields, p.method_key AS method_key, p.method_version AS method_version ' +
        'FROM main.items i JOIN main.projects p ON p.id = i.project_id WHERE i.id = ?',
      id,
    );
    if (!item) return null;
    const parts = [item.title, item.ref];
    const def = this.methodOf(item.method_key, item.method_version);
    const type = def ? findType(def, item.type_key) : undefined;
    if (def && type?.traits.includes('meeting')) {
      const details = this.hasTable('meeting_details')
        ? this.db.get<{ meeting_type: string; general_notes: string }>('SELECT meeting_type, general_notes FROM main.meeting_details WHERE meeting_id = ? AND project_id = ?', id, item.project_id)
        : undefined;
      const config = resolveMeetingsConfig(def).config;
      parts.push(meetingTypeOf(config ?? ({ meetingTypes: [] } as never), details?.meeting_type).label, details?.general_notes ?? '');
      if (this.hasTable('meeting_agenda')) for (const a of this.db.all<{ title: string; notes: string }>('SELECT title, notes FROM main.meeting_agenda WHERE meeting_id = ?', id)) parts.push(a.title, a.notes);
      if (this.hasTable('meeting_participants')) for (const r of this.db.all<{ name: string }>('SELECT name FROM main.meeting_participants WHERE meeting_id = ?', id)) parts.push(r.name);
    } else if (type && item.fields !== '{}') {
      let values: FieldValues | null = null;
      try {
        const parsed = JSON.parse(item.fields) as unknown;
        if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) values = parsed as FieldValues;
      } catch {
        values = null;
      }
      if (values) parts.push(renderPlain(textOf(roleValue(type, 'description', values))), textOf(roleValue(type, 'assignee', values)), ...fieldTexts(type.fields, values, itemSkip(type.roles)));
    }
    return { projectId: item.project_id, text: parts.join('\n') };
  }
}
