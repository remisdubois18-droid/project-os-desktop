/**
 * Installation d'une extension en deux temps (UC-38) : inspection du fichier choisi (rien n'est écrit), rapport
 * lisible (ce qui sera ajouté, ce qui existe déjà, ce qui est refusé et pourquoi), puis installation confirmée.
 */
import { useState, type FormEvent } from 'react';
import type { ExtensionInspection } from '../../../core/contracts/api/extensions';
import { ApiError, call, toApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { ACTION_LABELS, ACTION_TONES, FILE_FILTERS, KIND_LABELS, MODE_LABELS, SEVERITY_BANNERS, SEVERITY_LABELS } from './labels';

/** Constats qui signalent du code, un script ou du contenu actif (macros…) : NOUVEAU-R-9. */
const CODE_FINDINGS = new Set(['executable', 'template_active_content']);

function Report({ inspection }: { inspection: ExtensionInspection }) {
  const m = inspection.manifest!;
  const order = { blocking: 0, warning: 1, info: 2 } as const;
  const findings = [...inspection.findings].sort((a, b) => order[a.severity] - order[b.severity]);
  return (
    <div className="extension-report" aria-label="Rapport d’inspection">
      <h3>
        {m.name} <span className="muted">v{m.version}</span>
      </h3>
      <p className="small">
        Identifiant <code>{m.id}</code>{inspection.mode && ` · ${MODE_LABELS[inspection.mode]}`}
        {inspection.installed && ` (version installée : ${inspection.installed.version})`} · éditeur : {m.publisher ?? 'non indiqué'} · licence :{' '}
        {m.license ?? 'non indiquée'} · empreinte du fichier vérifiée
      </p>
      {m.description && <p>{m.description}</p>}
      <ul className="small">
        <li>Compatibilité : Project OS {m.compatibility.minAppVersion} ou plus récent</li>
        <li>Permissions demandées : {m.permissions.length ? m.permissions.join(', ') : 'aucune'}</li>
        <li>
          {findings.some((f) => CODE_FINDINGS.has(f.code))
            ? 'Code exécutable, script ou contenu actif signalé : voir les constats bloquants ci-dessous (rien ne sera exécuté ni installé)'
            : 'Code exécutable : aucun signalé (une extension n’apporte que du contenu)'}
        </li>
      </ul>
      {findings.length > 0 && (
        <div className="extension-findings">
          {findings.map((f, i) => (
            <div key={i} className={`banner ${SEVERITY_BANNERS[f.severity]}`} role={f.severity === 'blocking' ? 'alert' : undefined}>
              <strong>{SEVERITY_LABELS[f.severity]} :</strong> {f.message}
            </div>
          ))}
        </div>
      )}
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Contributions de l’extension</caption>
          <thead>
            <tr>
              <th>Contribution</th>
              <th>Nature</th>
              <th>À l’installation</th>
            </tr>
          </thead>
          <tbody>
            {inspection.contributions.map((c) => (
              <tr key={c.id}>
                <td>
                  <strong>{c.method ? `${c.method.name} ${c.method.version}` : c.name}</strong>
                  {c.method && (
                    <div className="small muted">
                      Clé <code>{c.method.key}</code> · types : {c.method.summary.objectTypes.join(', ') || 'aucun'}
                    </div>
                  )}
                </td>
                <td>{KIND_LABELS[c.kind]}</td>
                <td>
                  <Badge tone={ACTION_TONES[c.action]}>{ACTION_LABELS[c.action]}</Badge>
                  <div className="small">{c.message}</div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

export function InstallDialog({ onClose, onInstalled }: { onClose: () => void; onInstalled: (id: string) => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [inspection, setInspection] = useState<ExtensionInspection | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  const inspect = async (target: string) => {
    setBusy(true);
    setError(null);
    setInspection(null);
    try {
      setInspection(await call('extensions.inspect', { path: target }));
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    if (path.trim()) void inspect(path.trim());
  };
  const install = async () => {
    if (!inspection) return;
    setBusy(true);
    setError(null);
    try {
      const r = await call('extensions.install', { path: inspection.path, checksum: inspection.checksum });
      toast.success(`Extension installée : ${r.extension.name} ${inspection.manifest!.version} (${r.added} ajout(s), ${r.unchanged} déjà présent(s))`);
      onInstalled(r.extension.id);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title="Installer une extension"
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {inspection ? (
            <Button variant="primary" disabled={busy || !inspection.installable} onClick={() => void install()}>
              Installer l’extension
            </Button>
          ) : (
            <Button variant="primary" type="submit" form="extension-install-form" disabled={busy || !path.trim()}>
              Inspecter
            </Button>
          )}
        </>
      }
    >
      <form id="extension-install-form" onSubmit={submit}>
        <p className="muted">
          Une extension apporte des méthodes et des modèles de documents, jamais de code. Le fichier est d’abord inspecté sans rien modifier ; rien n’est
          installé avant votre confirmation, et aucune méthode ni aucun modèle existant n’est remplacé.
        </p>
        <FormField label="Fichier de l’extension" htmlFor="extension-path" hint="Fichier .posext (archive) reçu ou créé depuis un autre espace.">
          <div className="input-row">
            <input
              id="extension-path"
              value={path}
              onChange={(e) => {
                setPath(e.target.value);
                setInspection(null);
              }}
            />
            <Button
              onClick={async () => {
                try {
                  const chosen = await call('shell.chooseFile', { title: 'Choisir une extension', filters: FILE_FILTERS });
                  if (chosen) {
                    setPath(chosen);
                    void inspect(chosen);
                  }
                } catch (e) {
                  setError(toApiError(e));
                }
              }}
            >
              Parcourir…
            </Button>
          </div>
        </FormField>
      </form>
      <ErrorBanner error={error} />
      {busy && !inspection && <p className="muted">Inspection en cours…</p>}
      {inspection && <Report inspection={inspection} />}
      {inspection && !inspection.installable && (
        <p className="text-danger">L’extension ne peut pas être installée tant que les points bloquants ne sont pas corrigés par son auteur.</p>
      )}
    </Modal>
  );
}
