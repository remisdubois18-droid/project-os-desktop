/**
 * Création de brouillons (UC-07) : méthode vide, copie d'une méthode (nouvelle clé `user.*`),
 * nouvelle version d'une méthode de l'espace.
 *
 * SM-12 (E02, E04) : la copie s'appelle « Adapter une méthode existante » et choisit sa méthode de départ (« Partir de ») ; le
 * nom court et le numéro de version sont rangés sous « Plus d’options » (aucune clé en vue simple), qui s'ouvre de lui-même
 * quand l'un des deux est en erreur.
 */
import { useMemo, useRef, useState, type FormEvent } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { METHOD_KEY_PATTERN, SEMVER_PATTERN } from '../../../core/contracts/method';
import { bumpMinor, compareSemver, maxSemver } from '../../../core/domain/semver';
import { slugify } from '../../../core/domain/text';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { copyName, isLibraryKey } from '../../../core/studio/library';
import { GALLERY, sameNameWarning, sourceChoices } from '../../../core/studio/gallery';

import { afterLeaveGuards, useDirtyGuard } from '../../components/leave-guard';
import { MOTS } from './mots-methodes';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';

/** `archivedKeys` : clés que ne portent plus que des brouillons archivés (SM-11) ; elles restent réservées, la clé calculée les saute. */
export function uniqueMethodKey(name: string, methods: readonly Pick<MethodVersionSummary, 'key'>[], archivedKeys: readonly string[] = []): string {
  const taken = new Set([...methods.map((m) => m.key), ...archivedKeys]);
  const base = `user.${slugify(name)}`;
  let key = base;
  for (let i = 2; taken.has(key); i++) key = `${base}_${i}`;
  return key;
}

export type CreateRequest =
  | { kind: 'blank' }
  /** `from` absent : la méthode de départ se choisit dans la fenêtre (« Adapter une méthode existante » du bandeau). */
  | { kind: 'copy'; from?: MethodVersionSummary; forSigning?: true }
  | { kind: 'version'; from: MethodVersionSummary; forSigning?: true };

/**
 * « Préparer pour la signature » (STU-05, D-470) : un nouveau brouillon s'écrit toujours au format qui se signe, donc une nouvelle version
 * d'une méthode de l'espace, ou une copie d'une méthode fournie ou prête à l'emploi (elles ne reçoivent pas de version). La version de
 * départ ne change pas.
 */
export function prepareForSigning(from: MethodVersionSummary): CreateRequest {
  return { kind: from.origin === 'builtin' || isLibraryKey(from.key) ? 'copy' : 'version', from, forSigning: true };
}

