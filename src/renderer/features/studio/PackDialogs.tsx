/**
 * Packs de méthode (UC-13) : export d'une version publiée vers un fichier choisi, import avec
 * aperçu (contenu, validation, simulation, conflits) et sans remplacement silencieux.
 */
import { useState, type FormEvent } from 'react';
import type { PackPreview } from '../../../core/contracts/api/studio';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { METHOD_KEY_PATTERN } from '../../../core/contracts/method';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ShortText } from '../../components/short-text';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { FileChoice } from '../../components/file-choice';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { isLibraryKey } from '../../../core/studio/library';
import { sameNameWarning } from '../../../core/studio/gallery';
import { importRoute } from '../../../core/studio/pack-import';
import { ChangesView, type ChangesState } from './ChangesView';
import { GUIDED_API } from './WizardPages';
import { FindingsList } from './SimulationPanel';
import { ORIGIN_LABELS, STATUS_LABELS } from './labels';
import { statutsSansPrefixe } from './mots-methodes';

const FILTERS = [{ name: 'Fichier de méthode Project OS', extensions: ['json'] }];

async function browse(kind: 'open' | 'save', defaultPath?: string): Promise<string | null> {
  const opts = { title: kind === 'open' ? 'Choisir un fichier de méthode' : 'Exporter la méthode', filters: FILTERS, ...(defaultPath ? { defaultPath } : {}) };
  return kind === 'open' ? call('shell.chooseFile', opts) : call('shell.chooseSaveFile', opts);
}

export function ExportDialog({
  method,
  onClose,
  onPrepare,
}: {
  method: MethodVersionSummary;
  onClose: () => void;
  /** « Préparer pour la signature » (STU-05) : ouvre la création de la version ou de la copie qui se signe ; absent sans le droit de créer. */
  onPrepare?: (() => void) | undefined;
}) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [existing, setExisting] = useState(false);
  const [busy, setBusy] = useState(false);
  // REV-ST-3 g (stu-T2a) : export sans le nom de la personne comme auteur (paramètre `anonymous` du contrat).
  const [anonymous, setAnonymous] = useState(false);
  // SM-35 : signature facultative, décochée par défaut (la clé de ce poste, la même que celle des fichiers de projet).
  const [signed, setSigned] = useState(false);
  /**
   * STU-05 (audit du 21/12/2026) : une méthode au format 1 ne se signe pas (enveloppe 1, `withSignature`) : la case est désactivée,
   * avec la raison et le geste « Préparer pour la signature » (D-470). Format lu sur la version (pas encore lu : case active, le noyau
   * reste l'autorité).
   */
  const format = useQuery(() => call('methods.get', { key: method.key, version: method.version }).then((r) => r.definition.formatVersion), [method.key, method.version]);
  const unsignable = format.data === 1;
  const fileName = `${method.key}-${method.version}.json`;

  const run = async (overwrite: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('studio.exportPack', { key: method.key, version: method.version, path: path.trim(), overwrite, ...(anonymous ? { anonymous: true } : {}), ...(signed && !unsignable ? { sign: true } : {}) });
      toast.success(`Fichier de méthode exporté${r.signed ? ' et signé' : ''} : ${r.path}`);
      onClose();
    } catch (e) {
      const err = toApiError(e);
      if (err.code === 'CONFLICT' && !overwrite) setExisting(true);
      else setError(err);
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void run(false);
  };

  return (
    <Modal
      title={`Exporter « ${method.name} » v${method.version}`}
      onClose={onClose}
      footer={
        existing ? (
          <>
            <Button onClick={() => setExisting(false)}>Choisir un autre fichier</Button>
            <Button variant="danger" disabled={busy} onClick={() => void run(true)}>
              Remplacer le fichier existant
            </Button>
          </>
        ) : (
          <>
            <Button onClick={onClose}>Annuler</Button>
            <Button variant="primary" type="submit" form="studio-export-form" disabled={busy || !path.trim()}>
              Exporter
            </Button>
          </>
        )
      }
    >
      <form id="studio-export-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        <p className="muted">
          Le fichier contient la définition complète de cette version, sa date et son code de contrôle. Il porte le nom de la personne qui exporte, sauf si vous cochez « Exporter sans mon nom ». Il peut être
          importé dans un autre espace sans remplacer aucune version existante.
        </p>
        <label className="studio-check">
          <input type="checkbox" checked={anonymous} disabled={busy} aria-describedby="studio-export-anon-hint" onChange={(e) => setAnonymous(e.target.checked)} /> Exporter sans mon nom
        </label>
        <p className="hint small" id="studio-export-anon-hint">
          Coché, le nom reste vide dans le fichier. Un nom écrit dans la méthode elle-même (description, textes) y reste.
        </p>
        <label className="studio-check">
          <input type="checkbox" checked={signed && !unsignable} disabled={busy || unsignable} aria-describedby="studio-export-sign-hint" onChange={(e) => setSigned(e.target.checked)} /> Signer avec la clé de ce poste
        </label>
        <p className="hint small" id="studio-export-sign-hint">
          {unsignable ? (
            <span data-studio-export-unsignable>
              Signature impossible : cette version est dans l’ancien format, qui ne se signe pas. Le fichier s’exporte sans signature et reste importable.
              {onPrepare ? ' Pour le signer, préparez la méthode : celle-ci ne change pas.' : ''}
            </span>
          ) : (
            <>
              Facultatif. La signature montre quel ordinateur a fait le fichier, et qu’il n’a pas changé depuis. Elle ne cache rien et n’autorise rien. Un fichier non signé reste importable. Même coché « Exporter sans mon nom », l’identifiant de cet ordinateur est dans le fichier.
            </>
          )}
        </p>
        {unsignable && onPrepare && (
          <p>
            <Button size="sm" disabled={busy} aria-describedby="studio-export-sign-hint" onClick={onPrepare}>
              Préparer pour la signature…
            </Button>
          </p>
        )}
        <FormField label="Fichier de destination" htmlFor="studio-export-path">
          <FileChoice
            id="studio-export-path"
            value={path}
            choose={() => browse('save', fileName)}
            onChosen={(chosen) => {
              setPath(chosen);
              setExisting(false);
            }}
            onError={setError}
          />
        </FormField>
        {existing && (
          <div className="banner banner-warning" role="alert">
            Le fichier existe déjà. Le remplacer ?
          </div>
        )}
      </form>
    </Modal>
  );
}

