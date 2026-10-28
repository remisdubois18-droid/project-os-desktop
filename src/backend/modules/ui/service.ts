/**
 * Service du module « ui » (chantier U, lot U3 ; ADR-U1 v3) : préférences d'interface du compte courant et modèles.
 * - clé du compte : `local` en espace individuel ; identifiant du compte en espace d'équipe (auteur au rejeu) ; aucune
 *   sans compte choisi ;
 * - poste synchronisé avec un autre compte (§4.3) : pour un appel direct seulement, l'écriture dans l'espace est
 *   refusée (aucune opération que le point refuserait) et l'interface garde la disposition sur le poste ; au rejeu,
 *   aucune garde de poste ;
 * - préférences personnelles : dernière écriture gagne, sans événement (§4.4, §5) ; modèles d'équipe : contrôle de
 *   révision et un événement au Journal (§4.5).
 */
import { PosError } from '../../../core/contracts/errors';
import type { UiPreferenceEntry, UiResults, UiTemplate } from '../../../core/contracts/api/ui';
import {
  documentFitsScope,
  MAX_DOCUMENT_BYTES,
  readDocument,
  type HomeLayout,
  type MenuLayout,
  type UiDocument,
} from '../../../core/ui/layout';
import { providedHome, providedMenu } from '../../../core/ui/templates';
import type { SyncNode } from '../../../core/contracts/api/sync';
import type { ModuleContext } from '../types';

export type Target = 'workspace' | 'station';

interface PrefRow {
  scope: string;
  data: string;
  rev: number;
  updated_at: string;
}

interface TemplateRow {
  id: string;
  name: string;
  data: string;
  rev: number;
  published_by: string;
  published_by_name: string;
  published_at: string;
  retired_at: string | null;
}

/**
 * Décision « espace ou poste » (ADR-U1 v3 §4.3 ; MC71-UC-1, UC-3) : au rejeu, jamais de garde de poste ; pour un appel
 * direct, écriture dans l'espace si l'espace est individuel, d'équipe sans inscription au point, ou si le poste est
 * inscrit et que son jeton appartient à ce compte ; sinon (titulaire autre ou non confirmé, coffre indisponible), sur le
 * poste seulement.
 */
export function writeTarget(input: { team: boolean; replayed: boolean; key: string; node: Pick<SyncNode, 'state' | 'tokenAccountId'> | null }): Target {
  if (!input.team || input.replayed) return 'workspace';
  const node = input.node;
  if (!node || node.state === 'individual' || node.state === 'not-registered') return 'workspace';
  if (node.state === 'registered' && node.tokenAccountId === input.key) return 'workspace';
  return 'station';
}

/** Vrai si l'espace a été créé nettement avant l'installation du module (fait servant au modèle par défaut, §6.1). */
export function existedBeforeModule(workspaceCreatedAt: string, installedAt: string): boolean {
  return Date.parse(installedAt) - Date.parse(workspaceCreatedAt) > EXISTED_BEFORE_MS;
}

/** Écart minimal entre la création de l'espace et l'installation du module pour dire que l'espace « existait avant ». */
const EXISTED_BEFORE_MS = 60_000;

export class UiService {
  constructor(private readonly ctx: ModuleContext) {}

  private get s() {
    return this.ctx.requireSession();
  }

  /** Clé du compte et mode de l'espace (lecture `access.status`, toujours permise). */
  private async account(): Promise<{ team: boolean; key: string | null }> {
    const status = await this.ctx.app.call('access.status');
    if (!status.team) return { team: false, key: 'local' };
    if (this.s.callInfo().replayed) return { team: true, key: this.s.actor.id };
    return { team: true, key: status.currentAccount?.id ?? null };
  }

  /** Où écrire pour ce compte sur ce poste (§4.3, lecture `sync.node`, toujours permise). */
  private async target(team: boolean, key: string): Promise<Target> {
    const replayed = this.s.callInfo().replayed;
    if (!team || replayed) return writeTarget({ team, replayed, key, node: null });
    return writeTarget({ team, replayed, key, node: await this.ctx.app.call('sync.node') });
  }

