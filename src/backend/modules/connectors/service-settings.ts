/**
 * Connecteurs — réglages d'une connexion : création, modification, archivage, secret, politique, liens et inspection d'un fichier (US-053).
 */
import { extname, isAbsolute } from 'node:path';
import type { CalendarConfig, ConnectorComparisonReset, ConnectorKind, ConnectorInspection, ConnectorPolicyInput, ConnectorRemoteTest, ConnectorSummary, RemoteConfig, SpreadsheetConfig } from '../../../core/contracts/api/connectors';
import type { Project } from '../../../core/contracts/entities';
import { PosError, errorMessages } from '../../../core/contracts/errors';
import { connectorActivatable, configProblems, connectorTargets, REKEYED_BASE } from '../../../core/connectors';
import { newId } from '../../../core/domain/ids';
import { usageProblem } from './usable';
import { sourceOf } from './sources/index';
import { SOURCE_ID_COLUMN, descriptorHeaders } from '../../../core/connectors/descriptor';
import { jsonEqual } from '../../../core/domain/canonical';
import { findType } from '../../../core/domain/method-model';
import { importTargets, suggestMapping } from '../../../core/imports';
import { icsTable } from '../../../core/imports/ics';
import { locationOf } from '../../shared/location';
import { isWithinDirectory } from '../../util/paths';
import { parseJson } from '../../util/json';
import { requireRev } from '../core/errors';
import { hostOf, originOf } from '../../../core/providers/endpoint';
import { bindSecret } from '../../../core/providers/secret-binding';
import { keyTokenPartsProblem, packKeyToken } from '../../../core/connectors/key-token';
import { packSessionKey, sessionKeyPartsProblem } from '../../../core/connectors/session-key';
import type { OAuthBrowser } from './oauth-browser';
import { twoWayAgendaAt } from './agenda/places';
import { ofTrashedProject } from './trashed';
import { remoteProbe, remoteProblems } from './remote';
import { DEFAULT_SHEET_NAME, EXCHANGE_FORMAT_MESSAGE, exchangeFormat, readExchange } from './files';
import { plural } from '../../../core/domain/text';
import { brokenConfigText, storedConfig, CONNECTOR_ENTITY, type Config, HASHED_PREFIX, INCOMING_MANUAL, type LinkRow, SOURCE_MANUAL, type StoredPolicy, accountOf, calendarSheet, fileNameOf, incomingCalendar, isSourceKind, linkKeyId, linkKeyName, pathPart, readIncomingCalendar } from './service-support';
import { ConnectorServiceBase } from './service-base';

/** Couche des réglages du service des connecteurs (voir `service.ts`). */
export abstract class ConnectorSettings extends ConnectorServiceBase {
  setSecret(p: { id: string; secret: string; apiKey?: string | undefined; appToken?: string | undefined }): ConnectorSummary {
    const r = this.row(p.id);
    if (r.transport !== 'webdav') throw new PosError('VALIDATION', 'Seule une connexion réseau a un secret.');
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    const remote = this.remoteOf(r)!;
    const origin = originOf(remote.url);
    if (!origin) throw new PosError('VALIDATION', 'Adresse du serveur illisible : corrigez-la avant d’enregistrer le secret.');
    // « Clé et jeton » (CONN-JT2) : la clé d'API est exigée avec le jeton (`secret`) pour ce genre, refusée pour les autres ;
    // les deux parties sont rangées en **une** valeur (une seule entrée au coffre : un effacement efface tout).
    const keyToken = remote.auth === 'key-token';
    if (keyToken && p.apiKey === undefined) throw new PosError('VALIDATION', 'Cette connexion attend deux secrets : la clé d’API et le jeton. Saisissez les deux. Rien n’est enregistré.');
    if (!keyToken && p.apiKey !== undefined) throw new PosError('VALIDATION', 'Seule une connexion « clé d’API et jeton » reçoit une clé d’API. Rien n’est enregistré.');
    // « Clé d'accès personnelle » (D-347) : la clé (`secret`) et le jeton d'application facultatif, en une valeur.
    const sessionKey = remote.auth === 'session-key';
    if (!sessionKey && p.appToken !== undefined) throw new PosError('VALIDATION', 'Seule une connexion « clé d’accès personnelle » reçoit un jeton d’application. Rien n’est enregistré.');
    const partsProblem = keyToken ? keyTokenPartsProblem(p.apiKey!, p.secret) : sessionKey ? sessionKeyPartsProblem(p.secret, p.appToken ?? null) : null;
    if (partsProblem) throw new PosError('VALIDATION', `${partsProblem} Rien n’est enregistré.`);
    const value = keyToken ? packKeyToken(p.apiKey!, p.secret) : sessionKey ? packSessionKey(p.secret, p.appToken ?? null) : p.secret;
    // Refus explicite si le poste ne chiffre pas (coffre du poste) : jamais écrit en clair. Lié à l'origine et à
    // l'identifiant (R1-M-1) : jamais envoyé à un autre serveur ni pour un autre compte.
    this.secrets.set(`connectors/${r.id}`, bindSecret(value, origin, accountOf(remote)));
    this.s.tx(() =>
      this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_set', data: { ref: 'Connecteur', title: r.label, summary: `Secret de la connexion « ${r.label} » enregistré dans le coffre du poste (jamais dans l’Espace de travail)` } }),
    );
    return this.get(r.id);
  }