const INSTALL_LABELS = { absent: 'Nouvelle version', identical: 'Déjà présente', conflict: 'Conflit', reserved: 'Conflit' } as const;

/**
 * STU-01 (audit du 21/12/2026) : seule une signature de ce poste ou d'une personne reconnue ici dit d'où vient un fichier. Le code de
 * contrôle se recalcule par quiconque retouche le fichier : il prouve que le fichier n'est pas abîmé, jamais son origine ; l'auteur
 * écrit dans un fichier non signé (ou signé par un inconnu) est une déclaration, pas un fait.
 */
export function originVouched(preview: Pick<PackPreview, 'signature'>): boolean {
  const state = preview.signature?.state;
  return state === 'mine' || state === 'recognized';
}

/** STU-01 : le fichier ajoute une version à une méthode déjà dans l'espace (les projets pourront y migrer). */
export function addsToExistingMethod(preview: Pick<PackPreview, 'install' | 'installedVersions'>): boolean {
  return preview.install === 'absent' && preview.installedVersions.length > 0;
}

/**
 * STU-01 : une nouvelle version d'une méthode déjà utilisée, venue d'un fichier dont personne de reconnu ne garantit l'origine, ne
 * s'importe qu'après la saisie du nom de la méthode (geste délibéré, comme une suppression). L'import reste possible (ADR-0030).
 */
export function needsNameConfirmation(preview: Pick<PackPreview, 'install' | 'installedVersions' | 'signature'>): boolean {
  return addsToExistingMethod(preview) && !originVouched(preview);
}

/** Saisie du nom acceptée : mêmes lettres, sans tenir compte des majuscules ni des espaces en trop. */
export function nameConfirmed(typed: string, name: string): boolean {
  const norm = (v: string) => v.normalize('NFC').trim().replace(/\s+/g, ' ').toLocaleLowerCase('fr');
  return norm(typed) !== '' && norm(typed) === norm(name);
}

/**
 * V-17 : l'import ajoute une méthode de plus (nom court nouveau, ou choisi parce que celui du fichier est pris) ; seul cas où son nom peut
 * changer. Une nouvelle version d'une méthode déjà là garde le nom du fichier.
 */