export function CreateDialog({
  request,
  methods,
  archivedKeys = [],
  onClose,
  onCreated,
}: {
  request: CreateRequest;
  methods: MethodVersionSummary[];
  archivedKeys?: readonly string[];
  onClose: () => void;
  onCreated: (record: MethodVersionRecord) => void;
}) {
  // « Partir de » : toute version publiée de l'espace, méthodes fournies d'abord puis ordre alphabétique, version récente d'abord.
  /** ERG-09, STU-13 : la dernière version de chaque méthode ; les anciennes sur demande (case décochée d'office). */
  const [showOld, setShowOld] = useState(false);
  const [source, setSource] = useState<MethodVersionSummary | undefined>(request.kind === 'copy' ? request.from : undefined);
  const choices = useMemo(() => sourceChoices(methods, showOld, source), [methods, showOld, source]);
  const sourceId = (m: Pick<MethodVersionSummary, 'key' | 'version'>) => `${m.key}@${m.version}`;
  /** Une méthode a-t-elle plusieurs versions publiées (case « Afficher les anciennes versions » utile) ? */
  const hasOld = useMemo(() => {
    const seen = new Set<string>();
    for (const m of methods.filter((x) => x.status === 'published')) {
      if (seen.has(m.key)) return true;
      seen.add(m.key);
    }
    return false;
  }, [methods]);
  /** Méthode de départ : celle de la demande, sinon celle choisie dans « Partir de ». */
  const from = request.kind === 'version' ? request.from : request.kind === 'copy' ? source : undefined;
  const initialName = request.kind === 'blank' ? '' : request.kind === 'copy' ? (request.from ? copyName(request.from.name) : '') : request.from.name;
  const [name, setName] = useState(initialName);
  /** Le nom proposé suit la méthode de départ tant que la personne ne l'a pas écrit elle-même. */
  const [nameTouched, setNameTouched] = useState(false);
  const [moreOpen, setMoreOpen] = useState(false);
  const [key, setKey] = useState<string | null>(null);
  const versions = request.kind === 'version' ? methods.filter((m) => m.key === request.from.key).map((m) => m.version) : [];
  const [version, setVersion] = useState(request.kind === 'version' ? bumpMinor(maxSemver(versions) ?? request.from.version) : '1.0.0');
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const snapshot = JSON.stringify([name, key, version]);
  const savedSnapshot = useRef(snapshot);
  useDirtyGuard(() => snapshot !== savedSnapshot.current);
  const close = () => { if (!busy) afterLeaveGuards(onClose); };
  const effectiveKey = key ?? uniqueMethodKey(name || 'nouvelle methode', methods, archivedKeys);
  const keyInvalid = request.kind !== 'version' && (!METHOD_KEY_PATTERN.test(effectiveKey) || effectiveKey.startsWith('builtin.') || isLibraryKey(effectiveKey));
  const versionInvalid = !SEMVER_PATTERN.test(version);

  const sourceMissing = request.kind === 'copy' && !from;
  /** STU-06 : nom déjà porté par une autre méthode (avertissement, jamais un refus) ; une nouvelle version garde son nom. */
  const homonym = request.kind === 'version' ? null : sameNameWarning(name, methods);
  /** Une erreur sur le nom court ou sur le numéro, saisie ou rendue par le noyau, ouvre « Plus d’options » d'elle-même. */
  const hiddenIssue = keyInvalid || versionInvalid || (error?.issues ?? []).some((i) => i.path === 'key' || i.path === 'version') || (error !== null && /nom court|version/i.test(error.message));

  const forSigning = request.kind !== 'blank' && request.forSigning === true;
  /** Versions de la méthode plus récentes que celle à préparer : le brouillon reprendrait un contenu plus ancien, on le dit. */
  const newer = forSigning && request.kind === 'version' ? methods.filter((m) => m.key === request.from.key && compareSemver(m.version, request.from.version) > 0) : [];
  const newerReleased = maxSemver(newer.filter((m) => m.status !== 'draft').map((m) => m.version));
  /** Un brouillon plus ancien que la dernière version publiée ne se publie plus : il n'est pas conseillé. */
  const newerDraft = maxSemver(newer.filter((m) => m.status === 'draft' && (!newerReleased || compareSemver(m.version, newerReleased) > 0)).map((m) => m.version));

  /** Modèles publiés qui serviront aussi aux projets de la copie (SM-19) : dit ici, sinon on les refait un par un. */
  const copiedKey = request.kind === 'copy' ? from?.key : undefined;
  const templates = useQuery(async () => (copiedKey ? (await call('documents.listTemplates', { methodKey: copiedKey })).filter((t) => t.publishedVersion !== null).length : 0), [copiedKey]);

  const title = forSigning ? `Préparer « ${(from ?? request.from)?.name ?? ''} » pour la signature` : request.kind === 'blank' ? 'Créer une méthode vide' : request.kind === 'copy' ? 'Adapter une méthode existante' : `Nouvelle version de « ${request.from.name} »`;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const ref = from ? { key: from.key, version: from.version } : undefined;
      const record =
        request.kind === 'version'
          ? await call('methods.createDraft', { from: ref!, version, name: name.trim() || request.from.name })
          : await call('methods.createDraft', { ...(ref ? { from: ref } : {}), key: effectiveKey, version, name: name.trim() });
      savedSnapshot.current = snapshot;
      onCreated(record);
    } catch (err) {
      setError(toApiError(err));
    } finally {
      setBusy(false);
    }
  };

  const versionField = (
    <FormField label={MOTS.versionNumber} htmlFor="studio-create-version" hint={MOTS.versionNumberHint} error={versionInvalid ? 'Version attendue au format 1.0.0.' : undefined}>
      <input id="studio-create-version" value={version} maxLength={32} onChange={(e) => setVersion(e.target.value)} />
    </FormField>
  );

  return (
    <Modal
      title={title}
      onClose={close}
      ownQuestion
      footer={
        <>
          <Button disabled={busy} onClick={close}>Annuler</Button>
          <Button variant="primary" type="submit" form="studio-create-form" disabled={busy || sourceMissing || !name.trim() || keyInvalid || versionInvalid}>
            Créer le brouillon
          </Button>
        </>
      }
    >
      <form id="studio-create-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        {forSigning && (
          <p data-studio-prepare-signing>
            Project OS crée {request.kind === 'version' ? 'une nouvelle version' : 'une copie'} avec le même contenu, en brouillon. Publiez-la, puis exportez-la : la case « Signer » sera
            disponible.
          </p>
        )}
        {(newerReleased || newerDraft) && (
          <div className="banner banner-warning small" role="status" data-studio-prepare-newer>
            {newerDraft
              ? `Un brouillon ${newerDraft} de cette méthode existe déjà : une fois publié, il pourra être signé, sans autre préparation. `
              : `La version ${newerReleased} de cette méthode est plus récente : exportez plutôt celle-ci, si c’est elle que vous voulez partager. `}
            Le nouveau brouillon reprendrait le contenu de la version {request.kind === 'version' ? request.from.version : ''}.
          </div>
        )}
        {request.kind === 'version' && (
          <p className="muted">
            Le brouillon reprend le contenu de la version {request.from.version}. Les projets existants resteront sur leur version tant que vous ne les aurez pas fait changer de version.
          </p>
        )}
        {request.kind === 'copy' && (
          <FormField label="Partir de" htmlFor="studio-create-from" required hint={sourceMissing ? GALLERY.chooseSource : 'L’originale ne change pas.'}>
            <select
              id="studio-create-from"
              value={from ? sourceId(from) : ''}
              onChange={(e) => {
                const chosen = choices.find((c) => sourceId(c.summary) === e.target.value)?.summary;
                setSource(chosen);
                if (chosen && !nameTouched) setName(copyName(chosen.name));
              }}
            >
              <option value="">Choisir une méthode…</option>
              {choices.map((c) => (
                <option key={sourceId(c.summary)} value={sourceId(c.summary)}>
                  {c.label}
                </option>
              ))}
              {from && !choices.some((c) => sourceId(c.summary) === sourceId(from)) && (
                <option value={sourceId(from)}>
                  {from.name} — version {from.version}
                </option>
              )}
            </select>
          </FormField>
        )}
        {request.kind === 'copy' && hasOld && (
          <label className="checkbox small">
            <input type="checkbox" checked={showOld} onChange={(e) => setShowOld(e.target.checked)} /> {GALLERY.showOldVersions}
          </label>
        )}
        {request.kind === 'copy' && from && (from.origin === 'builtin' || isLibraryKey(from.key)) && (
          <p className="muted">
            La méthode {from.origin === 'builtin' ? 'fournie' : 'prête à l’emploi'} reste intacte : la copie est une nouvelle méthode de l’Espace de travail, modifiable librement.
          </p>
        )}
        {copiedKey && !!templates.data && (
          <p className="muted" data-studio-copy-templates>
            {plural(templates.data, 'modèle de document publié sert', 'modèles de documents publiés servent')} à cette méthode. Les projets de la copie s’en serviront aussi, sans rien refaire.
          </p>
        )}
        <FormField label="Nom de la méthode" htmlFor="studio-create-name" required>
          <input
            id="studio-create-name"
            value={name}
            maxLength={120}
            onChange={(e) => {
              setName(e.target.value);
              setNameTouched(true);
            }}
            required
          />
        </FormField>
        {homonym && (
          <div className="banner banner-warning small" role="status" data-studio-homonym>
            Une méthode {homonym.origin} s’appelle déjà « {homonym.taken} » : deux méthodes porteraient le même nom, dans la galerie et dans « Nouveau projet ».{' '}
            <Button
              size="sm"
              onClick={() => {
                setName(homonym.suggestion);
                setNameTouched(true);
              }}
            >
              Nommer « {homonym.suggestion} »
            </Button>
          </div>
        )}
        {request.kind === 'version' ? (
          versionField
        ) : (
          <details
            className="studio-more"
            open={moreOpen || hiddenIssue}
            onToggle={(e) => {
              // Tant qu'un de ses champs est en erreur, la section reste ouverte : la raison du bouton en attente se lit toujours.
              if (hiddenIssue && !e.currentTarget.open) e.currentTarget.open = true;
              else setMoreOpen(e.currentTarget.open);
            }}
          >
            <summary>{GALLERY.moreOptions}</summary>
            <FormField
              label={MOTS.methodShortName}
              htmlFor="studio-create-key"
              hint={MOTS.methodShortNameHint}
              error={keyInvalid ? 'Nom court invalide : minuscules, chiffres, « _ » et « . », sans les préfixes réservés « builtin. » et « pret. ».' : undefined}
            >
              <input id="studio-create-key" value={effectiveKey} maxLength={120} onChange={(e) => setKey(e.target.value)} />
            </FormField>
            {versionField}
          </details>
        )}
      </form>
    </Modal>
  );
}
