/**
 * Création ou modification d'une connexion (UC-39) : projet, genre (tableur d'échange ou agenda), nom, fichier choisi
 * par le dialogue natif ; pour un tableur (CSV ou classeur XLSX, écart EC-30 : feuille synchronisée) : type d'objet,
 * colonne des références, et pour chaque champ la colonne et le système maître (Project OS ou le fichier), proposés
 * puis modifiables ; pour un agenda : événements exportés.
 * Rien n'est synchronisé à la création : la première synchronisation passe par l'analyse puis la confirmation.
 * Transport (lot P2) : fichier sur ce poste, ou le même fichier sur un serveur WebDAV (adresse, authentification,
 * identifiant ; le secret se saisit ensuite et reste dans le coffre du poste).
 * Source d'enregistrements (tranche CF1a, fiche `connecteurs-familles` §3.2, point 11) : « Un outil (GLPI, Jira…) », choisi dès
 * « Que voulez-vous relier ? », ouvre ce formulaire avec `tool`. L'envoi passe par `sourceCreateRequest` (sens entrant,
 * maîtres « la source », colonne des identifiants distants) et rien d'autre.
 */
import { useEffect, useId, useRef, useState } from 'react';
import {
  CONNECTOR_DEFAULT_SHEET,
  SOURCE_REMOTE_KINDS,
  type OutgoingCalendarConfig,
  type ConnectorInspection,
  type ConnectorKind,
  type ConnectorMaster,
  type ConnectorSummary,
  type ConnectorTransport,
  type RemoteKind,
  type SourceRemoteKind,
  type SpreadsheetConfig,
  type WebdavAuth,
} from '../../../core/contracts/api/connectors';
import { remoteKindSlot, type SourceValues } from './sources/registry';
import { offeredSourceKinds, restDescriptorsOffered, sourceAddressHint, sourceCreateRequest } from './sources/source-choice';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { loadGenerations } from '../../api/load-generations';
import { neverChanges } from '../../api/refresh';
import { ReadFailed } from '../../components/query-state';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { SOURCE_MASTER_LABEL, SYNC_KIND_LABELS, SYNC_MASTER_LABELS } from './labels';
import { AUTH_LABELS } from '../../../core/connectors/auth-labels';
import { descriptorHeaders, type RestSourceDescriptor } from '../../../core/connectors/descriptor';
import { plural } from '../../components/text';

interface FieldRow {
  target: string;
  label: string;
  enabled: boolean;
  column: string;
  master: ConnectorMaster;
}

const isWorkbook = (path: string) => /\.xlsx$/i.test(path.trim());

/**
 * Lignes de correspondance : celles de la connexion existante, sinon celles proposées. Pour une source (`readable` : les
 * colonnes que son descripteur lit), une colonne proposée d'office n'est cochée que si la source la lit : sans cela, la
 * première validation serait refusée.
 */
export function rowsFrom(inspection: ConnectorInspection, config: SpreadsheetConfig | null, readable?: readonly string[]): FieldRow[] {
  const chosen = config ?? inspection.suggestion;
  return inspection.targets.map((t) => {
    const f = chosen.fields.find((x) => x.target === t.key);
    const column = f?.column ?? t.label;
    // « Statut » d'un outil n'est pas proposé d'office : sans correspondance de valeurs, toutes les lignes seraient en erreur (D-50).
    const offered = !!config || !readable || (readable.includes(column) && t.key !== 'state');
    return { target: t.key, label: t.label, enabled: !!f && offered, column, master: f?.master ?? 'project' };
  });
}

/** Explication si « Statut » d'un outil est coché sans correspondance de valeurs (vide si rien à dire). */
export function stateMappingNotice(
  rows: readonly Pick<FieldRow, 'target' | 'enabled'>[],
  valueMappings: SpreadsheetConfig['valueMappings'] | undefined,
  isSource: boolean,
): string | null {
  if (!isSource || !rows.some((r) => r.target === 'state' && r.enabled)) return null;
  return Object.keys(valueMappings?.state ?? {}).length > 0
    ? null
    : 'Pour synchroniser le statut, indiquez d’abord comment les valeurs de l’outil correspondent aux états du projet.';
}

