/**
 * Correspondances d'import enregistrées (UC-06, P4a) : table `import_mappings`, par projet et type d'objet, unique par
 * nom. Aucune écriture dans l'aperçu ni dans l'exécution d'un import : le service d'import (`service.ts`) n'est pas
 * modifié ; l'interface convertit les noms en `settings.mapping` (`src/core/imports/saved-mappings.ts`).
 */
import type { ImportSavedMapping } from '../../../core/contracts/api/imports';
import { PosError } from '../../../core/contracts/errors';
import { newId } from '../../../core/domain/ids';
import { entriesFromColumns } from '../../../core/imports/saved-mappings';
import type { WorkspaceSession } from '../../workspace/session';
import { IMPORT_ENTITY } from './service-support';

interface Row {
  id: string;
  project_id: string;
  type_key: string;
  name: string;
  entries: string;
  value_mappings: string;
  sheet: string | null;
  encoding: string | null;
  delimiter: string | null;
  created_at: string;
  created_by: string;
  updated_at: string;
  updated_by: string;
}

const toMapping = (r: Row): ImportSavedMapping => ({
  id: r.id,
  projectId: r.project_id,
  typeKey: r.type_key,
  name: r.name,
  entries: JSON.parse(r.entries) as ImportSavedMapping['entries'],
  valueMappings: JSON.parse(r.value_mappings) as ImportSavedMapping['valueMappings'],
  sheet: r.sheet,
  encoding: r.encoding as ImportSavedMapping['encoding'],
  delimiter: r.delimiter as ImportSavedMapping['delimiter'],
  createdAt: r.created_at,
  createdBy: r.created_by,
  updatedAt: r.updated_at,
  updatedBy: r.updated_by,
});

type SaveParams = {
  projectId: string;
  typeKey: string;
  name: string;
  entries: { header: string; target: string }[];
  valueMappings?: ImportSavedMapping['valueMappings'] | undefined;
  sheet?: string | undefined;
  encoding?: ImportSavedMapping['encoding'] | undefined;
  delimiter?: ImportSavedMapping['delimiter'] | undefined;
};

export class SavedMappingService {
  constructor(private readonly s: WorkspaceSession) {}

  list(projectId: string, typeKey?: string): ImportSavedMapping[] {
    this.s.projects.get(projectId);
    const rows = typeKey
      ? this.s.db.all<Row>('SELECT * FROM import_mappings WHERE project_id = ? AND type_key = ? ORDER BY name COLLATE NOCASE, id', projectId, typeKey)
      : this.s.db.all<Row>('SELECT * FROM import_mappings WHERE project_id = ? ORDER BY type_key, name COLLATE NOCASE, id', projectId);
    return rows.map(toMapping);
  }

  save(p: SaveParams): ImportSavedMapping {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    if (!def.objectTypes.some((t) => t.key === p.typeKey)) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’existe pas dans la méthode du projet.`);
    // Les en-têtes sont normalisés ici aussi : un appelant qui envoie « Libellé » enregistre « libelle ».
    const entries = entriesFromColumns(p.entries.map((e) => ({ header: e.header, target: e.target })));
    if (entries.length === 0) throw new PosError('VALIDATION', 'Aucun nom de colonne exploitable à enregistrer.');
    const name = p.name.trim();
    return this.s.tx(() => {
      this.s.projects.assertWritable(project);
      const at = this.s.now();
      const who = this.s.actor.name;
      const existing = this.s.db.get<Row>('SELECT * FROM import_mappings WHERE project_id = ? AND type_key = ? AND name = ? COLLATE NOCASE', p.projectId, p.typeKey, name);
      const id = existing?.id ?? newId();
      if (existing) {
        this.s.db.run(
          'UPDATE import_mappings SET name = ?, entries = ?, value_mappings = ?, sheet = ?, encoding = ?, delimiter = ?, updated_at = ?, updated_by = ? WHERE id = ?',
          name, JSON.stringify(entries), JSON.stringify(p.valueMappings ?? {}), p.sheet ?? null, p.encoding ?? null, p.delimiter ?? null, at, who, id,
        );
      } else {
        this.s.db.run(
          `INSERT INTO import_mappings (id, project_id, type_key, name, entries, value_mappings, sheet, encoding, delimiter, created_at, created_by, updated_at, updated_by)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
          id, p.projectId, p.typeKey, name, JSON.stringify(entries), JSON.stringify(p.valueMappings ?? {}), p.sheet ?? null, p.encoding ?? null, p.delimiter ?? null, at, who, at, who,
        );
      }
      this.s.record({
        projectId: p.projectId,
        entityKind: IMPORT_ENTITY,
        entityId: id,
        action: existing ? 'imports.mapping_updated' : 'imports.mapping_saved',
        data: { ref: 'Import', title: name, summary: `Correspondance d’import « ${name} » ${existing ? 'remplacée' : 'enregistrée'} (${entries.length} colonnes).` },
      });
      return toMapping(this.s.db.get<Row>('SELECT * FROM import_mappings WHERE id = ?', id)!);
    });
  }

  delete(projectId: string, id: string): { id: string } {
    const project = this.s.projects.get(projectId);
    return this.s.tx(() => {
      this.s.projects.assertWritable(project);
      const row = this.s.db.get<Row>('SELECT * FROM import_mappings WHERE id = ? AND project_id = ?', id, projectId);
      if (!row) throw new PosError('NOT_FOUND', 'Correspondance enregistrée introuvable.');
      this.s.db.run('DELETE FROM import_mappings WHERE id = ?', id);
      this.s.record({
        projectId,
        entityKind: IMPORT_ENTITY,
        entityId: id,
        action: 'imports.mapping_deleted',
        data: { ref: 'Import', title: row.name, summary: `Correspondance d’import « ${row.name} » supprimée.` },
      });
      return { id };
    });
  }
}
