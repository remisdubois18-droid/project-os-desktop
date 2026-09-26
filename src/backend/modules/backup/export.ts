/**
 * Export lisible de toutes les données de l'espace (UC-03, D-02 « quitter l'outil avec ses données »),
 * format JSON « project-os/export » v1, documenté dans le fichier lui-même (clé `documentation`) et dans
 * docs/chantiers/A-resilience.md. Lecture par les services du noyau ; aucune écriture dans l'espace.
 */
import { readFileSync, renameSync, rmSync, statSync, writeFileSync } from 'node:fs';
import type { ExportResult } from '../../../core/contracts/api/backup';
import type { HistoryEvent } from '../../../core/contracts/entities';
import { PosError } from '../../../core/contracts/errors';
import { sha256 } from '../../util/hash';
import type { WorkspaceSession } from '../../workspace/session';
import { listManagedFiles } from './archive';

export const EXPORT_FORMAT = 'project-os/export';
export const EXPORT_FORMAT_VERSION = 1;

const DOCUMENTATION = {
  format: 'Export lisible Project OS. Toutes les dates sont en ISO 8601 UTC ; les identifiants sont des UUID v7 stables.',
  workspace: 'Identité de l’espace : identifiant, nom, date de création, modules installés.',
  methods: 'Toutes les versions de méthodes (publiées et brouillons), avec leur définition complète « project-os/method » et leur empreinte SHA-256.',
  projects: 'Projets : méthode épinglée (clé et version), statut, valeurs des champs, révision.',
  items: 'Objets de tous les projets (y compris supprimés logiquement, deletedAt renseigné) : type, référence lisible, titre, état, champs, provenance, révision.',
  links: 'Liens typés entre objets (fromId → toId, genre).',
  proposals: 'Propositions (réunion, import, IA) et leur décision humaine.',
  events: 'Historique complet en ajout seul, dans l’ordre (seq) : auteur, date, action, changements avant/après, données.',
  files: 'Inventaire des fichiers gérés (chemin relatif au dossier de l’espace, taille, SHA-256). Leur contenu figure dans la sauvegarde .posbackup (archive ZIP standard) ou dans le dossier de l’espace.',
};

export function exportData(s: WorkspaceSession, destination: string): ExportResult {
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
  const files = listManagedFiles(s.info.directory).map((f) => {
    const data = readFileSync(f.abs);
    return { path: f.rel, size: data.length, sha256: sha256(data) };
  });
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
  };
  const tmp = `${destination}.tmp-${process.pid}`;
  try {
    writeFileSync(tmp, JSON.stringify(doc, null, 2), { encoding: 'utf8', flag: 'w' });
    renameSync(tmp, destination);
  } catch (e) {
    rmSync(tmp, { force: true });
    throw new PosError('VALIDATION', 'Impossible d’écrire l’export à l’emplacement choisi.', { destination, message: e instanceof Error ? e.message : String(e) });
  }
  return {
    path: destination,
    size: statSync(destination).size,
    counts: {
      methods: methods.length,
      projects: projects.length,
      items: items.length,
      links: links.length,
      proposals: proposals.length,
      events: events.length,
      files: files.length,
    },
  };
}
