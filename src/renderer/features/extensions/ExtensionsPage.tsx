/**
 * Section d'espace « Extensions » (UC-38) : extensions installées (version, capacités, permissions, compatibilité,
 * état), détail avec l'origine de chaque contribution, installation en deux temps, désactivation et réactivation,
 * désinstallation sans retrait, création d'une extension à partager. L'absence d'extension ne bloque rien.
 */
import { useState } from 'react';
import type { ExtensionDetail } from '../../../core/contracts/api/extensions';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, EmptyState, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { CodePanel } from './CodePanel';
import { CreateDialog } from './CreateDialog';
import { InstallDialog } from './InstallDialog';
import { PolicyPanel } from './PolicyPanel';
import { KIND_LABELS, METHOD_STATUS_LABELS, STATE_LABELS, STATE_TONES, capabilitiesText, permissionNames, signatureText } from './labels';
import { useCodePlatformGate } from './code-platform';
import './extensions.css';
import { plural } from '../../components/text';
import { MoreHelp } from '../../components/MoreHelp';
import { OtherActions } from '../../components/OtherActions';

const refreshOn = (n: { entityKind: string }[]) => n.some((x) => ['extension', 'method', 'document_template'].includes(x.entityKind));

/** Marque propre au poste : l'état enregistré de l'extension n'est pas changé (aucune écriture). */
function CodeOffBadge({ refusal }: { refusal: string }) {
  return (
    <Badge tone="warning" title={refusal}>
      Désactivée sur ce poste
    </Badge>
  );
}

