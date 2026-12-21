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
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { FileChoice } from '../../components/file-choice';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { isLibraryKey } from '../../../core/studio/library';
import { importRoute } from '../../../core/studio/pack-import';
import { ChangesView, type ChangesState } from './ChangesView';
import { FindingsList } from './SimulationPanel';
import { ORIGIN_LABELS, STATUS_LABELS } from './labels';
import { statutsSansPrefixe } from './mots-methodes';

const FILTERS = [{ name: 'Fichier de méthode Project OS', extensions: ['json'] }];

async function browse(kind: 'open' | 'save', defaultPath?: string): Promise<string | null> {
  const opts = { title: kind === 'open' ? 'Choisir un fichier de méthode' : 'Exporter la méthode', filters: FILTERS, ...(defaultPath ? { defaultPath } : {}) };
  return kind === 'open' ? call('shell.chooseFile', opts) : call('shell.chooseSaveFile', opts);
}

export function ExportDialog({ method, onClose }: { method: MethodVersionSummary; onClose: () => void }) {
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
   * avec la raison, au lieu d'être proposée puis refusée à l'export. Format lu sur la version (pas encore lu : case active, le noyau
   * reste l'autorité). Convertir au format 2 relève du point ouvert D4 de D-212 : non fait ici.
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
              Signature impossible : cette méthode est au format 1, qui ne se signe pas (c’est le cas des méthodes fournies, de leurs copies et des méthodes créées par l’assistant). Le fichier s’exporte sans signature et reste importable.
            </span>
          ) : (
            <>
              Facultatif. La signature montre quel ordinateur a fait le fichier, et qu’il n’a pas changé depuis. Elle ne cache rien et n’autorise rien. Un fichier non signé reste importable. Une méthode au format 1 ne se signe pas. Même coché « Exporter sans mon nom », l’identifiant de cet ordinateur est dans le fichier.
            </>
          )}
        </p>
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

/** Pourquoi une méthode importée reste sur ce poste (SM-18) ; `shared` : elle sera partagée avec l'équipe. */
export type PackSharing = 'shared' | 'no-right' | 'file-origin' | 'unknown';

const INSTALL_LABELS = { absent: 'Nouvelle version', identical: 'Déjà présente', conflict: 'Conflit', reserved: 'Conflit' } as const;

/** « Ce qui change » (SM-16) pour l'aperçu : rien à dire quand la version n'est pas ajoutée à une méthode déjà présente. */
function changesState(preview: PackPreview): ChangesState | null {
  if (preview.install !== 'absent') return null;
  if (preview.changes) return { kind: 'ready', previous: preview.previous ?? '', changes: preview.changes };
  if (preview.changes === undefined && preview.previous) return { kind: 'failed' };
  return preview.installedVersions.length === 0 ? { kind: 'first' } : null;
}

function Preview({ preview }: { preview: PackPreview }) {
  const warningCount = preview.findings.filter((f) => f.severity === 'warning').length;
  return (
    <div className="studio-preview" aria-label="Aperçu du fichier de méthode">
      <h3>
        {preview.name} <span className="muted">v{preview.version}</span>
      </h3>
      <p className="small">
        Nom court <code className="studio-key">{preview.key}</code> · exporté le {formatDateTime(preview.exportedAt)} par {preview.author || 'auteur non indiqué'} avec{' '}
        {preview.software.name} {preview.software.version} · code de contrôle vérifié
      </p>
      {preview.description && <p>{preview.description}</p>}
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
 * méthode (SM-16, avant toute écriture), les mentions « à vérifier », puis où la méthode sera importée (droits de SM-12 (3)).
 */
export function PackPreviewBody({ preview, sharing }: { preview: PackPreview; sharing: PackSharing }) {
  const changes = changesState(preview);
  const tone = preview.install === 'absent' ? 'success' : preview.install === 'identical' ? 'info' : 'warning';
  const label = preview.collision === 'other_method' ? 'Autre méthode' : INSTALL_LABELS[preview.install];
  const warnings = preview.warnings ?? [];
  return (
    <>
      <Preview preview={preview} />
      {preview.signature && (
        <div className={`banner ${preview.signature.state === 'unknown' ? 'banner-warning' : 'studio-banner-info'}`} role="status" data-testid="pack-signature">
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
      {sharing === 'no-right' && (
        <p className="banner banner-warning" role="note">
          Votre compte n’a pas le droit « Importer une définition de méthode » : la méthode sera importée sur ce poste seulement,
          sans être partagée avec l’équipe.
        </p>
      )}
      {sharing === 'file-origin' && (
        <p className="banner banner-warning" role="note">
          Ce fichier porte l’origine de la méthode (identité, note de version, À quels projets) : elle sera importée sur ce poste seulement,
          sans être partagée avec l’équipe.
        </p>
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
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // Import par `methods.importDefinition` (stu-T6) : toujours permis sur le poste (V1 sans comptes ni droits, D-428).

  const read = async (chosen: string) => {
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const p = await call('studio.readPack', { path: chosen });
      setPreview(p);
      setTargetKey(p.suggestedKey ?? p.key);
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
  // Chemin d'import et avertissement « sur ce poste seulement » : droits de SM-12 (3), fichier qui porte l'origine de la méthode (SM-18).
  const route = preview
    ? importRoute({ canShare: true, envelope: preview.envelope ?? 1, hasIdentity: preview.carriesOrigin === true, hasDefinition: !!preview.definition })
    : null;
  const sharing: PackSharing = preview?.definition && route?.localOnly ? 'file-origin' : 'shared';

  const doImport = async () => {
    if (!preview || !route) return;
    setBusy(true);
    setError(null);
    try {
      // stu-T6 (REV-ST-3 d) : la définition lue est importée au premier niveau (`methods.importDefinition`), donc partagée en
      // équipe. `studio.importPack` (chemin local, jamais répliqué) sert à qui n'a pas ce droit et aux fichiers qui portent l'origine
      // de la méthode (identité, note, À quels projets) que la définition seule perdrait (SM-18, Demande D1).
      const r =
        route.call === 'methods.importDefinition' && preview.definition
          ? await call('methods.importDefinition', { definition: needsOtherKey ? { ...preview.definition, key: targetKey } : preview.definition })
          : await call('studio.importPack', { path: preview.path, checksum: preview.checksum, ...(needsOtherKey ? { targetKey } : {}) });
      const warnings = (r as { warnings?: unknown[] }).warnings?.length ?? 0;
      toast.success(
        r.created
          ? `Méthode importée : ${r.record.name} v${r.record.version}${route.localOnly ? ' (sur ce poste seulement, non partagée avec l’équipe)' : ''}${warnings > 0 ? ` — ${plural(warnings, 'configuration de module à revoir', 'configurations de modules à revoir')} (signalées dans les projets et dans une copie de la méthode)` : ''}`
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
          <Button variant="primary" disabled={busy || !preview || preview.issues.length > 0 || keyInvalid || blocked} onClick={() => void doImport()}>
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
          <PackPreviewBody preview={preview} sharing={sharing} />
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
        </>
      )}
    </Modal>
  );
}
