/**
 * Packs de méthode (UC-13) : export d'une version publiée vers un fichier choisi, import avec
 * aperçu (contenu, validation, simulation, conflits) et sans remplacement silencieux.
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { PackPreview } from '../../../core/contracts/api/studio';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { METHOD_KEY_PATTERN } from '../../../core/contracts/method';
import { ApiError, call, toApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, FormField, Modal, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { isAllowed } from '../../components/permissions';
import { isLibraryKey } from '../../../core/studio/library';
import { FindingsList } from './SimulationPanel';
import { ORIGIN_LABELS, STATUS_LABELS } from './labels';

const FILTERS = [{ name: 'Pack de méthode Project OS', extensions: ['json'] }];

async function browse(kind: 'open' | 'save', defaultPath?: string): Promise<string | null> {
  const opts = { title: kind === 'open' ? 'Choisir un pack de méthode' : 'Exporter la méthode', filters: FILTERS, ...(defaultPath ? { defaultPath } : {}) };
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
  const fileName = `${method.key}-${method.version}.json`;

  const run = async (overwrite: boolean) => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('studio.exportPack', { key: method.key, version: method.version, path: path.trim(), overwrite, ...(anonymous ? { anonymous: true } : {}) });
      toast.success(`Pack exporté : ${r.path}`);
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
          Le pack contient la définition complète de cette version, son auteur (sauf si vous cochez « Exporter sans mon nom »), sa date et son code de contrôle d’intégrité. Il peut être importé dans un autre espace
          sans remplacer aucune version existante.
        </p>
        <label className="studio-check">
          <input type="checkbox" checked={anonymous} disabled={busy} aria-describedby="studio-export-anon-hint" onChange={(e) => setAnonymous(e.target.checked)} /> Exporter sans mon nom
        </label>
        <p className="hint small" id="studio-export-anon-hint">
          Coché, le champ « auteur » du pack reste vide. Un nom écrit dans la méthode elle-même (description, textes) y reste.
        </p>
        <FormField label="Fichier de destination" htmlFor="studio-export-path" hint={`Chemin complet, par exemple …/${fileName}`}>
          <div className="input-row">
            <input id="studio-export-path" value={path} onChange={(e) => { setPath(e.target.value); setExisting(false); }} />
            <Button
              onClick={async () => {
                try {
                  const chosen = await browse('save', fileName);
                  if (chosen) setPath(chosen);
                } catch (e) {
                  setError(toApiError(e));
                }
              }}
            >
              Parcourir…
            </Button>
          </div>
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

/** SIGNATURE SEULEMENT à ce commit (essais rouges, SM-18) : le corps de l'aperçu d'un fichier de méthode. */
export function PackPreviewBody(_props: { preview: PackPreview; sharing: PackSharing }) {
  return null;
}

function Preview({ preview }: { preview: PackPreview }) {
  return (
    <div className="studio-preview" aria-label="Aperçu du pack">
      <h3>
        {preview.name} <span className="muted">v{preview.version}</span>
      </h3>
      <p className="small">
        Clé <code className="studio-key">{preview.key}</code> · exporté le {formatDateTime(preview.exportedAt)} par {preview.author || 'auteur non indiqué'} avec{' '}
        {preview.software.name} {preview.software.version} · code de contrôle vérifié
      </p>
      {preview.description && <p>{preview.description}</p>}
      <ul className="small">
        <li>Types d’éléments : {preview.summary.objectTypes.join(', ') || 'aucun'}</li>
        <li>Étapes : {preview.summary.workflows.join(', ') || 'aucun'}</li>
        <li>Vues : {preview.summary.views.join(', ') || 'aucune'}</li>
        <li>Phases : {preview.summary.phases.join(' → ') || 'aucune'}</li>
      </ul>
      {preview.installedVersions.length > 0 && (
        <p className="small">
          Versions déjà présentes pour cette clé :{' '}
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
          <summary>Simulation : {preview.findings.filter((f) => f.severity === 'warning').length} alerte(s)</summary>
          <FindingsList findings={preview.findings} />
        </details>
      )}
    </div>
  );
}