function ReasonDialog({
  title,
  intro,
  confirm,
  required,
  onClose,
  onConfirm,
}: {
  title: string;
  intro: string;
  confirm: string;
  required: boolean;
  onClose: () => void;
  onConfirm: (reason: string) => Promise<void>;
}) {
  const [reason, setReason] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  return (
    <Modal
      title={title}
      onClose={onClose}
      footer={
        <>
          <Button disabled={busy} onClick={onClose}>Annuler</Button>
          <Button
            variant="danger"
            disabled={busy || (required && !reason.trim())}
            onClick={async () => {
              setBusy(true);
              setError(null);
              try {
                await onConfirm(reason.trim());
              } catch (e) {
                setError(toApiError(e));
                setBusy(false);
              }
            }}
          >
            {confirm}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>{intro}</p>
      <FormField label={required ? 'Motif' : 'Motif (facultatif)'} htmlFor="extension-reason" required={required}>
        <textarea id="extension-reason" rows={2} value={reason} onChange={(e) => setReason(e.target.value)} />
      </FormField>
    </Modal>
  );
}

/** Détail d’une extension (exporté pour les essais de rendu de la règle de plateforme, reprise SEC-2d). */
export function Detail({ ext, onChanged }: { ext: ExtensionDetail; onChanged: () => void }) {
  const toast = useToast();
  const [dialog, setDialog] = useState<'disable' | 'uninstall' | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const latest = ext.versions.find((v) => v.version === ext.version);
  const gate = useCodePlatformGate();
  const isCode = ext.kind === 'code' && ext.state !== 'uninstalled';
  const codeOff = isCode ? gate.refusal : null;
  // Fermé par défaut (reprise SEC-2d, m-4) : pas de « Réactiver » d'une extension à code tant que le statut manque.
  const reactivationBlocked = isCode && gate.blocked;
  return (
    <section className="card extension-detail" aria-label={`Extension ${ext.name}`}>
      <header className="section-header">
        <h2>
          {ext.name} <span className="muted">v{ext.version}</span> <Badge tone={STATE_TONES[ext.state]}>{STATE_LABELS[ext.state]}</Badge>
          {codeOff && (
            <>
              {' '}
              <CodeOffBadge refusal={codeOff} />
            </>
          )}
        </h2>
        <div className="extension-actions">
          {ext.state === 'active' && <Button onClick={() => setDialog('disable')}>Désactiver…</Button>}
          {ext.state === 'disabled' && !reactivationBlocked && (
            <Button
              onClick={async () => {
                setError(null);
                try {
                  const r = await call('extensions.enable', { id: ext.id });
                  toast.success(`Extension « ${r.name} » réactivée`);
                  onChanged();
                } catch (e) {
                  setError(toApiError(e));
                }
              }}
            >
              Réactiver
            </Button>
          )}
          {ext.state !== 'uninstalled' && (
            <Button variant="danger" onClick={() => setDialog('uninstall')}>
              Désinstaller…
            </Button>
          )}
        </div>
      </header>
      <ErrorBanner error={error} />
      {codeOff && (
        <div className="banner banner-warning" role="note">
          {codeOff} Cette extension reste visible ; elle peut être désactivée ou désinstallée, mais ni exécutée, ni réactivée, ni recevoir de permission sur ce poste.
        </div>
      )}
      {ext.description && <p>{ext.description}</p>}
      <ul className="small">
        <li>
          Identifiant <code>{ext.id}</code> · éditeur : {ext.publisher ?? 'non indiqué'} · licence : {ext.license ?? 'non indiquée'}
        </li>
        <li>Compatibilité : Project OS {ext.compatibility.minAppVersion} ou plus récent · permissions : {permissionNames(ext.permissions)}</li>
        <li>
          Installée le {formatDateTime(ext.installedAt)} par {ext.installedBy}
          {latest && ` · version ${latest.version} installée le ${formatDateTime(latest.installedAt)}`} · versions installées :{' '}
          {ext.versions.map((v) => v.version).join(', ')}
        </li>
        <li>Signature : {signatureText(ext.signature)}</li>
        {ext.stateReason && <li>Motif : {ext.stateReason}</li>}
      </ul>
      {ext.incomplete && (
        <div className="banner banner-warning" role="alert">
          Une installation a été interrompue : réinstallez le même fichier pour la compléter (rien n’est installé en double).
        </div>
      )}
      {ext.state === 'uninstalled' && (
        <div className="banner banner-info">
          Extension désinstallée : ses méthodes et modèles restent disponibles dans l’Espace de travail et dans les projets qui les utilisent, avec leur origine.
        </div>
      )}
      {ext.kind === 'code' && <CodePanel ext={ext} />}
      {ext.contributions.length > 0 && (
      <div className="table-wrap">
        <table className="table">
          <caption className="sr-only">Contributions de l’extension</caption>
          <thead>
            <tr>
              <th>Contribution</th>
              <th>Nature</th>
              <th>État dans l’Espace de travail</th>
              <th>Origine</th>
            </tr>
          </thead>
          <tbody>
            {ext.contributions.map((c) => (
              <tr key={`${c.version}-${c.contributionId}`}>
                <td>
                  <strong>{c.method ? `${c.name} ${c.method.version}` : c.pack ? `${c.name} ${c.pack.version}` : (c.template?.name ?? c.name)}</strong>
                  {c.method && (
                    <div className="small muted">
                      Clé <code>{c.method.key}</code> · {plural(c.method.projectCount, 'projet', 'projets')}
                    </div>
                  )}
                </td>
                <td>{KIND_LABELS[c.kind]}</td>
                <td>
                  {c.method && METHOD_STATUS_LABELS[c.method.status]}
                  {c.template && (!c.template.exists ? 'Absent de l’Espace de travail' : c.template.archived ? 'Archivé' : 'Dans la bibliothèque générique')}
                  {c.pack && (c.pack.exists ? 'Dans la bibliothèque des éléments réutilisables (reste si l’extension est désactivée ou désinstallée)' : 'Absent de la bibliothèque des éléments réutilisables')}
                  {c.disabledByExtension && <div className="small muted">mis hors service par la désactivation</div>}
                </td>
                <td className="small">
                  {c.outcome === 'added' ? `Issue de l’extension « ${ext.name} » ${c.version}` : `Déjà présente avant l’installation de la version ${c.version}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      )}
      {dialog === 'disable' && (
        <ReasonDialog
          title={`Désactiver « ${ext.name} »`}
          intro="Les méthodes apportées ne seront plus proposées pour un nouveau projet (dépréciation réversible) et les modèles seront archivés. Les projets qui les utilisent continuent de fonctionner ; rien n’est retiré."
          confirm="Désactiver"
          required
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await call('extensions.disable', { id: ext.id, reason });
            toast.success(`Extension « ${ext.name} » désactivée`);
            setDialog(null);
            onChanged();
          }}
        />
      )}
      {dialog === 'uninstall' && (
        <ReasonDialog
          title={`Désinstaller « ${ext.name} »`}
          intro="L’extension sera marquée désinstallée. Aucune méthode, version, modèle ni donnée n’est retiré : ses contributions restent disponibles avec leur origine. Pour qu’elles ne soient plus proposées, désactivez d’abord l’extension."
          confirm="Désinstaller"
          required={false}
          onClose={() => setDialog(null)}
          onConfirm={async (reason) => {
            await call('extensions.uninstall', { id: ext.id, ...(reason ? { reason } : {}) });
            toast.success(`Extension « ${ext.name} » désinstallée`);
            setDialog(null);
            onChanged();
          }}
        />
      )}
    </section>
  );
}

export function ExtensionsPage() {
  const list = useQuery(() => call('extensions.list'), [], refreshOn);
  const codeRefusal = useCodePlatformGate().refusal;
  const [selected, setSelected] = useState<string | null>(null);
  const detail = useQuery(() => (selected ? call('extensions.get', { id: selected }) : Promise.resolve(null)), [selected], refreshOn);
  const [dialog, setDialog] = useState<'install' | 'create' | null>(null);

  return (
    <div className="page extensions">
      <header className="page-header">
        <div>
          <h1>Extensions</h1>
          <p className="muted">Des méthodes et des modèles de documents prêts à l’emploi, installés depuis un fichier.</p>
          <MoreHelp>
            <p>
              Une extension à code ne s’exécute que dans un environnement isolé et vérifié, avec les seules permissions accordées ; le logiciel
              fonctionne entièrement sans extension.
            </p>
          </MoreHelp>
        </div>
        <div className="extension-actions">
          <Button variant="primary" onClick={() => setDialog('install')}>
            Installer une extension…
          </Button>
        </div>
      </header>
      <ErrorBanner error={list.error} />
      {list.loading && !list.data && <Spinner />}
      {list.data && list.data.length === 0 && (
        <EmptyState title="Aucune extension installée">Toutes les fonctions du logiciel sont disponibles sans extension.</EmptyState>
      )}
      {list.data && list.data.length > 0 && (
        <div className="table-wrap">
          <table className="table">
            <caption className="sr-only">Extensions de l’Espace de travail</caption>
            <thead>
              <tr>
                <th>Extension</th>
                <th>Version</th>
                <th>État</th>
                <th>Capacités</th>
                <th>Permissions</th>
                <th>Compatibilité</th>
                <th>
                  <span className="sr-only">Gestes</span>
                </th>
              </tr>
            </thead>
            <tbody>
              {list.data.map((e) => (
                <tr key={e.id} className={selected === e.id ? 'extension-selected' : undefined}>
                  <td>
                    <strong>{e.name}</strong>
                    <div className="small muted">{e.publisher ?? e.id}</div>
                    {e.kind === 'code' && (
                      <div className="small">
                        <Badge tone="info">Code isolé</Badge>{' '}
                        {e.signature.status !== 'valid' && <Badge tone="warning">Non vérifiée</Badge>}
                      </div>
                    )}
                  </td>
                  <td>{e.version}</td>
                  <td>
                    <Badge tone={STATE_TONES[e.state]}>{STATE_LABELS[e.state]}</Badge>
                    {codeRefusal && e.kind === 'code' && e.state !== 'uninstalled' && (
                      <div>
                        <CodeOffBadge refusal={codeRefusal} />
                      </div>
                    )}
                    {!codeRefusal && e.grantsToRenew > 0 && (
                      <div>
                        <Badge tone="warning" title="Un accord ne vaut que sur le poste où il a été donné : ouvrez le détail pour les redonner ici.">
                          {plural(e.grantsToRenew, 'accord à redonner', 'accords à redonner')}
                        </Badge>
                      </div>
                    )}
                    {e.incomplete && <div className="small text-warning">installation incomplète</div>}
                  </td>
                  <td>{capabilitiesText(e.capabilities)}</td>
                  <td>{permissionNames(e.permissions)}</td>
                  <td>Project OS {e.compatibility.minAppVersion}+</td>
                  <td>
                    <Button size="sm" onClick={() => setSelected(e.id)} aria-label={`Détails de ${e.name}`}>
                      Détails
                    </Button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      <ErrorBanner error={detail.error} />
      {detail.data && <Detail ext={detail.data} onChanged={() => { list.reload(); detail.reload(); }} />}
      <PolicyPanel />
      {/* Audit de simplicité (S4) : créer une extension est un geste de développeur, replié sous « Autres gestes ». */}
      <OtherActions what="Créer une extension">
        <Button onClick={() => setDialog('create')}>Créer une extension…</Button>
      </OtherActions>
      {dialog === 'install' && (
        <InstallDialog
          onClose={() => setDialog(null)}
          onInstalled={(id) => {
            setDialog(null);
            setSelected(id);
            list.reload();
            detail.reload();
          }}
        />
      )}
      {dialog === 'create' && <CreateDialog onClose={() => setDialog(null)} />}
    </div>
  );
}