  clearSecret(p: { id: string }): ConnectorSummary {
    const r = this.row(p.id);
    // Sans le secret du client, les jetons ne se renouvellent plus : ils partent avec lui.
    if (this.remoteOf(r)?.auth === 'oauth2') this.toolLogins.forget(r.id);
    if (this.secrets.delete(`connectors/${r.id}`)) {
      this.s.tx(() => this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_cleared', data: { ref: 'Connecteur', title: r.label, summary: `Secret de la connexion « ${r.label} » effacé du coffre du poste` } }));
    }
    return this.get(r.id);
  }

  /** Ouvre la page de connexion de l'outil (D-585) : la règle d'usage exige https avant tout envoi. */
  async toolConnect(id: string, browser: OAuthBrowser | null): Promise<ConnectorSummary> {
    const r = this.row(id);
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée.');
    this.assertUsable(r);
    const t = this.toolTarget(r);
    if (!t) throw new PosError('VALIDATION', 'Cette connexion emploie un secret enregistré : elle n’a pas de page de connexion.');
    const problems = remoteProblems(t.remote);
    if (problems.length) throw new PosError('VALIDATION', problems.join(' '));
    await this.toolLogins.connect(t, browser);
    return this.get(r.id);
  }

  toolDisconnect(id: string): ConnectorSummary {
    const r = this.row(id);
    this.toolLogins.forget(r.id);
    this.s.tx(() => this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'secret_cleared', data: { ref: 'Connecteur', title: r.label, summary: `Connexion « ${r.label} » déconnectée de l’outil : jetons effacés du coffre du poste` } }));
    return this.get(r.id);
  }

  async testRemote(id: string): Promise<ConnectorRemoteTest> {
    const r = this.row(id);
    this.assertUsable(r);
    const remote = this.remoteOf(r);
    if (!remote) throw new PosError('VALIDATION', 'Cette connexion utilise un fichier local : aucun serveur à tester.');
    const at = this.s.now();
    const source = this.isSource(r);
    if (source) this.sourceContext(r, remote, null);
    try {
      // Source : un `GET` de la première page (module de la source), jamais `PROPFIND`.
      const raw = source ? await sourceOf(remote.kind)!.probe(this.sourceContext(r, remote, await this.accessOf(r))) : await remoteProbe(remote, this.secretOf(r));
      const steps = raw.map((x) => ({ ...x, detail: this.scrub(r.id, x.detail) }));
      const failed = steps.find((x) => !x.ok);
      return { ok: !failed, at, steps, error: failed ? failed.detail : null };
    } catch (e) {
      const message = this.scrub(r.id, errorMessages(e).join(' '));
      return { ok: false, at, steps: [{ label: 'Serveur', ok: false, detail: message }], error: message };
    }
  }

  setPolicy(p: { id: string; rev: number; policy: ConnectorPolicyInput }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      this.assertUsable(r);
      if (incomingCalendar(this.config(r)) && p.policy.mode !== 'confirm') throw new PosError('VALIDATION', INCOMING_MANUAL);
      if (this.isSource(r) && p.policy.mode !== 'confirm') throw new PosError('VALIDATION', SOURCE_MANUAL);
      const stored: StoredPolicy | null = p.policy.mode === 'policy' ? { ...p.policy, configuredBy: this.s.actor.name, configuredById: this.s.actor.id, configuredAt: this.s.now(), scope: this.scopeOf(r) } : null;
      this.s.db.run('UPDATE connector_connections SET policy = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', stored ? JSON.stringify(stored) : null, this.s.now(), this.s.actor.name, r.id);
      const what = stored
        ? `application par politique — ${[stored.toProject ? `report dans le projet${stored.createItems ? ' (créations comprises)' : ' (sans création)'}` : null, stored.toFile ? 'réécriture du fichier' : null].filter(Boolean).join(', ') || 'aucune écriture'} ; opérations sensibles toujours confirmées`
        : 'confirmation de chaque synchronisation';
      this.s.record({ projectId: r.project_id, entityKind: CONNECTOR_ENTITY, entityId: r.id, action: 'policy_set', data: { ref: 'Connecteur', title: r.label, summary: `Politique d’écriture de « ${r.label} » : ${what}`, policy: stored } });
    });
    return this.get(p.id);
  }

  /**
   * « Réinitialiser la comparaison de cette connexion » (CF-FINALISATION T1 = CF-Tb ; fiche `connecteurs-familles` §2.20 point
   * 5 et §3.5 ; corrections C3 et C4 de la relecture du moment A) : sortie d'une clé de comparaison absente, indéchiffrable sur
   * ce poste ou d'un autre identifiant que les liens (refus `linkKeyMissing` de `linkFingerprint`). Action d'administration
   * (`access/catalog.ts`), confirmée à l'écran. Dans l'ordre, rien n'étant changé avant la transaction sauf l'effacement d'une
   * entrée illisible :
   * 1. source seulement (`VALIDATION`), connexion active (`IMMUTABLE`), règle d'usage ; révision contrôlée **avant** toute
   *    lecture du coffre (`CONFLICT`) ;
   * 2. aucun coffre en service → refus `vaultUnavailable` ; coffre verrouillé → `vaultLocked` tel quel (invite, rejeu) ;
   *    fichier du coffre illisible ou autre erreur → remonte telle quelle ;
   * 3. clé indéchiffrable (`INTERNAL` dont `details.key` est cette clé) → entrée **effacée** : elle n'est jamais nécessaire ;
   * 4. clé lisible : si aucune base n'est d'un autre identifiant de clé → refus `linkKeyPresent` (rien à réinitialiser) ;
   *    sinon (`linkKeyMismatch`) → réinitialisation, la clé présente gardée (C3) ;
   * 5. clé absente sans aucune base en empreinte → refus `nothingToReset` (l'analyse tirera une clé ; choix de la session T1,
   *    à confirmer) ;
   * 6. transaction : révision contrôlée de nouveau ; chaque champ de chaque base marqué `rekeyed` (liens gardés, aucun objet
   *    touché) ; `rev + 1` ; historique par l'action `updated` existante, sans clé, identifiant de clé, empreinte ni valeur (C4).
   * Aucune clé n'est tirée : l'analyse suivante en tire une (aucune base `hmac1:` ne reste). Rend `{ id, rev, reset }`.
   */
  rekeyLinks(p: { id: string; rev: number }): ConnectorComparisonReset {
    const r = this.row(p.id);
    if (!this.isSource(r)) throw new PosError('VALIDATION', 'Seule une source d’enregistrements a une clé de comparaison : rien à réinitialiser.');
    if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
    this.assertUsable(r);
    requireRev(Number(r.rev), p.rev);
    const name = linkKeyName(r.id);
    if (!this.secrets.available())
      throw new PosError(
        'VALIDATION',
        'Aucun coffre à mots de passe n’est en service sur ce poste : la comparaison d’une source garde sa clé dans ce coffre. Ouvrez « Coffre à mots de passe » pour en créer ou en déclarer un. Rien n’est réinitialisé.',
        { vaultUnavailable: true, vaultMissing: true },
      );
    const links = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', r.id);
    const hashedBases = links.flatMap((l) => Object.values(parseJson<Record<string, unknown>>(l.base, {})).filter((v): v is string => typeof v === 'string' && v.startsWith(HASHED_PREFIX)));
    let unreadable = false;
    let key: string | null = null;
    try {
      key = this.secrets.get(name);
    } catch (e) {
      if (!(PosError.is(e) && e.code === 'INTERNAL' && (e.details as { key?: unknown } | undefined)?.key === name)) throw e;
      unreadable = true;
    }
    if (key !== null) {
      const own = `${HASHED_PREFIX}${linkKeyId(key)}:`;
      if (!hashedBases.some((v) => !v.startsWith(own)))
        throw new PosError('VALIDATION', 'La clé de comparaison de cette connexion est présente et lisible : rien à réinitialiser.', { linkKeyPresent: true });
    } else if (!unreadable && hashedBases.length === 0) {
      throw new PosError(
        'VALIDATION',
        'Aucun lien de cette connexion n’est gardé en empreinte : la prochaine analyse tirera une clé de comparaison neuve. Rien n’est réinitialisé.',
        { nothingToReset: true },
      );
    }
    // Entrée indéchiffrable sur ce poste : effacée avant la transaction (elle ne sert plus ; une transaction refusée ensuite
    // laisse une clé absente, d'où la même sortie).
    if (unreadable) this.secrets.delete(name);
    return this.s.tx((): ConnectorComparisonReset => {
      const cur = this.row(p.id);
      requireRev(Number(cur.rev), p.rev);
      const now = this.s.now();
      const rows = this.s.db.all<LinkRow>('SELECT * FROM connector_links WHERE connection_id = ? ORDER BY entry_key', cur.id);
      for (const l of rows) {
        const base = parseJson<Record<string, unknown>>(l.base, {});
        const marked = Object.fromEntries(Object.keys(base).map((k) => [k, REKEYED_BASE]));
        this.s.db.run('UPDATE connector_links SET base = ? WHERE connection_id = ? AND entry_key = ?', JSON.stringify(marked), cur.id, l.entry_key);
      }
      this.s.db.run('UPDATE connector_connections SET rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?', now, this.s.actor.name, cur.id);
      this.s.record({
        projectId: cur.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: cur.id,
        action: 'updated',
        data: {
          ref: 'Connecteur',
          title: cur.label,
          summary: `Comparaison de la connexion « ${cur.label} » réinitialisée : ${plural(rows.length, 'lien à comparer', 'liens à comparer')} de nouveau ; les champs qui diffèrent seront à arbitrer.`,
        },
      });
      return { id: cur.id, rev: Number(cur.rev) + 1, reset: rows.length };
    });
  }

  /**
   * Contrôles communs à la création et à la modification d'une connexion. `twin` : connexion d'un autre emplacement qui a ce même fichier
   * (`exchange-place.ts`). `kept` : fichier déjà réglé et inchangé, qui n'est pas touché.
   */
  protected validate(project: Project, kind: ConnectorKind, filePath: string, cfg: Config, selfId: string | null, remote: RemoteConfig | null = null, { twin = null, kept = false }: { twin?: string | null; kept?: boolean } = {}): void {
    const issues: string[] = [];
    // Source d'enregistrements (CF1a) : ni format de fichier d'échange ni feuille ; identifiant distant et colonnes du descripteur.
    const source = !!remote && isSourceKind(remote.kind);
    if (remote) {
      issues.push(...remoteProblems(remote));
      if (remote.kind === 'caldav' && kind !== 'calendar') issues.push('Une connexion CalDAV porte un agenda, pas un tableur d’échange.');
      if (remote.kind === 'caldav' && !connectorActivatable('caldav')) issues.push('Le connecteur CalDAV n’est pas encore testé : il ne peut pas être utilisé.');
      // D-586 : un agenda sortant retire les événements qu'il ne connaît pas ; il ne partage pas un agenda relié dans les deux sens.
      const held = remote.kind === 'caldav' ? twoWayAgendaAt(this.s.db, remote.url) : null;
      if (held) issues.push(`Cet agenda est déjà relié dans les deux sens par la liaison « ${held.label} »${ofTrashedProject(this.s, held.project_id)} : retirez-la d’abord, ou choisissez un autre agenda.`);
      if (!source && kind === 'spreadsheet' && 'spreadsheet' in cfg && exchangeFormat(filePath) === 'xlsx' && !cfg.spreadsheet.sheet) {
        issues.push('Classeur distant : nommez la feuille synchronisée (elle ne peut pas être lue avant la première analyse).');
      }
    } else if (!isAbsolute(filePath)) issues.push('Choisissez un fichier par son chemin complet.');
    const ext = extname(pathPart(filePath)).toLowerCase();
    if (kind === 'spreadsheet' && !source && !exchangeFormat(filePath)) issues.push(EXCHANGE_FORMAT_MESSAGE);
    if (kind === 'spreadsheet' && 'spreadsheet' in cfg && cfg.spreadsheet.sheet && (source || exchangeFormat(filePath) !== 'xlsx')) {
      issues.push('Le choix d’une feuille ne vaut que pour un classeur Excel (.xlsx) : retirez-le ou choisissez un classeur.');
    }
    if (source && 'spreadsheet' in cfg) {
      if (cfg.spreadsheet.idColumn !== SOURCE_ID_COLUMN) issues.push(`La colonne des identifiants d’une source est « ${SOURCE_ID_COLUMN} » (identifiant distant de chaque enregistrement).`);
      const d = remote!.source ? this.usage.descriptorOf?.(remote!.source.descriptor)?.descriptor : undefined;
      if (d) {
        const headers = descriptorHeaders(d);
        for (const f of cfg.spreadsheet.fields) {
          if (!headers.includes(f.column)) issues.push(`La colonne « ${f.column} » n’est pas lue par ce connecteur (colonnes : ${headers.slice(1).join(', ')}).`);
        }
      }
    }
    if (kind === 'calendar' && remote?.kind !== 'caldav' && ext !== '.ics') issues.push('L’agenda est un fichier iCalendar (extension .ics).');
    if (!remote && !kept && isWithinDirectory(this.s.info.directory, filePath)) issues.push('Le fichier d’échange doit être hors du dossier de l’Espace de travail (celui-ci est géré par Project OS).');
    const same = this.s.db
      .all<{ id: string; project_id: string; label: string; file_path: string; transport: string; remote: string | null }>('SELECT id, project_id, label, file_path, transport, remote FROM connector_connections WHERE archived_at IS NULL')
      // Même fichier : chacun « dans » l'autre, selon la règle commune (chemin réel, casse sous Windows) ; même adresse
      // distante. Source (CF1a) : la **même** source seulement (même adresse de base, même genre, même descripteur et mêmes valeurs).
      .find((c) => {
        if (c.id === selfId) return false;
        // Un fichier d'un autre emplacement n'est pas touché d'ici : son serveur est peut-être coupé (D-490).
        if (!remote) return c.id === twin || (!kept && c.transport !== 'webdav' && locationOf(c.file_path) === locationOf(filePath) && isWithinDirectory(c.file_path, filePath) && isWithinDirectory(filePath, c.file_path));
        if (c.transport !== 'webdav' || c.file_path !== filePath) return false;
        const other = parseJson<{ kind?: unknown; source?: unknown } | null>(c.remote ?? 'null', null);
        if (!source && !isSourceKind(other?.kind)) return true;
        return other?.kind === remote.kind && jsonEqual(other?.source ?? null, remote.source ?? null);
      });
    if (same) {
      const by = `par la connexion « ${same.label} »${ofTrashedProject(this.s, same.project_id)}`;
      issues.push(source ? `Cette source est déjà lue ${by} : une source n’appartient qu’à une connexion.` : `Ce fichier est déjà utilisé ${by} : un fichier n’appartient qu’à une connexion.`);
    }
    if (kind === 'spreadsheet') {
      if (!('spreadsheet' in cfg)) issues.push('Décrivez les correspondances du tableur d’échange.');
      else {
        const def = this.s.projects.methodOf(project);
        const type = findType(def, cfg.spreadsheet.typeKey);
        if (!type) issues.push(`Le type « ${cfg.spreadsheet.typeKey} » n’existe pas dans la méthode du projet.`);
        else issues.push(...configProblems(def, type, cfg.spreadsheet));
      }
    } else if (!('calendar' in cfg)) issues.push('Décrivez les événements de l’agenda.');
    else if (cfg.calendar.direction === 'incoming') {
      if (remote) issues.push(INCOMING_MANUAL);
      const def = this.s.projects.methodOf(project);
      const type = findType(def, cfg.calendar.typeKey);
      if (!type) issues.push(`Le type « ${cfg.calendar.typeKey} » n’existe pas dans la méthode du projet.`);
      else issues.push(...configProblems(def, type, calendarSheet(cfg.calendar)));
      const headers = icsTable('').table.headers;
      if (cfg.calendar.fields.some((f) => !headers.includes(f.column))) issues.push('Associez uniquement une colonne proposée par le lecteur iCalendar.');
    } else if (!Object.values(cfg.calendar.include).some(Boolean)) issues.push('Choisissez au moins un genre d’événement à exporter.');
    if (issues.length) throw new PosError('VALIDATION', 'La connexion est incomplète ou invalide.', issues.map((message) => ({ message })));
  }

  protected configOf(kind: ConnectorKind, p: { spreadsheet?: SpreadsheetConfig | undefined; calendar?: CalendarConfig | undefined }): Config {
    if (kind === 'spreadsheet') {
      if (p.calendar) throw new PosError('VALIDATION', 'Une connexion à un tableur ne décrit pas d’agenda.');
      // Revue R3-K (demande 4) : sans correspondances, refus expliqué, jamais une erreur interne.
      if (!p.spreadsheet) throw new PosError('VALIDATION', 'Décrivez les correspondances du tableur d’échange (type d’objet, colonnes, système maître).');
      return { spreadsheet: p.spreadsheet };
    }
    if (p.spreadsheet) throw new PosError('VALIDATION', 'Une connexion à un agenda ne décrit pas de correspondances de tableur.');
    if (!p.calendar) throw new PosError('VALIDATION', 'Décrivez les événements de l’agenda exportés.');
    return { calendar: p.calendar };
  }

  /**
   * Classeur XLSX : la feuille synchronisée est toujours enregistrée (revue NOUVEAU-D-2), pour ne jamais passer sur une
   * autre feuille si l'ordre des onglets change. Sans feuille choisie : la première du classeur existant, sinon le nom
   * par défaut d'un nouveau classeur ; classeur illisible : rien n'est choisi, l'analyse le demandera.
   */
  protected withSheet(cfg: Config, filePath: string, remote: RemoteConfig | null = null): Config {
    if (remote || !('spreadsheet' in cfg) || cfg.spreadsheet.sheet || exchangeFormat(filePath) !== 'xlsx') return cfg;
    let sheet: string | null = null;
    try {
      const read = readExchange(filePath, false);
      sheet = read ? (read.workbook?.sheet ?? null) : DEFAULT_SHEET_NAME;
    } catch {
      sheet = null;
    }
    return sheet ? { spreadsheet: { ...cfg.spreadsheet, sheet } } : cfg;
  }

  create(p: {
    projectId: string;
    kind: ConnectorKind;
    label: string;
    filePath?: string | undefined;
    remote?: RemoteConfig | undefined;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }, twin: string | null = null): ConnectorSummary {
    const id = newId();
    const remote = p.remote ?? null;
    if (remote && p.filePath) throw new PosError('VALIDATION', 'Une connexion utilise un fichier local ou un serveur, pas les deux.');
    if (!remote && !p.filePath) throw new PosError('VALIDATION', 'Choisissez le fichier d’échange, ou décrivez le serveur.');
    // Seul un connecteur testé est choisi (R-26) et seule une forme traitée par la version est rangée : règle d'usage
    // (tranche CF0, `usable.ts`), qui remplace le seul contrôle de l'entrée du catalogue ; motif précis rendu.
    const problem = usageProblem(p.kind, remote, { ...(p.spreadsheet ? { spreadsheet: p.spreadsheet } : {}), ...(p.calendar ? { calendar: p.calendar } : {}) }, this.usage);
    if (problem) throw new PosError('VALIDATION', problem);
    const filePath = remote ? remote.url.trim() : p.filePath!;
    const storedRemote = remote ? { ...remote, url: remote.url.trim() } : null;
    this.s.tx(() => {
      const project = this.s.projects.get(p.projectId);
      this.s.projects.assertWritable(project);
      const cfg = this.withSheet(this.configOf(p.kind, p), filePath, storedRemote);
      this.validate(project, p.kind, filePath, cfg, null, storedRemote, { twin });
      const now = this.s.now();
      const who = this.s.actor.name;
      this.s.db.run(
        `INSERT INTO connector_connections (id, project_id, kind, label, file_path, config, rev, created_at, created_by, updated_at, updated_by, transport, remote)
         VALUES (?, ?, ?, ?, ?, ?, 1, ?, ?, ?, ?, ?, ?)`,
        id,
        project.id,
        p.kind,
        p.label.trim(),
        filePath,
        JSON.stringify(cfg),
        now,
        who,
        now,
        who,
        storedRemote ? 'webdav' : 'file',
        storedRemote ? JSON.stringify(storedRemote) : null,
      );
      this.s.record({
        projectId: project.id,
        entityKind: CONNECTOR_ENTITY,
        entityId: id,
        action: 'created',
        data: {
          ref: 'Connecteur',
          title: p.label.trim(),
          summary: `Connexion « ${p.label.trim()} » créée (${p.kind === 'spreadsheet' ? 'tableur d’échange' : 'agenda'} : ${fileNameOf(filePath)}${storedRemote ? ` sur le serveur ${hostOf(filePath)}` : ''})`,
          config: cfg,
          // Nom du fichier seulement : le chemin complet est propre au poste et l'historique est commun (MC88-M-3).
          fileName: fileNameOf(filePath),
        },
      });
    });
    return this.get(id);
  }

  update(p: {
    id: string;
    rev: number;
    label?: string | undefined;
    filePath?: string | undefined;
    remote?: RemoteConfig | undefined;
    spreadsheet?: SpreadsheetConfig | undefined;
    calendar?: CalendarConfig | undefined;
  }, twin: string | null = null): ConnectorSummary {
    let dropSecret = false;
    this.s.tx(() => {
      const r = this.row(p.id);
      if (r.transport === 'webdav' ? p.filePath !== undefined : p.remote !== undefined) {
        throw new PosError('VALIDATION', 'Le transport d’une connexion ne change pas (fichier local ou serveur) : créez une nouvelle connexion.');
      }
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) throw new PosError('IMMUTABLE', 'Cette connexion est retirée : elle ne se modifie plus.');
      const project = this.s.projects.get(r.project_id);
      this.s.projects.assertWritable(project);
      const before = this.config(r);
      // Réglages abîmés (D-854) : à fournir de nouveau, jamais remplacés d'office ; un type devenu illisible n'est pas un type changé.
      const broken = !storedConfig(r);
      if (broken && !p.spreadsheet && !p.calendar) throw new PosError('VALIDATION', brokenConfigText(r.label));
      let cfg = p.spreadsheet || p.calendar ? this.configOf(r.kind, p) : before;
      if ('calendar' in cfg && 'calendar' in before) {
        const oldIncoming = incomingCalendar(before), nextIncoming = incomingCalendar(cfg);
        if ((!!oldIncoming !== !!nextIncoming || (oldIncoming?.typeKey !== nextIncoming?.typeKey && !(broken && oldIncoming?.typeKey === ''))) &&
          (this.lastSync(r.id, 'applied') || this.s.db.get('SELECT 1 FROM connector_links WHERE connection_id = ? LIMIT 1', r.id))) {
          throw new PosError('VALIDATION', 'Le sens et le type d’un agenda déjà synchronisé ne changent pas : créez une nouvelle connexion.');
        }
        if (nextIncoming && oldIncoming?.typeKey === nextIncoming.typeKey && nextIncoming.valueMappings === undefined && oldIncoming?.valueMappings) {
          cfg = { calendar: { ...nextIncoming, valueMappings: oldIncoming.valueMappings } };
        }
      }
      // Correspondances de valeurs (NOUVEAU-J-6) : une modification qui ne les mentionne pas les garde ; seule une
      // modification qui fournit `valueMappings` les remplace (un objet vide les retire explicitement).
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.valueMappings === undefined && before.spreadsheet.valueMappings && cfg.spreadsheet.typeKey === before.spreadsheet.typeKey) {
        cfg = { spreadsheet: { ...cfg.spreadsheet, valueMappings: before.spreadsheet.valueMappings } };
      }
      if ('spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && !(broken && before.spreadsheet.typeKey === '') && this.lastSync(r.id, 'applied')) {
        throw new PosError('VALIDATION', 'Le type d’objet d’une connexion déjà synchronisée ne change pas : créez une nouvelle connexion.');
      }
      const remote = p.remote ? { ...p.remote, url: p.remote.url.trim() } : this.remoteOf(r);
      const previousRemote = this.remoteOf(r);
      // Genre d'une connexion déjà synchronisée (D-CF-12 ; CF-Ta, relecture 2 de la construction, défaut 1) : une source garde
      // ses bases en empreinte, un fichier en clair ; passer de l'un à l'autre ferait comparer des valeurs à des empreintes
      // (« tout a changé »). Même règle que le sens et le type d'un agenda.
      if (isSourceKind(previousRemote?.kind) !== isSourceKind(remote?.kind) &&
        (this.lastSync(r.id, 'applied') || this.s.db.get('SELECT 1 FROM connector_links WHERE connection_id = ? LIMIT 1', r.id))) {
        throw new PosError('VALIDATION', 'Le genre d’une connexion déjà synchronisée ne change pas (source d’enregistrements ou fichier) : créez une nouvelle connexion.');
      }
      // Le secret ne suit jamais un changement d'hôte (ou d'identifiant) sans être ressaisi (revue du moment C, m2).
      dropSecret = !!previousRemote && !!remote && (originOf(previousRemote.url) !== originOf(remote.url) || accountOf(previousRemote) !== accountOf(remote));
      // Règle d'usage (tranche CF0) sur les valeurs **après fusion** avec la connexion rangée : une modification qui
      // corrige une forme rangée invalide est acceptée ; une modification qui la laisse invalide, même d'un libellé, est
      // refusée. La configuration rangée est relue telle quelle (JSON de la base, jamais validé à la lecture).
      const mergedRemote = p.remote ? remote : r.transport === 'webdav' ? (parseJson<unknown>(r.remote ?? 'null', null) ?? {}) : null;
      const mergedConfig = p.spreadsheet || p.calendar ? cfg : parseJson<unknown>(r.config, null);
      const problem = usageProblem(r.kind, mergedRemote, mergedConfig, this.usage);
      if (problem) throw new PosError('VALIDATION', problem);
      const filePath = remote ? remote.url : (p.filePath ?? r.file_path);
      const label = p.label?.trim() ?? r.label;
      const kept = filePath === r.file_path;
      cfg = this.withSheet(cfg, filePath, remote);
      this.validate(project, r.kind, filePath, cfg, r.id, remote, { twin, kept });
      this.s.db.run(
        'UPDATE connector_connections SET label = ?, file_path = ?, config = ?, remote = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        label,
        filePath,
        JSON.stringify(cfg),
        remote ? JSON.stringify(remote) : null,
        this.s.now(),
        this.s.actor.name,
        r.id,
      );
      // Type changé (connexion jamais synchronisée) : les correspondances de valeurs de l'ancien type ne s'appliquent plus.
      const droppedValueMappings =
        'spreadsheet' in cfg && 'spreadsheet' in before && cfg.spreadsheet.typeKey !== before.spreadsheet.typeKey && !!before.spreadsheet.valueMappings && Object.keys(before.spreadsheet.valueMappings).length > 0 && !cfg.spreadsheet.valueMappings;
      const what = [
        label !== r.label ? 'nom' : null,
        filePath !== r.file_path ? 'fichier' : null,
        JSON.stringify(cfg) !== JSON.stringify(before) ? 'correspondances' : null,
        droppedValueMappings ? 'correspondances de valeurs de l’ancien type retirées' : null,
        dropSecret && this.storedSecret(r.id) !== null ? 'serveur ou identifiant changé : secret effacé du coffre, à ressaisir' : null,
      ].filter(Boolean);
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'updated',
        data: { ref: 'Connecteur', title: label, summary: `Connexion « ${label} » modifiée${what.length ? ` (${what.join(', ')})` : ''}`, config: cfg, fileName: fileNameOf(filePath) },
      });
    });
    if (dropSecret) {
      try {
        this.secrets.delete(`connectors/${p.id}`);
        this.toolLogins.forget(p.id);
      } catch {
        /* coffre illisible : le secret n'est plus utilisé avec la nouvelle adresse */
      }
    }
    return this.get(p.id);
  }

  archive(p: { id: string; rev: number; reason: string }): ConnectorSummary {
    this.s.tx(() => {
      const r = this.row(p.id);
      requireRev(Number(r.rev), p.rev);
      if (r.archived_at) return;
      const now = this.s.now();
      this.s.db.run(
        'UPDATE connector_connections SET archived_at = ?, archived_by = ?, archive_reason = ?, rev = rev + 1, updated_at = ?, updated_by = ? WHERE id = ?',
        now,
        this.s.actor.name,
        p.reason.trim(),
        now,
        this.s.actor.name,
        r.id,
      );
      this.s.record({
        projectId: r.project_id,
        entityKind: CONNECTOR_ENTITY,
        entityId: r.id,
        action: 'archived',
        data: { ref: 'Connecteur', title: r.label, summary: `Connexion « ${r.label} » retirée — motif : « ${p.reason.trim()} » (objets, fichier et historique conservés)`, reason: p.reason.trim() },
      });
    });
    try {
      this.secrets.delete(`connectors/${p.id}`);
      this.secrets.delete(linkKeyName(p.id));
      this.toolLogins.forget(p.id);
    } catch {
      /* coffre illisible : la connexion reste retirée, le secret ne sert plus */
    }
    return this.get(p.id);
  }

  /* -------------------------------------------------------------------------------- Préparation */

  inspect(p: { projectId: string; typeKey: string; filePath?: string | undefined; sheet?: string | undefined; sourceKind?: 'spreadsheet' | 'calendar' | undefined }): ConnectorInspection {
    const project = this.s.projects.get(p.projectId);
    const def = this.s.projects.methodOf(project);
    const type = findType(def, p.typeKey);
    if (!type) throw new PosError('VALIDATION', `Le type « ${p.typeKey} » n’existe pas dans la méthode du projet.`);
    const targets = connectorTargets(def, type);
    const problems: string[] = [];
    let file: ConnectorInspection['file'] = null;
    if (p.sourceKind === 'calendar') {
      const headers = icsTable('').table.headers;
      let hasStatus = false;
      if (p.sheet) problems.push('Un agenda ne contient pas de feuille de calcul.');
      if (p.filePath) {
        try {
          const read = readIncomingCalendar(p.filePath);
          problems.push(...read.problems);
          hasStatus = read.table.rows.some((r) => !!r.cells[7]);
          file = { path: p.filePath, exists: true, format: 'ics', headers, dataRows: read.table.rows.length, sheets: [], sheet: null };
        } catch (e) { problems.push(...errorMessages(e)); }
      }
      const suggested = suggestMapping(headers, importTargets(def, type), type.titleLabel);
      const fields = headers.map((column, i) => ({ column, target: suggested[i]!, master: 'file' as const }))
        .filter((f) => f.column !== 'UID' && f.target !== '' && f.target !== 'ref' && (f.target !== 'state' || hasStatus));
      return { type: { key: type.key, label: type.label }, targets, file,
        suggestion: { typeKey: type.key, idColumn: 'UID', fields }, problems };
    }
    let suggestion: SpreadsheetConfig = {
      typeKey: type.key,
      idColumn: 'Référence',
      fields: targets.map((t) => ({ target: t.key, column: t.label, master: 'project' as const })),
    };
    if (p.filePath) {
      try {
        // En-tête reconnu sous une éventuelle ligne de titre : libellés des champs et colonne des références proposée.
        const read = readExchange(p.filePath, false, p.sheet, ['Référence', ...importTargets(def, type).map((t) => t.label), ...(type.titleLabel ? [type.titleLabel] : [])]);
        file = {
          path: p.filePath,
          exists: !!read,
          format: read?.format ?? exchangeFormat(p.filePath) ?? 'csv',
          headers: read?.table.headers ?? [],
          dataRows: read?.table.rows.length ?? 0,
          sheets: read?.workbook?.sheets ?? [],
          sheet: read?.workbook?.sheet ?? null,
        };
        if (read && read.table.headers.length) {
          const suggested = suggestMapping(read.table.headers, importTargets(def, type), type.titleLabel);
          const idColumn = read.table.headers[suggested.indexOf('ref')] ?? 'Référence';
          const fields = read.table.headers
            .map((h, i) => ({ target: suggested[i]!, column: h, master: 'project' as const }))
            .filter((f) => f.target !== '' && f.target !== 'ref');
          suggestion = { typeKey: type.key, idColumn, fields };
          if (!fields.some((f) => f.target === 'title')) problems.push('Aucune colonne n’a été reconnue comme titre : associez-en une.');
        }
      } catch (e) {
        problems.push(...errorMessages(e));
      }
    }
    return { type: { key: type.key, label: type.label }, targets, file, suggestion, problems };
  }
}
