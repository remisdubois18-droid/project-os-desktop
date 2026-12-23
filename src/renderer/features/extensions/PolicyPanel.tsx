/**
 * Politique de signature des extensions de l'espace (R-29) : exiger une signature, liste d'éditeurs approuvés (par
 * empreinte de clé). Décidée par le propriétaire de l'espace.
 */
import { useEffect, useState } from 'react';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { ReadFailed } from '../../components/query-state';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import type { ExtensionScope } from '../../../core/contracts/api/extensions';
import { EXTENSION_PERMISSIONS, isUnscopedPermission } from '../../../core/extensions/permissions';
import { formatFingerprint } from '../../../core/extensions/signature';
import { EMPTY_SCOPE, ScopeFields, toScope, type ScopeDraft } from './CodePanel';

export function PolicyPanel() {
  const toast = useToast();
  const policy = useQuery(() => call('extensions.policy'), [], (n) => n.some((x) => x.entityKind === 'extension'));
  /** Politique non lue : rien ne s'enregistre, sinon les éditeurs approuvés et le plafond seraient remplacés par du vide. */
  // Une relecture en échec ferme aussi le formulaire : repartir d'une politique ancienne retirerait un éditeur approuvé depuis.
  const unread = !policy.data || policy.failed;
  const [open, setOpen] = useState(false);
  const [require, setRequire] = useState(true);
  const [approved, setApproved] = useState<{ fingerprint: string; name: string }[]>([]);
  const [fingerprint, setFingerprint] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const projects = useQuery(() => call('projects.list'), []);
  const [ceilPermission, setCeilPermission] = useState('');
  const [ceilScope, setCeilScope] = useState<ScopeDraft>(EMPTY_SCOPE);
  const projectName = (id: string) => projects.data?.find((p) => p.id === id)?.name ?? id;
  const scopeLabel = (sc: ExtensionScope) =>
    sc.kind === 'workspace'
      ? 'tout l’Espace de travail'
      : sc.kind === 'project'
        ? `le projet « ${projectName(sc.projectId)} »`
        : sc.kind === 'type'
          ? `les objets de type « ${sc.typeKey} »${sc.projectId ? ` du projet « ${projectName(sc.projectId)} »` : ''}`
          : `l’objet ${sc.objectId}`;
  const ceiling = policy.data?.ceiling ?? null;
  const saveCeiling = (next: { permission: string; scope: ExtensionScope }[] | null) => save({ requireSignature: require, approvedPublishers: approved, ceiling: next });
  useEffect(() => {
    if (policy.data) {
      setRequire(policy.data.requireSignature);
      setApproved(policy.data.approvedPublishers);
    }
  }, [policy.data]);
  const save = async (next: { requireSignature: boolean; approvedPublishers: { fingerprint: string; name: string }[]; ceiling?: { permission: string; scope: ExtensionScope }[] | null }) => {
    setError(null);
    try {
      await call('extensions.setPolicy', next);
      toast.success('Politique des extensions enregistrée');
      policy.reload();
    } catch (e) {
      setError(toApiError(e));
    }
  };
  return (
    <details className="card extension-policy" open={open || !!policy.error} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary>Politique de signature de l’Espace de travail</summary>
      <ErrorBanner error={error} />
      {policy.error && <ReadFailed what="la politique des extensions" error={policy.error} onRetry={policy.reload} stale={!!policy.data} />}
      <p className="small muted">
        La signature atteste l’identité de la clé de l’éditeur et l’intégrité du paquet ; elle n’accorde aucune permission. Par défaut, toute extension
        non signée est refusée. Si vous décochez la case, une extension non signée s’installe seulement sur votre consentement explicite et reste
        marquée « non vérifiée ». Seule une clé approuvée ci-dessous vaut « éditeur vérifié » : une autre clé est présentée comme « éditeur non
        reconnu », et, tant que la signature est exigée, son installation demande d’approuver son empreinte après l’avoir comparée à celle que
        l’éditeur vous a communiquée.
      </p>
      <fieldset className="extension-policy-fields" disabled={unread}>
      <label>
        <input
          type="checkbox"
          checked={require}
          onChange={(e) => {
            setRequire(e.target.checked);
            void save({ requireSignature: e.target.checked, approvedPublishers: approved });
          }}
        />{' '}
        Exiger une signature valide pour toute extension installée dans cet Espace de travail
      </label>
      <h4>Éditeurs approuvés</h4>
      {approved.length === 0 ? (
        <p className="small muted">Aucun pour l’instant : une clé s’approuve ici, ou à la première installation d’une extension qu’elle signe.</p>
      ) : (
        <ul>
          {approved.map((a) => (
            <li key={a.fingerprint}>
              {a.name} — <code>{formatFingerprint(a.fingerprint)}</code>{' '}
              <Button size="sm" onClick={() => void save({ requireSignature: require, approvedPublishers: approved.filter((x) => x.fingerprint !== a.fingerprint) })}>
                Retirer
              </Button>
            </li>
          ))}
        </ul>
      )}
      <div className="extension-actions">
        <FormField label="Empreinte de la clé" htmlFor="policy-fingerprint" hint="64 caractères hexadécimaux, affichés à l’inspection d’une extension signée.">
          <input id="policy-fingerprint" value={fingerprint} onChange={(e) => setFingerprint(e.target.value)} />
        </FormField>
        <FormField label="Nom de l’éditeur" htmlFor="policy-name">
          <input id="policy-name" value={name} onChange={(e) => setName(e.target.value)} />
        </FormField>
        <Button
          disabled={!fingerprint.trim() || !name.trim()}
          onClick={() => {
            const fp = fingerprint.replace(/\s+/g, '').toLowerCase();
            void save({ requireSignature: require, approvedPublishers: [...approved, { fingerprint: fp, name: name.trim() }] }).then(() => {
              setFingerprint('');
              setName('');
            });
          }}
        >
          Approuver l’éditeur
        </Button>
      </div>
      <h4>Plafond des accords</h4>
      <p className="small muted">
        Le plafond limite ce qui peut être accordé aux extensions de cet Espace de travail ; un accord existant hors du plafond n’ouvre plus rien. Sans plafond, seules
        les permissions demandées et accordées explicitement comptent.
      </p>
      {ceiling === null ? (
        <p>
          Aucun plafond. <Button size="sm" onClick={() => void saveCeiling([])}>Fixer un plafond (vide : aucune permission)</Button>
        </p>
      ) : (
        <>
          {ceiling.length === 0 && <p className="small">Plafond vide : aucune permission ne peut être accordée.</p>}
          <ul aria-label="Plafond des accords">
            {ceiling.map((c, i) => (
              <li key={i}>
                {c.permission} — {scopeLabel(c.scope)}{' '}
                <Button size="sm" onClick={() => void saveCeiling(ceiling.filter((_, k) => k !== i))}>
                  Retirer
                </Button>
              </li>
            ))}
          </ul>
          <div className="extension-actions">
            <select aria-label="Permission du plafond" value={ceilPermission} onChange={(e) => setCeilPermission(e.target.value)}>
              <option value="">— Permission —</option>
              {EXTENSION_PERMISSIONS.filter((p) => p.available).map((p) => (
                <option key={p.id} value={p.id}>
                  {p.label} ({p.id})
                </option>
              ))}
            </select>
            {ceilPermission && !isUnscopedPermission(ceilPermission) && (
              <ScopeFields idPrefix="ceiling" projects={projects.data ?? []} value={ceilScope} onChange={setCeilScope} />
            )}
            <Button
              size="sm"
              disabled={!projects.data || !ceilPermission || (!isUnscopedPermission(ceilPermission) && !toScope(ceilScope))}
              onClick={() => {
                const scope: ExtensionScope = isUnscopedPermission(ceilPermission) ? { kind: 'workspace' } : toScope(ceilScope)!;
                void saveCeiling([...ceiling, { permission: ceilPermission, scope }]).then(() => {
                  setCeilPermission('');
                  setCeilScope(EMPTY_SCOPE);
                });
              }}
            >
              Ajouter au plafond
            </Button>
            <Button size="sm" onClick={() => void saveCeiling(null)}>
              Retirer le plafond
            </Button>
          </div>
        </>
      )}
      </fieldset>
      <div className="banner banner-info">
        Réseau : le courtier limite une extension aux hôtes déclarés et accordés, mais il ne peut pas vérifier ce qu’elle fait des données envoyées, ni
        qu’elle n’utilise pas un service d’intelligence artificielle. Une sortie d’IA destinée à l’état officiel doit passer par une proposition validée
        par une personne : n’accordez le réseau qu’à une extension de confiance.
      </div>
    </details>
  );
}
