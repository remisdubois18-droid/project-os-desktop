/**
 * Export lisible de toutes les données de l'espace (UC-03, D-02 « quitter l'outil avec ses données »),
 * format JSON « project-os/export » v1, documenté dans le fichier lui-même (clé `documentation`) et dans
 * docs/chantiers/A-resilience.md. Lecture par les services du noyau ; aucune écriture dans l'espace.
 */
import { createHash } from 'node:crypto';
import { statSync } from 'node:fs';
import type { ExportResult } from '../../../core/contracts/api/backup';
import type { HistoryEvent } from '../../../core/contracts/entities';
import type { WorkspaceSession } from '../../workspace/session';
import { quoteIdent } from '../../db/sqlite';
import { writeExportFile, type ExportTarget } from '../../util/export-target';
import { buildExportAnonymizer } from './anonymize';
import { listManagedFiles } from './archive';
import { encryptPayload } from './crypto';
import { throwIfAborted, yieldToLoop, type RunControl } from './operation';
import { readRangeChunks } from './stream-zip';

export const EXPORT_FORMAT = 'project-os/export';
export const EXPORT_FORMAT_VERSION = 1;

const DOCUMENTATION = {
  format: 'Export lisible Project OS. Toutes les dates sont en ISO 8601 UTC ; les identifiants sont des UUID v7 stables.',
  workspace: 'Identité de l’espace : identifiant, nom, date de création, modules installés.',
  methods: 'Toutes les versions de méthodes (publiées et brouillons), avec leur définition complète « project-os/method » et leur empreinte SHA-256.',
  projects: 'Projets : méthode épinglée (clé et version), statut, valeurs des champs, révision.',
  items: 'Objets de tous les projets (y compris supprimés logiquement, deletedAt renseigné) : type, référence lisible, titre, état, champs, provenance, révision.',
  links: 'Liens typés entre objets (fromId → toId, genre).',
  proposals: 'Propositions (réunion, import, IA, extension) : création, modification ou changement d’état d’un objet, et leur décision (par une personne, ou application par une politique : politique, opération et compte).',
  events: 'Historique complet en ajout seul, dans l’ordre (seq) : auteur, date, action, changements avant/après, données.',
  files: 'Inventaire des fichiers gérés (chemin relatif au dossier de l’espace, taille, SHA-256). Leur contenu figure dans la sauvegarde .posbackup (format chiffré POSENC) ou dans le dossier de l’espace.',
  tables:
    'Toutes les autres tables de l’espace, ligne à ligne, triées par nom (colonnes telles qu’enregistrées ; un texte JSON reste un texte ; un contenu binaire est donné en base64) : phases, décisions et dates prévues des jalons, références (instantanés), migrations de méthode des projets, compteurs de références, réunions, documents et modèles, capacités, lots d’import, extensions, connecteurs, et les tables des modules à venir.',
};

/** Tables déjà reprises ci-dessus sous une forme structurée ; toutes les autres le sont ligne à ligne (écart EC-28). */
const STRUCTURED_TABLES = new Set(['method_versions', 'projects', 'items', 'links', 'proposals', 'events']);

type TableDump = { name: string; columns: string[]; rows: Record<string, unknown>[] };

/** Tables de l'espace hors sections structurées : tables virtuelles et tables internes de SQLite exclues. */
function otherTables(s: WorkspaceSession): TableDump[] {
  const all = s.db.all<{ name: string; sql: string | null }>("SELECT name, sql FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite\\_%' ESCAPE '\\' ORDER BY name");
  const virtual = all.filter((t) => /^\s*CREATE\s+VIRTUAL\s+TABLE/i.test(t.sql ?? '')).map((t) => t.name);
  const shadow = (name: string) => virtual.some((v) => name === v || name.startsWith(`${v}_`));
  return all
    .filter((t) => !STRUCTURED_TABLES.has(t.name) && !shadow(t.name))
    .map((t) => {
      const quoted = quoteIdent(t.name);
      const columns = s.db.all<{ name: string }>(`PRAGMA table_info(${quoted})`).map((c) => c.name);
      const rows = s.db.all<Record<string, unknown>>(`SELECT * FROM ${quoted} ORDER BY rowid`).map((row) => {
        const out: Record<string, unknown> = {};
        for (const c of columns) {
          const v = row[c];
          out[c] = v instanceof Uint8Array ? { base64: Buffer.from(v).toString('base64') } : v;
        }
        return out;
      });
      return { name: t.name, columns, rows };
    });
}

/**
 * Phrase de `documentation` quand l'export est anonymisé (EC-61 bis) : le fichier le déclare lui-même
 * (`anonymized: true` à la racine + cette explication).
 */