  private requireKey(key: string | null): string {
    if (!key) throw new PosError('FORBIDDEN', 'Choisissez votre compte pour enregistrer votre disposition.');
    return key;
  }

  private checkDocument(scope: string, data: UiDocument): string {
    if (!documentFitsScope(scope, data)) throw new PosError('VALIDATION', `Ce document ne convient pas à la portée « ${scope} ».`);
    const json = JSON.stringify(data);
    if (Buffer.byteLength(json, 'utf8') > MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', 'Disposition trop grande (64 Kio au plus).');
    return json;
  }

  async getPreferences(): Promise<UiResults['ui.getPreferences']> {
    const { team, key } = await this.account();
    if (!key) return { accountKey: null, writesTo: null, entries: [], localAvailable: false };
    const writesTo = await this.target(team, key);
    const fromWorkspace = this.s.db.all<PrefRow>('SELECT scope, data, rev, updated_at FROM ui_preferences WHERE account_key = ?', key);
    const fromStation =
      writesTo === 'station' ? this.s.db.all<PrefRow>('SELECT scope, data, 0 AS rev, updated_at FROM ui_station_preferences WHERE account_key = ?', key) : [];
    const byScope = new Map<string, { row: PrefRow; savedOn: Target }>();
    for (const row of fromWorkspace) byScope.set(row.scope, { row, savedOn: 'workspace' });
    for (const row of fromStation) byScope.set(row.scope, { row, savedOn: 'station' }); // la ligne du poste prime (§3.3)
    const entries: UiPreferenceEntry[] = [];
    for (const [scope, { row, savedOn }] of byScope) {
      const data = readDocument(scope, row.data);
      if (data) entries.push({ scope, data, rev: row.rev, updatedAt: row.updated_at, savedOn } as UiPreferenceEntry);
    }
    const localAvailable =
      team && fromWorkspace.length === 0 && !!this.s.db.get<{ n: number }>("SELECT COUNT(*) AS n FROM ui_preferences WHERE account_key = 'local'")?.n;
    return { accountKey: key, writesTo, entries: entries.sort((a, b) => a.scope.localeCompare(b.scope)), localAvailable };
  }

  private upsert(key: string, scope: string, json: string): { rev: number; updatedAt: string } {
    const now = this.s.now();
    const prev = this.s.db.get<{ rev: number }>('SELECT rev FROM ui_preferences WHERE account_key = ? AND scope = ?', key, scope);
    const rev = (prev?.rev ?? 0) + 1;
    this.s.db.run(
      `INSERT INTO ui_preferences (account_key, scope, data, rev, updated_at) VALUES (?, ?, ?, ?, ?)
       ON CONFLICT (account_key, scope) DO UPDATE SET data = excluded.data, rev = excluded.rev, updated_at = excluded.updated_at`,
      key,
      scope,
      json,
      rev,
      now,
    );
    return { rev, updatedAt: now };
  }

  private async writableKey(): Promise<string> {
    const { team, key } = await this.account();
    const k = this.requireKey(key);
    if ((await this.target(team, k)) === 'station') {
      throw new PosError(
        'FORBIDDEN',
        'Votre disposition ne peut être enregistrée dans l’espace que sur un poste synchronisé avec votre compte. Elle est gardée sur ce poste seulement.',
      );
    }
    return k;
  }

  async setPreferences(scope: string, data: UiDocument): Promise<UiResults['ui.setPreferences']> {
    const json = this.checkDocument(scope, data);
    const key = await this.writableKey();
    const r = this.s.tx(() => this.upsert(key, scope, json));
    return { scope, ...r };
  }

  async resetPreferences(scope: string): Promise<UiResults['ui.resetPreferences']> {
    const { team, key } = await this.account();
    const k = this.requireKey(key);
    if ((await this.target(team, k)) === 'station') {
      this.s.db.run('DELETE FROM ui_station_preferences WHERE account_key = ? AND scope = ?', k, scope);
    } else {
      this.s.tx(() => this.s.db.run('DELETE FROM ui_preferences WHERE account_key = ? AND scope = ?', k, scope));
    }
    return { scope };
  }

  async setStationPreferences(scope: string, data: UiDocument): Promise<UiResults['ui.setStationPreferences']> {
    const json = this.checkDocument(scope, data);
    const { team, key } = await this.account();
    const k = this.requireKey(key);
    // Une ligne du poste ne sert que si l'espace refuse l'écriture de ce compte sur ce poste (MC73-UA-9).
    if ((await this.target(team, k)) === 'workspace') {
      throw new PosError('VALIDATION', 'Sur ce poste, votre disposition s’enregistre dans l’espace : utilisez l’enregistrement ordinaire.');
    }
    const now = this.s.now();
    this.s.db.run(
      `INSERT INTO ui_station_preferences (account_key, scope, data, updated_at) VALUES (?, ?, ?, ?)
       ON CONFLICT (account_key, scope) DO UPDATE SET data = excluded.data, updated_at = excluded.updated_at`,
      k,
      scope,
      json,
      now,
    );
    return { scope, updatedAt: now };
  }

  async adoptTemplate(from: string): Promise<UiResults['ui.adoptTemplate']> {
    const { team } = await this.account();
    const key = await this.writableKey();
    const docs: [string, UiDocument][] = [];
    if (from === 'personne-seule' || from === 'essentiel' || from === 'complet') {
      docs.push(['menu', providedMenu(from, { team })], ['home', providedHome(from)]);
    } else if (from === 'local') {
      for (const row of this.s.db.all<PrefRow>("SELECT scope, data, rev, updated_at FROM ui_preferences WHERE account_key = 'local'")) {
        const doc = readDocument(row.scope, row.data);
        if (doc) docs.push([row.scope, doc]);
      }
      if (docs.length === 0) throw new PosError('NOT_FOUND', 'Aucune disposition de l’espace individuel à reprendre.');
    } else {
      const t = this.templateRow(from.slice('team:'.length));
      if (!t || t.retired_at) throw new PosError('NOT_FOUND', 'Ce modèle d’équipe n’est plus proposé.');
      const data = parseTemplateData(t.data);
      if (data.menu) docs.push(['menu', { ...data.menu, base: from }]);
      if (data.home) docs.push(['home', { ...data.home, base: from }]);
    }
    this.s.tx(() => {
      for (const [scope, doc] of docs) this.upsert(key, scope, this.checkDocument(scope, doc));
    });
    return { scopes: docs.map(([scope]) => scope) };
  }

  private templateRow(id: string): TemplateRow | undefined {
    return this.s.db.get<TemplateRow>('SELECT * FROM ui_team_templates WHERE id = ?', id);
  }

  private toTemplate(t: TemplateRow): UiTemplate {
    const data = parseTemplateData(t.data);
    return {
      ref: `team:${t.id}`,
      name: t.name,
      kind: 'team',
      rev: t.rev,
      publishedBy: t.published_by_name,
      publishedAt: t.published_at,
      menu: data.menu ?? null,
      home: data.home ?? null,
    };
  }

  async listTemplates(): Promise<UiResults['ui.listTemplates']> {
    const { team } = await this.account();
    const provided: UiTemplate[] = (['personne-seule', 'essentiel', 'complet'] as const).map((ref) => ({
      ref,
      name: ref === 'personne-seule' ? 'Personne seule' : ref === 'essentiel' ? 'Essentiel' : 'Complet',
      kind: 'provided',
      rev: null,
      publishedBy: null,
      publishedAt: null,
      menu: providedMenu(ref, { team }),
      home: providedHome(ref),
    }));
    const teamTemplates = this.s.db
      .all<TemplateRow>('SELECT * FROM ui_team_templates WHERE retired_at IS NULL ORDER BY name')
      .map((t) => this.toTemplate(t));
    const installed = this.s.db.get<{ value: string }>("SELECT value FROM ui_meta WHERE key = 'installed_at'")?.value;
    const ws = await this.ctx.app.call('workspace.current');
    const existedBeforeUi = installed && ws ? existedBeforeModule(ws.createdAt, installed) : null;
    return { existedBeforeUi, templates: [...provided, ...teamTemplates] };
  }

  publishTeamTemplate(p: { id?: string | undefined; rev?: number | undefined; name: string; data: { menu?: UiDocument | undefined; home?: UiDocument | undefined } }): UiTemplate {
    if (p.data.menu && p.data.menu.format !== 'project-os/ui-menu') throw new PosError('VALIDATION', 'Le menu du modèle n’est pas une disposition de menu.');
    if (p.data.home && p.data.home.format !== 'project-os/ui-home') throw new PosError('VALIDATION', 'La page « Mon travail » du modèle n’est pas une disposition de « Mon travail ».');
    if (!p.data.menu && !p.data.home) throw new PosError('VALIDATION', 'Un modèle d’équipe contient au moins le menu ou « Mon travail ».');
    const json = JSON.stringify(p.data);
    if (Buffer.byteLength(json, 'utf8') > 2 * MAX_DOCUMENT_BYTES) throw new PosError('VALIDATION', 'Modèle trop grand.');
    const s = this.s;
    return s.tx(() => {
      const now = s.now();
      let id = p.id;
      if (id) {
        const cur = this.templateRow(id);
        if (!cur || cur.retired_at) throw new PosError('NOT_FOUND', 'Modèle d’équipe introuvable.');
        if (cur.rev !== p.rev) throw new PosError('CONFLICT', 'Ce modèle a été modifié entre-temps : rechargez-le.');
        s.db.run(
          'UPDATE ui_team_templates SET name = ?, data = ?, rev = rev + 1, published_by = ?, published_by_name = ?, published_at = ? WHERE id = ?',
          p.name,
          json,
          s.actor.id,
          s.actor.name,
          now,
          id,
        );
      } else {
        id = s.newEntityId();
        s.db.run(
          'INSERT INTO ui_team_templates (id, name, data, rev, published_by, published_by_name, published_at) VALUES (?, ?, ?, 1, ?, ?, ?)',
          id,
          p.name,
          json,
          s.actor.id,
          s.actor.name,
          now,
        );
      }
      s.record({ projectId: null, entityKind: 'ui_template', entityId: id, action: 'ui.template.published', data: { summary: `Modèle d’équipe « ${p.name} » publié` } });
      return this.toTemplate(this.templateRow(id)!);
    });
  }

  retireTeamTemplate(p: { id: string; rev: number; reason?: string | undefined }): UiResults['ui.retireTeamTemplate'] {
    const s = this.s;
    return s.tx(() => {
      const cur = this.templateRow(p.id);
      if (!cur || cur.retired_at) throw new PosError('NOT_FOUND', 'Modèle d’équipe introuvable.');
      if (cur.rev !== p.rev) throw new PosError('CONFLICT', 'Ce modèle a été modifié entre-temps : rechargez-le.');
      const now = s.now();
      s.db.run('UPDATE ui_team_templates SET retired_at = ?, retired_reason = ?, rev = rev + 1 WHERE id = ?', now, p.reason ?? null, p.id);
      s.record({
        projectId: null,
        entityKind: 'ui_template',
        entityId: p.id,
        action: 'ui.template.retired',
        data: { summary: `Modèle d’équipe « ${cur.name} » retiré${p.reason ? ` : ${p.reason}` : ''}` },
      });
      return { id: p.id, retiredAt: now };
    });
  }
}

function parseTemplateData(json: string): { menu?: MenuLayout; home?: HomeLayout } {
  const out: { menu?: MenuLayout; home?: HomeLayout } = {};
  try {
    const raw = JSON.parse(json) as { menu?: unknown; home?: unknown };
    const menu = raw.menu ? readDocument('menu', JSON.stringify(raw.menu)) : null;
    const home = raw.home ? readDocument('home', JSON.stringify(raw.home)) : null;
    if (menu && menu.format === 'project-os/ui-menu') out.menu = menu;
    if (home && home.format === 'project-os/ui-home') out.home = home;
  } catch {
    // modèle illisible : proposé vide (rien n'est effacé)
  }
  return out;
}
