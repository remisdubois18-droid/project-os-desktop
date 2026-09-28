/**
 * Politique de signature des extensions de l'espace (R-29) : exiger une signature, liste d'éditeurs approuvés (par
 * empreinte de clé). Décidée par le propriétaire de l'espace en attendant les comptes et les rôles.
 */
import { useEffect, useState } from 'react';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { useToast } from '../../components/toast';
import { formatFingerprint } from '../../../core/extensions/signature';

export function PolicyPanel() {
  const toast = useToast();
  const policy = useQuery(() => call('extensions.policy'), [], (n) => n.some((x) => x.entityKind === 'extension'));
  const [require, setRequire] = useState(false);
  const [approved, setApproved] = useState<{ fingerprint: string; name: string }[]>([]);
  const [fingerprint, setFingerprint] = useState('');
  const [name, setName] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  useEffect(() => {
    if (policy.data) {
      setRequire(policy.data.requireSignature);
      setApproved(policy.data.approvedPublishers);
    }
  }, [policy.data]);
  const save = async (next: { requireSignature: boolean; approvedPublishers: { fingerprint: string; name: string }[] }) => {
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
    <details className="card extension-policy">
      <summary>Politique de signature de l’espace</summary>
      <ErrorBanner error={error ?? policy.error} />
      <p className="small muted">
        La signature atteste l’identité de la clé de l’éditeur et l’intégrité du paquet ; elle n’accorde aucune permission. Sans politique, une extension
        à code non signée s’installe seulement sur votre consentement explicite et reste marquée « non vérifiée ».
      </p>
      <label>
        <input
          type="checkbox"
          checked={require}
          onChange={(e) => {
            setRequire(e.target.checked);
            void save({ requireSignature: e.target.checked, approvedPublishers: approved });
          }}
        />{' '}
        Exiger une signature valide pour toute extension installée dans cet espace
      </label>
      <h4>Éditeurs approuvés</h4>
      {approved.length === 0 ? (
        <p className="small muted">Aucun : tout éditeur dont la signature est valide est accepté.</p>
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
    </details>
  );
}