export function ImportDialog({ onClose, onImported }: { onClose: () => void; onImported: (record: MethodVersionRecord) => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [preview, setPreview] = useState<PackPreview | null>(null);
  const [targetKey, setTargetKey] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  // Partage en équipe (stu-T6) : import par `methods.importDefinition` (groupe « Méthodes »). Un compte qui n'a que le droit du
  // groupe « Studio » importe par `studio.importPack` : la méthode reste sur ce poste (dit à l'écran), sans régression.
  const [canShare, setCanShare] = useState<boolean | null>(null);
  useEffect(() => {
    let live = true;
    isAllowed('methods.importDefinition').then(
      (ok) => live && setCanShare(ok),
      () => live && setCanShare(false),
    );
    return () => {
      live = false;
    };
  }, []);

  const read = async (e?: FormEvent) => {
    e?.preventDefault();
    setBusy(true);
    setError(null);
    setPreview(null);
    try {
      const p = await call('studio.readPack', { path: path.trim() });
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

  const doImport = async () => {
    if (!preview) return;
    setBusy(true);
    setError(null);
    try {
      // stu-T6 (REV-ST-3 d) : la définition lue est importée au premier niveau (`methods.importDefinition`), donc partagée en
      // équipe ; `studio.importPack` (chemin local, jamais répliqué) ne sert plus qu'à un aperçu d'une version plus ancienne.
      const r = preview.definition && canShare
        ? await call('methods.importDefinition', { definition: needsOtherKey ? { ...preview.definition, key: targetKey } : preview.definition })
        : await call('studio.importPack', { path: preview.path, checksum: preview.checksum, ...(needsOtherKey ? { targetKey } : {}) });
      const warnings = (r as { warnings?: unknown[] }).warnings?.length ?? 0;
      toast.success(
        r.created
          ? `Méthode importée : ${r.record.name} v${r.record.version}${canShare ? '' : ' (sur ce poste seulement, non partagée avec l’équipe)'}${warnings > 0 ? ` — ${plural(warnings, 'configuration de module à revoir', 'configurations de modules à revoir')} (signalées dans les projets et dans une copie de la méthode)` : ''}`
          : 'Méthode déjà présente à l’identique : rien n’a été modifié.',
      );
      onImported(r.record);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const tone = preview?.install === 'absent' ? 'success' : preview?.install === 'identical' ? 'info' : 'warning';

  return (
    <Modal
      title="Importer un pack de méthode"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || canShare === null || !preview || preview.issues.length > 0 || keyInvalid} onClick={() => void doImport()}>
            {needsOtherKey ? 'Importer sous la nouvelle clé' : 'Importer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <form onSubmit={read}>
        <FormField label="Fichier du pack" htmlFor="studio-import-path" hint="Chemin complet d’un fichier exporté depuis Project OS.">
          <div className="input-row">
            <input id="studio-import-path" value={path} onChange={(e) => setPath(e.target.value)} />
            <Button
              onClick={async () => {
                try {
                  const chosen = await browse('open');
                  if (chosen) setPath(chosen);
                } catch (e) {
                  setError(toApiError(e));
                }
              }}
            >
              Parcourir…
            </Button>
            <Button type="submit" disabled={busy || !path.trim()}>
              Lire le pack
            </Button>
          </div>
        </FormField>
      </form>
      {preview && (
        <>
          <Preview preview={preview} />
          {canShare === false && (
            <p className="banner banner-warning" role="note">
              Votre compte n’a pas le droit « Importer une définition de méthode » : la méthode sera importée sur ce poste seulement,
              sans être partagée avec l’équipe.
            </p>
          )}
          <div className={`banner ${tone === 'warning' ? 'banner-warning' : 'studio-banner-info'}`} role="status">
            <Badge tone={tone}>{preview.install === 'absent' ? 'Nouvelle version' : preview.install === 'identical' ? 'Déjà présente' : 'Conflit'}</Badge> {preview.installMessage}
          </div>
          {needsOtherKey && (
            <FormField
              label="Importer sous la clé"
              htmlFor="studio-import-key"
              hint="La version existante reste intacte ; la méthode importée devient une méthode distincte."
              error={keyInvalid ? 'Clé invalide ou identique à la clé en conflit.' : undefined}
            >
              <input id="studio-import-key" value={targetKey} maxLength={120} onChange={(e) => setTargetKey(e.target.value)} />
            </FormField>
          )}
        </>
      )}
    </Modal>
  );
}