/** Introduction du formulaire : un outil lu par son API, ou un fichier. */
export function connectionIntro(isSource: boolean): string {
  return isSource
    ? 'Connexion à un outil de gestion : l’adresse de l’outil et un jeton. Rien n’est synchronisé à la création ; chaque synchronisation est analysée puis confirmée.'
    : 'Échange par un fichier que vous choisissez : aucun réseau ni compte. Rien n’est synchronisé à la création ; chaque synchronisation est analysée puis confirmée.';
}

/** Aide sous le choix du genre : une source est entrante et en lecture seule, jamais « bidirectionnelle ». */
export function genreHint(kind: ConnectorKind, incoming: boolean, isSource: boolean): string {
  if (kind === 'spreadsheet') {
    return isSource
      ? 'Entrant : les enregistrements de l’outil vers les objets du projet, après analyse et confirmation ; l’outil n’est jamais modifié sans votre accord.'
      : 'Bidirectionnel : chaque champ a un système maître ; les conflits sont tranchés un à un.';
  }
  return incoming ? 'Entrant : événements individuels vers les objets du projet, après analyse et confirmation ; fichier conservé à l’identique.' : 'Sortant : Project OS est maître ; échéances, jalons et réunions, lisibles par les agendas courants.';
}

/** Aide sous le choix de l'emplacement. */
export function transportHint(transport: ConnectorTransport, isSource: boolean): string {
  if (isSource) return 'Connecteur testé sur serveur simulé ; compatibilité avec votre outil à vérifier par le test de connexion. L’outil n’est lu qu’à l’analyse et à l’application.';
  return transport === 'webdav'
    ? 'Connecteur testé sur serveur simulé ; compatibilité avec votre serveur à vérifier par le test de connexion. Le fichier est lu et écrit par le réseau seulement à l’analyse et à l’application.'
    : 'Aucun réseau ni compte.';
}

/** Authentifications proposées : celles du descripteur de l'outil choisi (jamais « Aucune »), sinon les trois d'un serveur de fichiers. */
export function authChoices(descriptor: Pick<RestSourceDescriptor, 'auth'> | undefined): WebdavAuth[] {
  return descriptor ? [...descriptor.auth] : ['basic', 'bearer', 'none'];
}

/** Le choix de la personne s'il est proposé, sinon la première authentification offerte. */
export function effectiveAuth(chosen: WebdavAuth, offered: readonly WebdavAuth[]): WebdavAuth {
  return offered.includes(chosen) ? chosen : offered[0] ?? chosen;
}