export function createsMethod(preview: Pick<PackPreview, 'install' | 'installedVersions' | 'collision'>): boolean {
  if (preview.collision === 'other_key') return false;
  return preview.install === 'conflict' || preview.install === 'reserved' || (preview.install === 'absent' && preview.installedVersions.length === 0);
}

/** « Ce qui change » (SM-16) pour l'aperçu : rien à dire quand la version n'est pas ajoutée à une méthode déjà présente. */
function changesState(preview: PackPreview): ChangesState | null {
  if (preview.install !== 'absent') return null;
  if (preview.changes) return { kind: 'ready', previous: preview.previous ?? '', changes: preview.changes };
  if (preview.changes === undefined && preview.previous) return { kind: 'failed' };
  return preview.installedVersions.length === 0 ? { kind: 'first' } : null;
}

function Preview({ preview }: { preview: PackPreview }) {
  const warningCount = preview.findings.filter((f) => f.severity === 'warning').length;
  const vouched = originVouched(preview);
  // STU-01 : sans signature reconnue, l'auteur et la date sont ceux écrits dans le fichier, dits comme tels.
  const author = preview.author ? (vouched ? `par ${preview.author}` : `par « ${preview.author} » (nom écrit dans le fichier, non vérifié)`) : 'sans nom d’auteur';
  return (
    <div className="studio-preview" aria-label="Aperçu du fichier de méthode">
      <h3>
        {preview.name} <span className="muted">v{preview.version}</span>
      </h3>
      <p className="small" data-testid="pack-provenance">
        Nom court <code className="studio-key">{preview.key}</code> · {vouched ? 'exporté' : 'exporté, selon le fichier,'} le {formatDateTime(preview.exportedAt)} {author} avec{' '}
        {preview.software.name} {preview.software.version}
      </p>
      <p className="small" data-testid="pack-integrity">
        {vouched
          ? 'Code de contrôle et signature vérifiés : le fichier n’a pas changé depuis sa signature.'
          : 'Code de contrôle cohérent : le fichier n’est pas abîmé. Cela ne prouve ni d’où il vient, ni qu’il n’a pas été retouché.'}
      </p>
      {preview.description && <ShortText text={preview.description} testId="pack-description" />}
      {preview.note && <p className="small">Note de version : {preview.note}</p>}
      {preview.appliesTo && <p className="small">À quels projets : {preview.appliesTo}</p>}
      <ul className="small">
        <li>Types d’éléments : {preview.summary.objectTypes.join(', ') || 'aucun'}</li>
        <li>Statuts : {preview.summary.workflows.map((w) => statutsSansPrefixe(w)).join(', ') || 'aucun'}</li>
        <li>Vues : {preview.summary.views.join(', ') || 'aucune'}</li>
        <li>Étapes : {preview.summary.phases.join(' → ') || 'aucune'}</li>
      </ul>
      {preview.installedVersions.length > 0 && (
        <p className="small">
          Versions déjà présentes pour ce nom court :{' '}
          {preview.installedVersions.map((v) => `${v.version} (${STATUS_LABELS[v.status].toLowerCase()}, ${ORIGIN_LABELS[v.origin].toLowerCase()})`).join(', ')}
        </p>
      )}
      {preview.issues.length > 0 && (
        <div className="banner banner-error" role="alert">
          <strong>La méthode contient des erreurs : elle ne peut pas être importée.</strong>
          <ul>
            {preview.issues.map((i, n) => (
              <li key={n}>{i.message}</li>
            ))}
          </ul>
        </div>
      )}
      {preview.issues.length === 0 && (
        <details className="studio-details">
          <summary>Simulation : {warningCount === 0 ? 'aucune alerte' : plural(warningCount, 'alerte', 'alertes')}</summary>
          <FindingsList findings={preview.findings} />
        </details>
      )}
    </div>
  );
}

/**
 * Corps de l'aperçu d'un fichier de méthode (SM-18) : le contenu, ce qui change par rapport à la version précédente de la même
 * méthode (SM-16, avant toute écriture), les mentions « à vérifier », puis ce que fera l'import. STU-20 (audit du 21/12/2026) :
 * plus aucune mention d'un partage avec une équipe, qui n'existe pas (V1 sur un seul poste).
 */