const ANONYMIZATION_DOC =
  'Export anonymisé (EC-61 bis) : les identifiants et les noms des comptes autres que celui de l’exportateur sont remplacés par des pseudonymes stables — « Personne 1 », « Personne 2 »… — identiques dans tout le document (sections structurées et tables ligne à ligne, textes libres compris). Le compte exportateur garde son nom. La correspondance n’est pas réversible depuis ce seul fichier.';

/**
 * Écrit l'export à la destination contrôlée par l'appelant (`prepareExportTarget`, décision R-41 : jamais dans
 * l'espace ; remplacement atomique seulement s'il a été confirmé, `CONFLICT` sinon).
 * `privacy.anonymizeOthers` (EC-61 bis) : anonymise les données personnelles des autres comptes dans le
 * document seul — jamais d'écriture dans l'espace.
 */
export async function exportData(
  s: WorkspaceSession,
  target: ExportTarget,
  ctl: RunControl | undefined,
  privacy: { anonymizeOthers?: boolean } | undefined,
  /** Chiffrement POSENC obligatoire (CH-85 / SEC-01) : jamais de JSON en clair sur disque, même temporaire. */
  encryption: { password: string },
): Promise<ExportResult> {
  const methods = s.methods.list({ includeDrafts: true }).map((m) => s.methods.get(m.key, m.version));
  const projects = s.projects.list().map(({ counts: _c, methodName: _m, ...p }) => p);
  const items = projects.flatMap((p) => s.items.list({ projectId: p.id, includeDeleted: true }));
  const links = projects.flatMap((p) => s.links.list({ projectId: p.id }));
  const proposals = projects.flatMap((p) => s.proposals.list({ projectId: p.id }));
  const events: HistoryEvent[] = [];
  for (let before: number | undefined; ; ) {
    const page = s.history.list({ limit: 1000, beforeSeq: before });
    events.push(...page);
    if (page.length < 1000) break;
    before = page[page.length - 1]!.seq;
  }
  events.reverse();
  const tables = otherTables(s);
  // Inventaire des fichiers : empreintes calculées par blocs (mémoire bornée), en rendant la main entre deux blocs.
  const files: { path: string; size: number; sha256: string }[] = [];
  const managed = listManagedFiles(s.info.directory).map((f) => ({ ...f, size: statSync(f.abs).size }));
  const total = managed.reduce((n, f) => n + f.size, 0);
  let done = 0;
  for (const f of managed) {
    const h = createHash('sha256');
    for (const chunk of readRangeChunks(f.abs, 0, f.size)) {
      h.update(chunk);
      done += chunk.length;
      ctl?.onProgress?.({ phase: 'Inventaire des fichiers', doneBytes: done, totalBytes: total, currentEntry: f.rel });
      await yieldToLoop();
      throwIfAborted(ctl);
    }
    files.push({ path: f.rel, size: f.size, sha256: h.digest('hex') });
  }
  // EC-61 bis : pseudonymage déterministe des autres comptes, calculé sur les données lues puis appliqué
  // au document entier ; l'espace n'est jamais modifié.
  const anonymizer = privacy?.anonymizeOthers ? buildExportAnonymizer(s, { methods, projects, items, links, proposals, events, tables }) : null;
  const anonymized = anonymizer !== null;
  const doc = {
    format: EXPORT_FORMAT,
    formatVersion: EXPORT_FORMAT_VERSION,
    exportedAt: s.now(),
    exportedBy: s.actor,
    appVersion: s.appVersion,
    documentation: DOCUMENTATION,
    workspace: { id: s.info.id, name: s.info.name, createdAt: s.info.createdAt, formatVersion: s.info.formatVersion, modules: s.info.modules },
    methods,
    projects,
    items,
    links,
    proposals,
    events,
    files,
    tables,
  };
  const out = anonymizer
    ? anonymizer.deep({ ...doc, anonymized: true, documentation: { ...DOCUMENTATION, anonymization: ANONYMIZATION_DOC } })
    : doc;
  // Écriture commune des exports (R-41) : création, ou remplacement atomique confirmé ; rien de partiel.
  // Enveloppe POSENC `kind: 'export'` (SEC-01) : le JSON en clair n'existe qu'en mémoire, jamais sur
  // disque — le temporaire intermédiaire de `writeExportFile` est lui-même chiffré.
  const payload = encryptPayload('export', encryption.password, Buffer.from(JSON.stringify(out, null, 2), 'utf8'));
  const written = writeExportFile(target, payload, 'Impossible d’écrire l’export à l’emplacement choisi.');
  return {
    path: written.path,
    size: written.size,
    encrypted: true,
    replaced: written.replaced,
    anonymized,
    counts: {
      methods: methods.length,
      projects: projects.length,
      items: items.length,
      links: links.length,
      proposals: proposals.length,
      events: events.length,
      files: files.length,
      tables: tables.length,
    },
  };
}
