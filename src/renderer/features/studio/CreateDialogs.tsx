/**
 * Création de brouillons (UC-07) : méthode vierge, copie d'une méthode (nouvelle clé `user.*`),
 * nouvelle version d'une méthode de l'espace.
 */
import { useRef, useState, type FormEvent } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { METHOD_KEY_PATTERN, SEMVER_PATTERN } from '../../../core/contracts/method';
import { bumpMinor, maxSemver } from '../../../core/domain/semver';
import { slugify } from '../../../core/domain/text';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { isLibraryKey } from '../../../core/studio/library';

import { confirmLeaveGuards, useDirtyGuard } from '../../components/leave-guard';

function uniqueMethodKey(name: string, methods: MethodVersionSummary[]): string {
  const taken = new Set(methods.map((m) => m.key));
  const base = `user.${slugify(name)}`;
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  return key;
}

export type CreateRequest =
  | { kind: 'blank' }
  | { kind: 'copy'; from: MethodVersionSummary }
  | { kind: 'version'; from: MethodVersionSummary };

export function CreateDialog({
  request,
  methods,
  onClose,
  onCreated,
}: {
  request: CreateRequest;
  methods: MethodVersionSummary[];
  onClose: () => void;
  onCreated: (record: MethodVersionRecord) => void;
}) {
  // Copie d'une méthode prête à l'emploi : la mention « (inspirée de …) » n'est pas reprise dans le nom (stu-T3a, Q-STU-1).
  const copyName = (name: string) => `${name.replace(/\s*\(inspirée d[^)]*\)\s*$/, '')} (copie)`;
  const initialName = request.kind === 'blank' ? '' : request.kind === 'copy' ? copyName(request.from.name) : request.from.name;
  const [name, setName] = useState(initialName);
  const [key, setKey] = useState<string | null>(null);
  const versions = request.kind === 'version' ? methods.filter((m) => m.key === request.from.key).map((m) => m.version) : [];
  const [version, setVersion] = useState(request.kind === 'version' ? bumpMinor(maxSemver(versions) ?? request.from.version) : '1.0.0');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const snapshot = JSON.stringify([name, key, version]);
  const savedSnapshot = useRef(snapshot);
  useDirtyGuard(() => snapshot !== savedSnapshot.current);
  const close = () => { if (!busy && confirmLeaveGuards()) onClose(); };
  const effectiveKey = key ?? uniqueMethodKey(name || 'nouvelle methode', methods);
  const keyInvalid = request.kind !== 'version' && (!METHOD_KEY_PATTERN.test(effectiveKey) || effectiveKey.startsWith('builtin.') || isLibraryKey(effectiveKey));
  const versionInvalid = !SEMVER_PATTERN.test(version);

  const title =
    request.kind === 'blank' ? 'Nouvelle méthode' : request.kind === 'copy' ? `Copier « ${request.from.name} » v${request.from.version}` : `Nouvelle version de « ${request.from.name} »`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const from = request.kind === 'blank' ? undefined : { key: request.from.key, version: request.from.version };
      const record =
        request.kind === 'version'
          ? await call('methods.createDraft', { from: from!, version, name: name.trim() || request.from.name })
          : await call('methods.createDraft', { ...(from ? { from } : {}), key: effectiveKey, version, name: name.trim() });
      savedSnapshot.current = snapshot;
      onCreated(record);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={title}
      onClose={close}
      footer={
        <>
          <Button disabled={busy} onClick={close}>Annuler</Button>
          <Button variant="primary" type="submit" form="studio-create-form" disabled={busy || !name.trim() || keyInvalid || versionInvalid}>
            Créer le brouillon
          </Button>
        </>
      }
    >
      <form id="studio-create-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        {request.kind === 'version' && (
          <p className="muted">
            Le brouillon reprend le contenu de la version {request.from.version}. Les projets existants resteront sur leur version tant qu’ils n’auront pas été migrés.
          </p>
        )}
        {request.kind === 'copy' && request.from.origin === 'builtin' && (
          <p className="muted">La méthode fournie reste intacte : la copie est une nouvelle méthode de l’espace, modifiable librement.</p>
        )}
        <FormField label="Nom de la méthode" htmlFor="studio-create-name" required>
          <input id="studio-create-name" value={name} maxLength={120} onChange={(e) => setName(e.target.value)} required />
        </FormField>
        {request.kind !== 'version' && (
          <FormField
            label="Clé technique"
            htmlFor="studio-create-key"
            hint="Identifiant stable de la méthode, utilisé pour les versions et l’échange de packs."
            error={keyInvalid ? 'Clé invalide : minuscules, chiffres, « _ » et « . », sans le préfixe « builtin. ».' : undefined}
          >
            <input id="studio-create-key" value={effectiveKey} maxLength={120} onChange={(e) => setKey(e.target.value)} />
          </FormField>
        )}
        <FormField label="Version" htmlFor="studio-create-version" hint="Format MAJEUR.MINEUR.CORRECTIF." error={versionInvalid ? 'Version attendue au format 1.0.0.' : undefined}>
          <input id="studio-create-version" value={version} maxLength={32} onChange={(e) => setVersion(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