export function PackPreviewBody({ preview }: { preview: PackPreview }) {
  const changes = changesState(preview);
  const vouched = originVouched(preview);
  const addsVersion = addsToExistingMethod(preview);
  // STU-01 : jamais de vert pour un fichier reçu ; une version ajoutée à une méthode existante sans origine garantie est une alerte.
  const tone = preview.install === 'absent' ? (addsVersion && !vouched ? 'warning' : 'info') : preview.install === 'identical' ? 'info' : 'warning';
  const label =
    preview.collision === 'other_method' ? 'Autre méthode' : preview.install === 'absent' ? (addsVersion ? 'Nouvelle version d’une méthode existante' : 'Nouvelle méthode') : INSTALL_LABELS[preview.install];
  const warnings = preview.warnings ?? [];
  return (
    <>
      <Preview preview={preview} />
      {preview.signature && (
        <div className={`banner ${vouched ? 'studio-banner-info' : 'banner-warning'}`} role="status" data-testid="pack-signature">
          <strong>Signature</strong> {preview.signature.sentence}
        </div>
      )}
      {changes && <ChangesView state={changes} level={3} />}
      {warnings.length > 0 && (
        <div className="banner banner-warning" role="note">
          <strong>À vérifier</strong>
          <ul>
            {warnings.map((w, n) => (
              <li key={n}>{w}</li>
            ))}
          </ul>
        </div>
      )}
      <div className={`banner ${tone === 'warning' ? 'banner-warning' : 'studio-banner-info'}`} role="status">
        <Badge tone={tone}>{label}</Badge> {preview.installMessage}
      </div>
    </>
  );
}

