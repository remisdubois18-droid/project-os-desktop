/**
 * Bibliothèque des packs d'éléments de l'espace (ADR G-2) : création depuis une méthode, export vers un fichier choisi,
 * lecture sans exécution, import **par copie** (jamais de remplacement : une version présente n'est ni modifiée ni
 * retirée), situation des modèles référencés. Seuls les fichiers explicitement choisis par l'utilisateur sont lus ou
 * écrits ; les modèles documentaires sont lus par l'API `documents.*` (lecture seule), jamais leurs tables.
 */
import { existsSync, readFileSync, statSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import type { TemplateDetail } from '../../../core/contracts/api/documents';
import { packsParams, type PackDetail, type PackFilePreview, type PackFileState, type PackOrigin, type PackRecordParams, type PackSource, type PackSummary, type TemplateCandidate, type TemplateRefResolution } from '../../../core/contracts/api/packs';
import { PosError } from '../../../core/contracts/errors';
import { compareSemver } from '../../../core/domain/semver';
import {
  ELEMENT_PACK_MAX_BYTES,
  buildElementPack,
  contentFromMethod,
  contentIssues,
  parseElementPack,
  serializeElementPack,
  type ElementPack,
  type ElementPackContent,
  type TemplateRef,
} from '../../../core/packs';
import type { BackendApp } from '../../app/backend-app';
import { prepareExportTarget, writeExportFile } from '../../util/export-target';
import { checksumOf } from '../../util/hash';
import { requireAbsolute } from '../../util/paths';
import type { WorkspaceSession } from '../../workspace/session';

const PATH_EXAMPLE = 'C:\\Dossier\\pack-elements.json';
/** Genre d'entité des événements du module (journal). */
export const PACK_ENTITY = 'element_pack';

interface Row {
  pack_key: string;
  version: string;
  name: string;
  description: string;
  author: string;
  created_at: string;
  software: string;
  checksum: string;
  content: string;
  origin: PackOrigin;
  added_at: string;
  added_by: string;
  source: string | null;
}

function toDetail(r: Row): PackDetail {
  const content = JSON.parse(r.content) as ElementPackContent;
  return {
    key: r.pack_key,
    version: r.version,
    name: r.name,
    description: r.description,
    author: r.author,
    createdAt: r.created_at,
    checksum: r.checksum,
    origin: r.origin,
    source: r.source ? (JSON.parse(r.source) as PackSource) : null,
    addedAt: r.added_at,
    addedBy: r.added_by,
    software: JSON.parse(r.software) as PackDetail['software'],
    counts: { workflows: content.workflows.length, forms: content.forms.length, templates: content.templates.length },
    content,
  };
}

function summary(d: PackDetail): PackSummary {
  const { content: _c, software: _s, ...rest } = d;
  return rest;
}

export class PacksService {
  constructor(
    private readonly s: WorkspaceSession,
    private readonly app: BackendApp,
  ) {}

  private row(key: string, version: string): Row | undefined {
    return this.s.db.get<Row>('SELECT * FROM packs_versions WHERE pack_key = ? AND version = ?', key, version);
  }

  list(): PackSummary[] {
    return this.s.db
      .all<Row>('SELECT * FROM packs_versions')
      .map(toDetail)
      .sort((a, b) => a.name.localeCompare(b.name, 'fr') || a.key.localeCompare(b.key) || compareSemver(b.version, a.version))
      .map(summary);
  }

  get(key: string, version: string): PackDetail {
    const r = this.row(key, version);
    if (!r) throw new PosError('NOT_FOUND', `Pack d’éléments introuvable : ${key} ${version}.`);
    return toDetail(r);
  }

  /**
   * Enregistre une version (jamais de remplacement) : le geste local (création, import) se journalise sous `packs.record`
   * (pack complet, sans chemin ni lecture à refaire) puis écrit par `applyRecord`, le même chemin que le rejeu des autres
   * postes. Un seul instant pour la ligne et l'opération : les autres postes la reprennent à l'identique (concordance).
   */
  private commit(pack: ElementPack, origin: PackOrigin, summaryText: string, source: PackSource | null): PackDetail {
    // Paramètres validés une fois ici : c'est leur forme qui est journalisée, écrite à l'origine et rejouée ailleurs.
    const params = packsParams['packs.record'].parse({
      key: pack.key,
      version: pack.version,
      name: pack.name,
      description: pack.description,
      author: pack.author,
      createdAt: pack.createdAt,
      software: pack.software,
      checksum: pack.checksum,
      content: pack.content,
      origin,
      source,
      summary: summaryText,
    });
    // Appel imbriqué (installation d'une extension, `extensions.install`, chemin local) : l'opération de premier niveau
    // reste locale, comme avant ; seul un geste direct de la bibliothèque se journalise sous `packs.record`.
    if (this.s.callInfo().depth === 0) this.s.journalUnder('packs.record', params);
    const at = this.s.now();
    this.s.atInstant(at, () => this.applyRecord(params));
    return this.get(pack.key, pack.version);
  }

  /**
   * Rejeu d'un pack reçu d'un autre poste (`packs.record`, jamais appelée directement : garde du dispatcher). Écrit au nom
   * du compte auteur de l'opération, à son heure.
   */
  record(p: PackRecordParams): { key: string; version: string } {
    this.applyRecord(p);
    return { key: p.key, version: p.version };
  }

  /**
   * Chemin unique d'écriture d'une version de pack (geste local et rejeu). Une version présente à l'identique ne change
   * rien (rejeu répété) ; présente avec un autre contenu : refus, la version n'est jamais remplacée. Heure et auteur sont
   * ceux de l'opération (`now()` et `actor` suivent le rejeu).
   */
  private applyRecord(p: PackRecordParams): void {
    this.s.tx(() => {
      const existing = this.row(p.key, p.version);
      if (existing) {
        if (existing.checksum === p.checksum) return;
        throw new PosError('CONFLICT', `La version ${p.version} du pack « ${p.key} » existe déjà dans l’espace : elle n’est jamais remplacée. Choisissez une autre version ou un autre nom court.`);
      }
      this.s.db.run(
        `INSERT INTO packs_versions (pack_key, version, name, description, author, created_at, software, checksum, content, origin, added_at, added_by, source)
         VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
        p.key,
        p.version,
        p.name,
        p.description,
        p.author,
        p.createdAt,
        JSON.stringify(p.software),
        p.checksum,
        JSON.stringify(p.content),
        p.origin,
        this.s.now(),
        this.s.actor.name,
        p.source ? JSON.stringify(p.source) : null,
      );
      this.s.record({
        projectId: null,
        entityKind: PACK_ENTITY,
        entityId: `${p.key}@${p.version}`,
        action: p.origin,
        data: p.source ? { checksum: p.checksum, summary: p.summary, source: p.source } : { checksum: p.checksum, summary: p.summary },
      });
    });
  }

  async create(p: {
    methodKey: string;
    methodVersion: string;
    key: string;
    version: string;
    name: string;
    description?: string | undefined;
    author?: string | undefined;
    workflows: string[];
    forms: string[];
    templates: { templateId: string; versionId?: string | undefined }[];
  }): Promise<PackDetail> {
    if (p.workflows.length + p.forms.length + p.templates.length === 0) {
      throw new PosError('VALIDATION', 'Choisissez au moins un jeu de statuts, un formulaire ou une référence de modèle.');
    }
    if (this.row(p.key, p.version)) {
      throw new PosError('CONFLICT', `La version ${p.version} du pack « ${p.key} » existe déjà : choisissez une version supérieure.`);
    }
    const def = this.s.methods.get(p.methodKey, p.methodVersion).definition;
    const refs: TemplateRef[] = [];
    for (const t of p.templates) {
      const detail = await this.app.call('documents.getTemplate', { templateId: t.templateId });
      const v = t.versionId
        ? detail.versions.find((x) => x.id === t.versionId)
        : [...detail.versions].filter((x) => x.status === 'published').sort((a, b) => b.version - a.version)[0] ?? detail.versions[detail.versions.length - 1];
      if (!v) throw new PosError('NOT_FOUND', `Aucune version du modèle « ${detail.name} ».`);
      if (!refs.some((r) => r.sha256 === v.sha256)) refs.push({ sha256: v.sha256, name: detail.name, format: detail.format });
    }
    const content = contentFromMethod(def, { workflows: p.workflows, forms: p.forms }, refs);
    const issues = contentIssues(content);
    if (issues.length) throw new PosError('VALIDATION', 'Les éléments choisis ne forment pas un pack cohérent.', issues);
    const pack = buildElementPack(
      {
        key: p.key,
        version: p.version,
        name: p.name,
        description: p.description ?? '',
        author: p.author ?? '',
        createdAt: this.s.now(),
        software: { name: this.app.info().name, version: this.s.appVersion },
      },
      content,
      checksumOf,
    );
    return this.commit(pack, 'created', `Pack d’éléments « ${pack.name} » v${pack.version} créé depuis ${def.name} ${def.version}`, null);
  }

  export(p: { key: string; version: string; path: string; overwrite?: boolean | undefined }): { path: string; checksum: string; bytes: number; replaced: boolean } {
    const d = this.get(p.key, p.version);
    // Destination contrôlée par l'aide commune des exports (R-41) : jamais dans l'espace ; remplacement atomique
    // seulement s'il a été confirmé (`overwrite`, venu de `shell.chooseSaveTarget`) ; `CONFLICT` sinon.
    const target = prepareExportTarget(p.path, {
      workspaceDir: this.s.info.directory,
      overwrite: p.overwrite,
      what: 'Le pack d’éléments exporté',
      example: PATH_EXAMPLE,
    });
    const pack: ElementPack = buildElementPack(
      { key: d.key, version: d.version, name: d.name, description: d.description, author: d.author, createdAt: d.createdAt, software: d.software },
      d.content,
      checksumOf,
    );
    const text = serializeElementPack(pack);
    const written = writeExportFile(target, text, `Impossible d’écrire le fichier du pack : ${target.path}`);
    this.s.tx(() =>
      this.s.record({
        projectId: null,
        entityKind: PACK_ENTITY,
        entityId: `${d.key}@${d.version}`,
        action: 'exported',
        // Nom du fichier seul : aucun chemin local du poste dans l'historique, qui part avec les sauvegardes (MC11-G-2) ;
        // le remplacement confirmé d'un fichier existant y est tracé (R-41).
        data: {
          file: basename(written.path),
          checksum: pack.checksum,
          summary: `Pack d’éléments « ${d.name} » v${d.version} exporté (fichier « ${basename(written.path)} »${written.replaced ? ', fichier existant remplacé' : ''})`,
          ...(written.replaced ? { replaced: true } : {}),
        },
      }),
    );
    return { path: written.path, checksum: pack.checksum, bytes: written.size, replaced: written.replaced };
  }

  private readFile(path: string): { abs: string; pack: ElementPack } {
    const abs = requireAbsolute(path, PATH_EXAMPLE);
    if (!existsSync(abs) || !statSync(abs).isFile()) throw new PosError('NOT_FOUND', `Fichier introuvable : ${abs}`);
    if (statSync(abs).size > ELEMENT_PACK_MAX_BYTES) throw new PosError('VALIDATION', `Le fichier dépasse la taille maximale d’un pack d’éléments (${ELEMENT_PACK_MAX_BYTES / 1024} Kio).`);
    let text: string;
    try {
      text = readFileSync(abs, 'utf8');
    } catch (e) {
      throw new PosError('INTERNAL', `Impossible de lire le fichier : ${(e as Error).message}`);
    }
    return { abs, pack: parseElementPack(text, checksumOf) };
  }

  private stateOf(pack: ElementPack): { state: PackFileState; message: string } {
    const existing = this.row(pack.key, pack.version);
    if (!existing) return { state: 'absent', message: `La version ${pack.version} du pack « ${pack.key} » sera ajoutée à la bibliothèque, à côté des autres versions.` };
    if (existing.checksum === pack.checksum) return { state: 'identical', message: 'Cette version est déjà dans la bibliothèque à l’identique : l’import ne changera rien.' };
    return {
      state: 'conflict',
      message: `La version ${pack.version} du pack « ${pack.key} » existe déjà avec un autre contenu : elle ne sera jamais remplacée. Importez une copie sous un autre nom court.`,
    };
  }

  private suggestKey(key: string): string {
    const taken = new Set(this.s.db.all<{ pack_key: string }>('SELECT DISTINCT pack_key FROM packs_versions').map((r) => r.pack_key));
    const base = `${key}_copie`.slice(0, 74);
    let candidate = base;
    for (let i = 2; taken.has(candidate); i++) candidate = `${base}_${i}`;
    return candidate;
  }

  read(path: string): PackFilePreview {
    const { abs, pack } = this.readFile(path);
    const { state, message } = this.stateOf(pack);
    const { format: _f, formatVersion: _v, content, ...meta } = pack;
    return {
      path: resolve(abs),
      pack: { ...meta, content, counts: { workflows: content.workflows.length, forms: content.forms.length, templates: content.templates.length } },
      state,
      stateMessage: message,
      installedVersions: this.s.db
        .all<{ version: string }>('SELECT version FROM packs_versions WHERE pack_key = ?', pack.key)
        .map((r) => r.version)
        .sort((a, b) => compareSemver(b, a)),
      suggestedKey: state === 'conflict' ? this.suggestKey(pack.key) : null,
    };
  }

  import(p: {
    path: string;
    checksum: string;
    targetKey?: string | undefined;
    via?: { extensionId: string; extensionVersion: string } | undefined;
  }): { detail: PackDetail; created: boolean } {
    const { abs, pack: read } = this.readFile(p.path);
    if (read.checksum !== p.checksum) throw new PosError('CONFLICT', 'Le fichier a changé depuis son aperçu : relisez-le avant de l’importer.');
    // Copie sous une autre clé : l'enveloppe change, son empreinte est recalculée (elle couvre la clé, M2-G-6).
    const pack: ElementPack =
      p.targetKey && p.targetKey !== read.key
        ? buildElementPack(
            { key: p.targetKey, version: read.version, name: read.name, description: read.description, author: read.author, createdAt: read.createdAt, software: read.software },
            read.content,
            checksumOf,
          )
        : read;
    const { state } = this.stateOf(pack);
    if (state === 'identical') return { detail: this.get(pack.key, pack.version), created: false };
    if (state === 'conflict') {
      throw new PosError(
        'CONFLICT',
        p.via
          ? `La version ${pack.version} du pack « ${pack.key} » existe déjà avec un autre contenu : l’extension « ${p.via.extensionId} » ne la remplace pas.`
          : `La version ${pack.version} du pack « ${pack.key} » existe déjà avec un autre contenu : elle n’est pas remplacée. Importez une copie sous un autre nom court.`,
      );
    }
    const copyNote = pack.key !== read.key ? ` (copie de « ${read.key} »)` : '';
    const source: PackSource | null = p.via ? { kind: 'extension', extensionId: p.via.extensionId, extensionVersion: p.via.extensionVersion } : null;
    const from = source ? `par l’extension « ${source.extensionId} » version ${source.extensionVersion}` : `depuis le fichier « ${basename(abs)} »`;
    return { detail: this.commit(pack, 'imported', `Pack d’éléments « ${pack.name} » v${pack.version} importé${copyNote} ${from}`, source), created: true };
  }

  /** Situation des modèles référencés : correspondance exacte par empreinte, sinon modèles de même nom (au choix). */
  async resolveTemplates(key: string, version: string): Promise<TemplateRefResolution[]> {
    const d = this.get(key, version);
    if (d.content.templates.length === 0) return [];
    const summaries = await this.app.call('documents.listTemplates', { includeArchived: true });
    const details: TemplateDetail[] = [];
    for (const t of summaries) details.push(await this.app.call('documents.getTemplate', { templateId: t.id }));
    const candidates = (t: TemplateDetail): TemplateCandidate[] =>
      t.versions.map((v) => ({ templateId: t.id, templateName: t.name, versionId: v.id, version: v.version, status: v.status }));
    const norm = (s: string) => s.trim().toLocaleLowerCase('fr');
    return d.content.templates.map((ref) => {
      let match: TemplateCandidate | null = null;
      for (const t of details) for (const c of candidates(t)) if (!match && t.versions.find((v) => v.id === c.versionId)!.sha256 === ref.sha256) match = c;
      const sameName = match ? [] : details.filter((t) => norm(t.name) === norm(ref.name)).map((t) => candidates(t).sort((a, b) => b.version - a.version)[0]!).filter(Boolean);
      return { ref, match, sameName };
    });
  }
}