/** `tool` : nouvelle connexion à un outil (GLPI, Jira…) ; le genre et l'emplacement sont alors connus. */
export function ConnectionForm({ existing, tool = false, onDone, onCancel }: { existing?: ConnectorSummary; tool?: boolean; onDone: (c: ConnectorSummary) => void; onCancel: () => void }) {
  const uid = useId();
  const projects = useQuery(() => call('projects.list', { status: ['active'] }), []);
  /** Catalogue des connecteurs : outils et genres de source offerts. */
  const catalog = useQuery(() => call('connectors.catalog'), [], neverChanges);
  const [projectId, setProjectId] = useState(existing?.projectId ?? '');
  const [kind, setKind] = useState<ConnectorKind>(existing?.kind ?? 'spreadsheet');
  const [label, setLabel] = useState(existing?.label ?? '');
  const [filePath, setFilePath] = useState(existing?.filePath ?? '');
  const [transport, setTransport] = useState<ConnectorTransport>(existing?.transport ?? (tool ? 'webdav' : 'file'));
  /**
   * Protocole réseau : fichier sur WebDAV, ou collection d'agenda CalDAV (agenda seulement, mission 4). Typé sur tous les
   * genres du contrat (tranche CF0) : une connexion rangée d'un genre de source garde son genre ; seuls WebDAV et CalDAV
   * sont proposés à la création tant qu'aucune source n'est traitée.
   */
  const [remoteKind, setRemoteKind] = useState<RemoteKind>(existing?.remote?.kind ?? (tool ? 'rest' : 'webdav'));
  /** Valeurs d'une source REST (`remote.source`), saisies par son sous-formulaire (vide en CF0). */
  const [sourceValues, setSourceValues] = useState<SourceValues | null>(existing?.remote?.source ?? null);
  const SourceForm = transport === 'webdav' ? remoteKindSlot(remoteKind).Form : null;
  const isSource = transport === 'webdav' && (SOURCE_REMOTE_KINDS as readonly string[]).includes(remoteKind);
  /** Colonnes que lit l'outil choisi (le premier offert tant que rien n'est choisi) : seules proposées d'office. */
  const offered = isSource ? restDescriptorsOffered(catalog.data ?? []) : [];
  const sourceDescriptor = offered.find((d) => d.id === sourceValues?.descriptor) ?? offered[0];
  const readable = sourceDescriptor ? descriptorHeaders(sourceDescriptor) : undefined;
  const [authChosen, setAuth] = useState<WebdavAuth>(existing?.remote?.auth ?? 'basic');
  /** Authentifications que le descripteur choisi accepte (les trois pour un serveur de fichiers) ; la première est présélectionnée. */
  const authOffered = authChoices(isSource ? sourceDescriptor : undefined);
  const auth = effectiveAuth(authChosen, authOffered);
  const [username, setUsername] = useState(existing?.remote?.username ?? '');
  const [allowInsecure, setAllowInsecure] = useState(existing?.remote?.allowInsecure ?? false);
  const [timeoutSeconds, setTimeoutSeconds] = useState(existing?.remote?.timeoutSeconds ? String(existing.remote.timeoutSeconds) : '');
  const remoteInsecure = /^http:\/\//i.test(filePath.trim()) && !/^http:\/\/(localhost|127\.|\[::1\])/i.test(filePath.trim());
  const [typeKey, setTypeKey] = useState(existing?.typeKey ?? '');
  const [idColumn, setIdColumn] = useState(existing?.spreadsheet?.idColumn ?? 'Référence');
  /** Classeur XLSX : feuille synchronisée (celle d'un classeur existant, ou nom de la feuille d'un nouveau classeur). */
  const [sheet, setSheet] = useState(existing?.spreadsheet?.sheet ?? '');
  const [fields, setFields] = useState<FieldRow[] | null>(null);
  const [inspection, setInspection] = useState<ConnectorInspection | null>(null);
  const existingIncoming = existing?.calendar?.direction === 'incoming' ? existing.calendar : null;
  const [calendarDirection, setCalendarDirection] = useState<'incoming' | 'outgoing'>(existingIncoming ? 'incoming' : 'outgoing');
  const incoming = kind === 'calendar' && calendarDirection === 'incoming';
  const [calendar, setCalendar] = useState<OutgoingCalendarConfig>(existing?.calendar && existing.calendar.direction !== 'incoming' ? existing.calendar : { calendarName: '', include: { actions: true, milestones: true, meetings: true } });
  const [error, setError] = useState<ApiError | null>(null);
  /** Champs à synchroniser non lus : la connexion ne s'enregistre pas, elle perdrait ses correspondances. */
  const [unread, setUnread] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const touched = useRef(false);
  const snapshot = JSON.stringify([projectId, kind, label, filePath, transport, remoteKind, sourceValues, auth, username, allowInsecure, timeoutSeconds, typeKey, idColumn, sheet, fields, calendar, calendarDirection]);
  const savedSnapshot = useRef(snapshot);
  // Les suggestions chargées automatiquement ne sont pas une saisie à perdre, celles d'un outil comprises : `onChangeCapture` marque la vraie saisie (D-1317).
  if (!touched.current) savedSnapshot.current = snapshot;
  useDirtyGuard(() => touched.current && snapshot !== savedSnapshot.current);
  const cancel = () => { if (!busy) afterLeaveGuards(onCancel); };

  const detail = useQuery(() => (projectId ? call('projects.get', { id: projectId }) : Promise.resolve(null)), [projectId]);
  const types = detail.data?.method.definition.objectTypes ?? [];

  // Outil : le premier genre de source que le catalogue offre.
  useEffect(() => {
    const kinds = offeredSourceKinds(catalog.data ?? []);
    if (tool && kinds[0] && !kinds.some((k) => k === remoteKind)) setRemoteKind(kinds[0]);
  }, [tool, catalog.data, remoteKind]);
  useEffect(() => {
    if (!projectId && projects.data?.length === 1) setProjectId(projects.data[0]!.id);
  }, [projects.data, projectId]);
  useEffect(() => {
    if (detail.data && !typeKey) {
      const def = detail.data.method.definition;
      setTypeKey((def.objectTypes.find((t) => t.traits.includes('action')) ?? def.objectTypes[0])?.key ?? '');
    }
    if (detail.data && !calendar.calendarName) setCalendar((c) => ({ ...c, calendarName: detail.data!.project.name }));
  }, [detail.data, typeKey, calendar.calendarName]);

  // Tableur : cibles du type, et correspondances existantes (modification) ou proposées.
  const [inspections] = useState(loadGenerations);
  const inspect = async (path: string | null, sheetName?: string) => {
    if (!projectId || !typeKey) return;
    const isLatest = inspections.start();
    setError(null);
    // Autre type ou autre source : les champs du choix précédent ne valent plus, même si la lecture échoue.
    if (!path) setFields(null);
    try {
      const i = await call('connectors.inspect', { projectId, typeKey, ...(incoming ? { sourceKind: 'calendar' } : {}), ...(path ? { filePath: path } : {}), ...(path && sheetName ? { sheet: sheetName } : {}) });
      if (!isLatest()) return;
      setInspection(i);
      setUnread(null);
      // Classeur existant : la feuille lue est retenue explicitement (l'ordre des onglets peut changer ensuite).
      if (i.file?.sheet) setSheet(i.file.sheet);
      const keep: SpreadsheetConfig | null = existing?.typeKey === typeKey && !path
        ? incoming && existingIncoming ? { ...existingIncoming, idColumn: 'UID', fields: existingIncoming.fields.map((f) => ({ ...f, master: 'file' })) } : existing.spreadsheet : null;
      setFields(rowsFrom(i, keep, readable));
      if (!keep) setIdColumn(i.suggestion.idColumn);
    } catch (e) {
      if (!isLatest()) return;
      if (path) setError(toApiError(e));
      else setUnread(toApiError(e));
    }
  };
  useEffect(() => {
    if (kind === 'spreadsheet' || incoming) void inspect(null);
  }, [projectId, typeKey, kind, incoming, sourceDescriptor?.id]);
  // Fichier distant : jamais lu avant la première analyse ; les correspondances proposées viennent des champs du type.

  const choose = async (mode: 'open' | 'save') => {
    // Ouverture : CSV et classeurs ensemble ; nouveau fichier : le filtre choisi donne l'extension (CSV ou classeur).
    const filters =
      kind === 'spreadsheet'
        ? mode === 'open'
          ? [
              { name: 'Tableur (CSV ou Excel)', extensions: ['csv', 'xlsx'] },
              { name: 'Classeur Excel', extensions: ['xlsx'] },
              { name: 'Fichier CSV', extensions: ['csv'] },
            ]
          : [
              { name: 'Fichier CSV', extensions: ['csv'] },
              { name: 'Classeur Excel', extensions: ['xlsx'] },
            ]
        : [{ name: 'Agenda iCalendar', extensions: ['ics'] }];
    const path =
      mode === 'open'
        ? await call('shell.chooseFile', { title: 'Choisir le fichier d’échange', filters })
        : await call('shell.chooseSaveFile', { title: 'Nouveau fichier d’échange', filters });
    if (!path) return;
    touched.current = true;
    setFilePath(path);
    setSheet('');
    if ((kind === 'spreadsheet' || incoming) && mode === 'open') await inspect(path);
  };

  const mapped = kind === 'spreadsheet' || incoming;
  const stateNotice = fields ? stateMappingNotice(fields, existing?.typeKey === typeKey ? existing.spreadsheet?.valueMappings : undefined, isSource) : null;
  const setField = (target: string, patch: Partial<FieldRow>) => setFields((all) => all?.map((f) => (f.target === target ? { ...f, ...patch } : f)) ?? null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const spreadsheet: SpreadsheetConfig | undefined =
        kind === 'spreadsheet'
          ? {
              typeKey,
              idColumn: idColumn.trim(),
              fields: (fields ?? []).filter((f) => f.enabled).map((f) => ({ target: f.target, column: f.column.trim(), master: f.master })),
              // Les correspondances de valeurs (éditées dans l'analyse) sont conservées, jamais effacées ici (C-J-7).
              ...(existing?.spreadsheet?.valueMappings && existing.typeKey === typeKey ? { valueMappings: existing.spreadsheet.valueMappings } : {}),
              // Classeur : feuille toujours enregistrée, pour ne jamais changer de feuille si l'ordre des onglets change.
              ...(isWorkbook(filePath) ? { sheet: sheet.trim() ? sheet : CONNECTOR_DEFAULT_SHEET } : {}),
              // Sens d'une source rangée (tranche CF0) : gardé tel quel ; le service juge s'il est traité par la version.
              ...(existing?.spreadsheet?.direction ? { direction: existing.spreadsheet.direction } : {}),
            }
          : undefined;
      const payload = kind === 'spreadsheet' ? { spreadsheet: spreadsheet! } : incoming ? { calendar: {
        direction: 'incoming' as const, typeKey,
        fields: (fields ?? []).filter((f) => f.enabled).map((f) => ({ target: f.target, column: f.column.trim() })),
        ...(existingIncoming?.valueMappings && existingIncoming.typeKey === typeKey ? { valueMappings: existingIncoming.valueMappings } : {}),
      } } : { calendar };
      const where =
        transport === 'webdav'
          ? { remote: {
              // Un tableur n'est jamais sur CalDAV ; un genre de source rangé est gardé (le service juge s'il est traité).
              kind: kind === 'calendar' || remoteKind !== 'caldav' ? remoteKind : ('webdav' as const),
              url: filePath.trim(), auth, ...(username.trim() ? { username: username.trim() } : {}), ...(allowInsecure ? { allowInsecure } : {}), ...(timeoutSeconds.trim() ? { timeoutSeconds: Number(timeoutSeconds) } : {}),
              ...(remoteKind === 'rest' && sourceValues ? { source: sourceValues } : {}),
            } }
          : existing?.filePath === filePath
            ? {} // inchangé : pas renvoyé, le serveur du fichier peut être coupé
            : { filePath };
      const result = existing
        ? await call('connectors.update', { id: existing.id, rev: existing.rev, label: label.trim(), ...where, ...payload })
        : isSource
          ? // Source d'enregistrements : la requête exacte de `sourceCreateRequest`, et rien d'autre (sens, maîtres, identifiant).
            await call('connectors.create', sourceCreateRequest({
              projectId, label: label.trim(), typeKey, kind: remoteKind as SourceRemoteKind, url: filePath.trim(), auth,
              username: username.trim() || undefined, timeoutSeconds: timeoutSeconds.trim() ? Number(timeoutSeconds) : undefined, allowInsecure,
              source: sourceValues, fields: (fields ?? []).filter((f) => f.enabled).map((f) => ({ target: f.target, column: f.column.trim() })),
            }))
          : await call('connectors.create', { projectId, kind, label: label.trim(), ...where, ...payload });
      savedSnapshot.current = snapshot;
      onDone(result);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <section onChangeCapture={() => { touched.current = true; }} className="connectors-card" aria-labelledby={`${uid}-title`}>
      <h2 id={`${uid}-title`}>{existing ? `Modifier la connexion « ${existing.label} »` : tool ? 'Nouvelle connexion à un outil' : 'Nouvelle connexion'}</h2>
      <p className="muted">{connectionIntro(isSource)}</p>
      <div className="connectors-grid">
        <FormField label="Projet" htmlFor={`${uid}-project`} required>
          <select id={`${uid}-project`} value={projectId} disabled={!!existing} onChange={(e) => { setProjectId(e.target.value); setTypeKey(''); setFields(null); }}>
            <option value="">— Choisir —</option>
            {projects.data?.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Nom de la connexion" htmlFor={`${uid}-label`} required>
          <input id={`${uid}-label`} value={label} onChange={(e) => setLabel(e.target.value)} placeholder="Ex. Suivi partagé avec l’équipe" />
        </FormField>
      </div>
      {!existing && tool && (
        <>
          <p className="hint">{genreHint(kind, incoming, true)}</p>
          <p className="hint">{transportHint(transport, true)}</p>
        </>
      )}
      {!existing && !tool && (
        <fieldset className="connectors-fieldset">
          <legend>Genre de connecteur</legend>
          <div className="connectors-radios">
            {(['spreadsheet', 'calendar'] as ConnectorKind[]).map((k) => (
              <label key={k}>
                <input type="radio" name={`${uid}-kind`} checked={kind === k} onChange={() => { setKind(k); setFilePath(''); }} /> {SYNC_KIND_LABELS[k]}
              </label>
            ))}
          </div>
          <p className="hint">{genreHint(kind, incoming, false)}</p>
        </fieldset>
      )}
      {kind === 'calendar' && (
        <fieldset className="connectors-fieldset">
          <legend>Sens de l’agenda</legend>
          {(['outgoing', 'incoming'] as const).map((direction) => (
            <label key={direction} className="connectors-check">
              <input type="radio" name={`${uid}-direction`} checked={calendarDirection === direction} disabled={!!existing?.lastAppliedAt || !!existing?.linked}
                onChange={() => { setCalendarDirection(direction); setTransport('file'); setFilePath(''); setFields(null); }} />
              {direction === 'incoming' ? 'Agenda entrant (fichier vers Project OS)' : 'Agenda sortant (Project OS vers fichier)'}
            </label>
          ))}
          {incoming && <p className="hint">Fichier local, confirmation manuelle. UID stables, aucun rapprochement par titre. Récurrences refusées ; annulations et disparitions signalées sans supprimer les objets. Dates, heures et fuseaux sont des colonnes distinctes.</p>}
        </fieldset>
      )}
      {!existing && !tool && (
        <fieldset className="connectors-fieldset">
          <legend>Emplacement du fichier</legend>
          <div className="connectors-radios">
            <label>
              <input type="radio" name={`${uid}-transport`} checked={transport === 'file'} onChange={() => { setTransport('file'); setFilePath(''); }} /> Sur ce poste
            </label>
            <label>
              <input type="radio" name={`${uid}-transport`} disabled={incoming} checked={transport === 'webdav' && (kind !== 'calendar' || remoteKind === 'webdav')} onChange={() => { setTransport('webdav'); setRemoteKind('webdav'); setFilePath(''); }} /> Sur un serveur WebDAV (dont Nextcloud)
            </label>
            {kind === 'calendar' && (
              <label>
                <input type="radio" name={`${uid}-transport`} disabled={incoming} checked={transport === 'webdav' && remoteKind === 'caldav'} onChange={() => { setTransport('webdav'); setRemoteKind('caldav'); setFilePath(''); }} /> Dans un agenda CalDAV
              </label>
            )}
          </div>
          <p className="hint">{transportHint(transport, false)}</p>
        </fieldset>
      )}
      {transport === 'file' ? (
        <FormField label={kind === 'spreadsheet' ? 'Fichier d’échange (CSV ou Excel .xlsx)' : 'Fichier d’agenda (ICS)'} htmlFor={`${uid}-file`} required hint="Hors du dossier de l’Espace de travail. Un fichier n’appartient qu’à une connexion.">
          <div className="connectors-file">
            <input id={`${uid}-file`} value={filePath} onChange={(e) => setFilePath(e.target.value)} />
            {(kind === 'spreadsheet' || incoming) && (
              <Button onClick={() => void choose('open')}>Fichier existant…</Button>
            )}
            {!incoming && <Button onClick={() => void choose('save')}>Nouveau fichier…</Button>}
            {incoming && <Button disabled={!filePath} onClick={() => void inspect(filePath)}>Lire l’agenda</Button>}
          </div>
        </FormField>
      ) : (
        <>
          <FormField
            label={isSource ? 'Adresse de base de l’outil (API)' : kind === 'spreadsheet' ? 'Adresse du fichier d’échange sur le serveur (.csv ou .xlsx)' : remoteKind === 'caldav' ? 'Adresse de l’agenda CalDAV (collection, terminée par « / »)' : 'Adresse du fichier d’agenda sur le serveur (.ics)'}
            htmlFor={`${uid}-url`}
            required
            hint={
              isSource
                ? sourceAddressHint(catalog.data ?? [], sourceValues)
                : kind === 'calendar' && remoteKind === 'caldav'
                ? 'Agenda réservé à cette connexion, par exemple https://serveur/remote.php/dav/calendars/nom/projet/ ; les événements d’autres sources ne sont jamais modifiés.'
                : 'Adresse complète du fichier, par exemple https://serveur/remote.php/dav/files/nom/Projets/suivi.csv'
            }
          >
            <input id={`${uid}-url`} value={filePath} onChange={(e) => setFilePath(e.target.value)} placeholder="https://…" />
          </FormField>
          {/* Emplacement du sous-formulaire d'une source (tranche CF0) : vide, rempli par la tranche de chaque genre. */}
          {SourceForm && <SourceForm value={sourceValues} onChange={setSourceValues} idBase={`${uid}-source`} catalog={catalog.data ?? []} />}
          <div className="connectors-grid">
            <FormField label="Authentification" htmlFor={`${uid}-auth`}>
              <select id={`${uid}-auth`} value={auth} onChange={(e) => setAuth(e.target.value as WebdavAuth)}>
                {authOffered.map((a) => (
                  <option key={a} value={a}>
                    {AUTH_LABELS[a]}
                  </option>
                ))}
              </select>
            </FormField>
            <FormField label="Délai maximal d’un échange (secondes)" htmlFor={`${uid}-timeout`} hint="De 1 à 600 ; par défaut 30. Couvre toute la réponse du serveur.">
              <input id={`${uid}-timeout`} type="number" min={1} max={600} value={timeoutSeconds} onChange={(e) => setTimeoutSeconds(e.target.value)} />
            </FormField>
            {auth === 'oauth2' && (
              <FormField label="Identifiant du client" htmlFor={`${uid}-client`} hint="Donné par l’administrateur de l’outil. Le secret du client se saisit après la création ; il reste dans le coffre du poste.">
                <input id={`${uid}-client`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
              </FormField>
            )}
            {auth === 'basic' && (
              <FormField label="Identifiant" htmlFor={`${uid}-user`} hint="Le mot de passe se saisit après la création ; il reste dans le coffre du poste.">
                <input id={`${uid}-user`} value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="off" />
              </FormField>
            )}
          </div>
          {(remoteInsecure || allowInsecure) && (
            <label className="connectors-check">
              <input type="checkbox" checked={allowInsecure} onChange={(e) => setAllowInsecure(e.target.checked)} /> Liaison non chiffrée (http) vers un autre poste acceptée
            </label>
          )}
        </>
      )}

      {(kind === 'spreadsheet' || incoming) && (
        <>
          <div className="connectors-grid">
            <FormField
              label="Type d’élément synchronisé"
              htmlFor={`${uid}-type`}
              required
              hint={
                existing?.spreadsheet?.valueMappings && Object.keys(existing.spreadsheet.valueMappings).length > 0 && existing.typeKey !== typeKey
                  ? 'Changer de type retire les correspondances de valeurs de l’ancien type.'
                  : undefined
              }
            >
              <select id={`${uid}-type`} value={typeKey} disabled={!!existing?.lastAppliedAt} onChange={(e) => setTypeKey(e.target.value)}>
                {types.map((t) => (
                  <option key={t.key} value={t.key}>
                    {t.label}
                  </option>
                ))}
              </select>
            </FormField>
            {incoming ? <p className="hint">Identité : UID exact de l’événement, conservé dans le lien avec l’objet. Le fichier n’est jamais réécrit.</p> : isSource ? <p className="hint">Identité : l’identifiant de chaque enregistrement dans l’outil, conservé dans le lien avec l’objet. La lecture n’écrit rien dans l’outil.</p> : <FormField label="Colonne des références" htmlFor={`${uid}-id`} required hint="Écrite par Project OS (ex. A-12) : elle reconnaît chaque ligne après la première synchronisation.">
              <input id={`${uid}-id`} value={idColumn} onChange={(e) => setIdColumn(e.target.value)} />
            </FormField>}
          </div>
          {isWorkbook(filePath) && (
            <FormField
              label="Feuille synchronisée"
              htmlFor={`${uid}-sheet`}
              hint="Seules les cellules synchronisées de cette feuille changent ; les autres feuilles, les styles et les formules du classeur sont conservés. Une cellule qui contient une formule n’est jamais remplacée."
            >
              {inspection?.file?.exists && inspection.file.sheets.length > 0 ? (
                <select
                  id={`${uid}-sheet`}
                  value={sheet || inspection.file.sheet || ''}
                  onChange={(e) => {
                    setSheet(e.target.value);
                    void inspect(filePath, e.target.value);
                  }}
                >
                  {!inspection.file.sheets.includes(sheet) && sheet && <option value={sheet}>{sheet} (absente du classeur)</option>}
                  {inspection.file.sheets.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              ) : (
                <input id={`${uid}-sheet`} value={sheet} maxLength={31} placeholder={CONNECTOR_DEFAULT_SHEET} onChange={(e) => setSheet(e.target.value)} />
              )}
            </FormField>
          )}
          {inspection?.file?.exists && (
            <p className="muted">
              Colonnes lues dans le fichier : {inspection.file.headers.join(', ') || 'aucune'} ({plural(inspection.file.dataRows, 'ligne', 'lignes')}). Correspondances proposées,
              modifiables.
            </p>
          )}
          {inspection?.problems.map((p, i) => (
            <p key={i} className="connectors-warning" role="alert">
              {p}
            </p>
          ))}
          {fields && (
            <div className="table-wrap">
              <table className="table connectors-mapping">
                <caption className="sr-only">Correspondances et système maître de chaque champ</caption>
                <thead>
                  <tr>
                    <th scope="col">Synchroniser</th>
                    <th scope="col">Champ</th>
                    <th scope="col">{isSource ? 'Colonne de l’outil' : 'Colonne du fichier'}</th>
                    <th scope="col">Système maître</th>
                  </tr>
                </thead>
                <tbody>
                  {fields.map((f) => (
                    <tr key={f.target}>
                      <td>
                        <input type="checkbox" aria-label={`Synchroniser « ${f.label} »`} checked={f.enabled} onChange={(e) => setField(f.target, { enabled: e.target.checked })} />
                      </td>
                      <td>{f.label}</td>
                      <td>
                        <input aria-label={`Colonne de « ${f.label} »`} value={f.column} disabled={!f.enabled} onChange={(e) => setField(f.target, { column: e.target.value })} />
                        {f.target === 'state' && stateNotice && (
                          <div className="connectors-warning" role="note">
                            {stateNotice}
                          </div>
                        )}
                        {isSource && readable && f.enabled && !readable.includes(f.column.trim()) && (
                          <div className="connectors-warning" role="alert">
                            La colonne « {f.column.trim()} » n’existe pas dans l’outil (colonnes lues : {readable.slice(1).join(', ')}) : changez-la ou décochez ce champ.
                          </div>
                        )}
                      </td>
                      <td>
                        {incoming ? 'Fichier' : isSource ? SOURCE_MASTER_LABEL : <select aria-label={`Maître de « ${f.label} »`} value={f.master} disabled={!f.enabled} onChange={(e) => setField(f.target, { master: e.target.value as ConnectorMaster })}>
                          {(['project', 'file'] as ConnectorMaster[]).map((m) => (
                            <option key={m} value={m}>
                              {SYNC_MASTER_LABELS[m]}
                            </option>
                          ))}
                        </select>}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {kind === 'calendar' && !incoming && (
        <>
          <FormField label="Nom de l’agenda" htmlFor={`${uid}-calname`} required>
            <input id={`${uid}-calname`} value={calendar.calendarName} onChange={(e) => setCalendar({ ...calendar, calendarName: e.target.value })} />
          </FormField>
          <fieldset className="connectors-fieldset">
            <legend>Événements exportés</legend>
            {(
              [
                ['actions', 'Échéances des actions'],
                ['milestones', 'Dates prévues des jalons d’étape'],
                ['meetings', 'Réunions'],
              ] as const
            ).map(([k, text]) => (
              <label key={k} className="connectors-check">
                <input type="checkbox" checked={calendar.include[k]} onChange={(e) => setCalendar({ ...calendar, include: { ...calendar.include, [k]: e.target.checked } })} /> {text}
              </label>
            ))}
          </fieldset>
        </>
      )}

      {mapped && !fields && unread && <ReadFailed what="les champs à synchroniser" error={unread} onRetry={() => void inspect(null)} />}
      <ErrorBanner error={error} />
      <div className="connectors-actions">
        <Button variant="primary" disabled={busy || !projectId || !label.trim() || !filePath || (mapped && !fields)} onClick={() => void submit()}>
          {existing ? 'Enregistrer la connexion' : 'Créer la connexion'}
        </Button>
        <Button variant="ghost" disabled={busy} onClick={cancel}>
          Annuler
        </Button>
      </div>
    </section>
  );
}