export function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (record: MethodVersionRecord) => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<PackPreview | null>(null);
  const [targetKey, setTargetKey] = useState('');
  // STU-01 : nom de la méthode saisi pour confirmer une nouvelle version venue d'un fichier d'origine non garantie.
  const [typedName, setTypedName] = useState('');
  // V-17 : nom que prendra la méthode dans cet espace ; celui du fichier au départ.
  const [name, setName] = useState('');
  const methods = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method'));
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // Import par `methods.importDefinition` (stu-T6) : toujours permis sur le poste (V1 sans comptes ni droits, D-428).

  const read = async (chosen: string) => {
    setBusy(true);
    setError(null);
    setPreview(null);
    setTypedName('');
    try {
      const p = await call('studio.readPack', { path: chosen });
      setPreview(p);
      setTargetKey(p.suggestedKey ?? p.key);
      setName(p.name);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const needsOtherKey = preview?.install === 'conflict' || preview?.install === 'reserved';
  const keyInvalid = needsOtherKey && (!METHOD_KEY_PATTERN.test(targetKey) || targetKey.startsWith('builtin.') || isLibraryKey(targetKey) || targetKey === preview?.key);
  // Cette méthode est déjà dans l'espace sous une autre clé : aucune clé de remplacement ne convient (SM-18).
  const blocked = preview?.collision === 'other_key';
  const confirmName = preview !== null && needsNameConfirmation(preview);
  const awaitingName = confirmName && preview !== null && !nameConfirmed(typedName, preview.name);
  // V-17 : deux méthodes de même nom restent permises, jamais sans le savoir ; un autre nom est proposé, comme pour une copie.
  const nameable = preview !== null && preview.issues.length === 0 && !!preview.definition && createsMethod(preview);
  const inUse = nameable ? sameNameWarning(preview.name, methods.data ?? []) : null;
  const homonym = nameable ? sameNameWarning(name, methods.data ?? []) : null;
  const renamed = nameable && name.trim() !== preview.name.trim();
  const nameMissing = nameable && !name.trim();
  // Chemin d'import : un fichier qui porte l'origine de la méthode (SM-18) garde cette origine.
  const route = preview
    ? importRoute({ canShare: true, envelope: preview.envelope ?? 1, hasIdentity: preview.carriesOrigin === true, hasDefinition: !!preview.definition })
    : null;

  const doImport = async () => {
    if (!preview || !route || awaitingName) return;
    if (nameMissing) return;
    setBusy(true);
    setError(null);
    try {
      // stu-T6 (REV-ST-3 d) : la définition lue est importée au premier niveau (`methods.importDefinition`) ;
      // `studio.importPack` sert aux fichiers qui portent l'origine de la méthode (identité, note, À quels projets) que la définition seule perdrait (SM-18, Demande D1).
      // STU-01 : sous un autre nom court, toujours par `studio.importPack`, qui refuse un nom court déjà utilisé (sinon le fichier
      // ajouterait une version à une autre méthode de l'espace, sans la confirmation ci-dessous).
      // V-17 : sous un autre nom, la définition lue est importée comme une méthode distincte ; le nom court est contrôlé ici, comme le
      // ferait `studio.importPack` (jamais une version de plus d'une autre méthode).
      if (renamed && needsOtherKey && (await GUIDED_API.listKeys()).includes(targetKey)) {
        setError(new ApiError('CONFLICT', `Le nom court « ${targetKey} » est déjà utilisé dans cet espace : choisissez un nom court nouveau.`));
        return;
      }
      const r = renamed && preview.definition
        ? await call('methods.importDefinition', { definition: { ...preview.definition, name: name.trim(), ...(needsOtherKey ? { key: targetKey } : {}) } })
        : route.call === 'methods.importDefinition' && preview.definition && !needsOtherKey
          ? await call('methods.importDefinition', { definition: preview.definition })
          : await call('studio.importPack', { path: preview.path, checksum: preview.checksum, ...(needsOtherKey ? { targetKey } : {}) });
      const warnings = (r as { warnings?: unknown[] }).warnings?.length ?? 0;
      toast.success(
        r.created
          ? `Méthode importée : ${r.record.name} v${r.record.version}${warnings > 0 ? ` — ${plural(warnings, 'configuration de module à revoir', 'configurations de modules à revoir')} (signalées dans les projets et dans une copie de la méthode)` : ''}`
          : 'Méthode déjà présente à l’identique : rien n’a été modifié.',
      );
      onImported(r.record);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Importer un fichier de méthode"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !preview || preview.issues.length > 0 || keyInvalid || blocked || nameMissing || awaitingName} onClick={() => void doImport()}>
            {needsOtherKey ? 'Importer sous le nouveau nom court' : 'Importer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
        <FormField label="Fichier de méthode" htmlFor="studio-import-path" hint="Un fichier exporté depuis Project OS ; il est lu dès qu’il est choisi.">
          <FileChoice
            id="studio-import-path"
            value={path}
            disabled={busy}
            choose={() => browse('open')}
            onChosen={(chosen) => {
              setPath(chosen);
              void read(chosen);
            }}
            onError={setError}
          />
        </FormField>
      {preview && (
        <>
          <PackPreviewBody preview={preview} />
          {needsOtherKey && (
            <FormField
              label="Importer sous le nom court"
              htmlFor="studio-import-key"
              hint="La version existante reste intacte ; la méthode importée devient une méthode distincte."
              error={keyInvalid ? 'Nom court invalide ou identique au nom court en conflit.' : undefined}
            >
              <input id="studio-import-key" value={targetKey} maxLength={120} onChange={(e) => setTargetKey(e.target.value)} />
            </FormField>
          )}
          {inUse && (
            <>
              <FormField
                label="Nom de la méthode dans cet espace"
                htmlFor="studio-import-name"
                hint={renamed && (preview.note || preview.appliesTo || preview.carriesOrigin) ? 'Sous un autre nom, c’est une copie : la note de version, « À quels projets » et le lien avec la méthode d’origine ne sont pas repris.' : undefined}
                error={nameMissing ? 'Donnez un nom à la méthode.' : undefined}
              >
                <input id="studio-import-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} />
              </FormField>
              {homonym && (
                <div className="banner banner-warning small" role="status" data-studio-homonym>
                  Une méthode {homonym.origin} s’appelle déjà « {homonym.taken} » : deux méthodes porteraient le même nom.{' '}
                  <Button size="sm" onClick={() => setName(homonym.suggestion)}>
                    Nommer « {homonym.suggestion} »
                  </Button>
                </div>
              )}
            </>
          )}
          {confirmName && preview.issues.length === 0 && (
            <div className="banner banner-warning" role="note" data-testid="pack-confirm-name">
              <p>
                <strong>Personne de reconnu sur ce poste ne garantit ce fichier.</strong> Il ajoute la version {preview.version} à une méthode déjà dans
                cet espace : les projets qui la suivent pourront passer à cette version. Importez-le seulement si vous savez qui l’a fait et d’où il
                vient.
              </p>
              <FormField label={`Pour confirmer, écrivez le nom de la méthode : ${preview.name}`} htmlFor="studio-import-confirm-name">
                <input id="studio-import-confirm-name" value={typedName} maxLength={200} autoComplete="off" spellCheck={false} onChange={(e) => setTypedName(e.target.value)} />
              </FormField>
            </div>
          )}
        </>
      )}
    </Modal>
  );
}
