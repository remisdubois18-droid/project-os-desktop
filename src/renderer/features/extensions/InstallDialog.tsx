/**
 * Installation d'une extension en deux temps (UC-38) : inspection du fichier choisi (rien n'est écrit), rapport
 * lisible (ce qui sera ajouté, ce qui existe déjà, ce qui est refusé et pourquoi), puis installation confirmée.
 * Extension à code (R-17, R-29, lot X2) : signature affichée, accord explicite de chaque permission demandée avec sa
 * portée, consentement explicite exigé pour une extension non signée.
 */
import { useEffect, useState, type FormEvent } from 'react';
import type { ExtensionInspection } from '../../../core/contracts/api/extensions';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Badge, Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { EMPTY_GRANT, GrantFields, toGrant, type GrantDraft } from './CodePanel';
import { isOneProjectRead } from './scope-choices';
import { blockedHelp } from '../../../core/extensions/blocked';
import { grantText, permissionName } from '../../../core/extensions/permissions';
import { formatFingerprint } from '../../../core/extensions/signature';
import { ACTION_LABELS, ACTION_TONES, FILE_FILTERS, KIND_LABELS, MODE_LABELS, SEVERITY_BANNERS, SEVERITY_LABELS, permissionNames, signatureText } from './labels';
import { plural } from '../../components/text';

/** Constats qui signalent du code, un script ou du contenu actif (macros…) : NOUVEAU-R-9. */
const CODE_FINDINGS = new Set(['executable', 'template_active_content']);

/** Pourquoi l'extension ne peut pas être installée : qui peut agir (la personne, une mise à jour, l'auteur). */
export function BlockedHelp({ inspection }: { inspection: ExtensionInspection }) {
  return (
    <>
      {blockedHelp(inspection.findings).map((t) => (
        <p key={t} className="text-danger">
          {t}
        </p>
      ))}
    </>
  );
}

/** Rapport d'inspection (exporté pour les essais de rendu). */
export function Report({ inspection }: { inspection: ExtensionInspection }) {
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
        <li>Permissions demandées : {permissionNames(m.permissions)}</li>
        <li>Signature : {signatureText(inspection.signature)}</li>
        <li>
          {findings.some((f) => CODE_FINDINGS.has(f.code))
            ? 'Code exécutable, script ou contenu actif signalé : voir les constats bloquants ci-dessous (rien ne sera exécuté ni installé)'
            : inspection.execution
              ? `Code : un fichier (${inspection.execution.entry}), exécuté seulement dans un environnement isolé par le système et vérifié ; sans lui, l’exécution échoue, sans repli`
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
      {inspection.contributions.length > 0 && (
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
                  <strong>{c.method ? `${c.method.name} ${c.method.version}` : c.pack ? `${c.pack.name} ${c.pack.version}` : c.name}</strong>
                  {c.method && (
                    <div className="small muted">
                      Clé <code>{c.method.key}</code> · types : {c.method.summary.objectTypes.join(', ') || 'aucun'}
                    </div>
                  )}
                  {c.pack && (
                    <div className="small muted">
                      Clé <code>{c.pack.key}</code> · {plural(c.pack.counts.workflows, 'jeu de statuts', 'jeux de statuts')}, {plural(c.pack.counts.forms, 'formulaire', 'formulaires')}, {plural(c.pack.counts.templates, 'modèle référencé', 'modèles référencés')}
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
      )}
    </div>
  );
}

/** Accord d'une permission demandée : accordée ou non, portée. */
interface GrantChoice {
  granted: boolean;
  draft: GrantDraft;
}

export function PermissionConsent({
  inspection,
  choices,
  onChange,
  acceptUnsigned,
  onAcceptUnsigned,
  keep,
  onKeep,
}: {
  inspection: ExtensionInspection;
  choices: Record<string, GrantChoice>;
  onChange: (permission: string, c: GrantChoice) => void;
  acceptUnsigned: boolean;
  onAcceptUnsigned: (v: boolean) => void;
  keep: Set<string>;
  onKeep: (id: string, v: boolean) => void;
}) {
  const projects = useQuery(() => call('projects.list'), []);
  return (
    <section className="extension-consent" aria-label="Accord des permissions">
      <h3>Accord explicite</h3>
      {inspection.permissionRequests.length === 0 && <p className="small">Aucune permission demandée : le code ne pourra rien lire.</p>}
      {inspection.permissionRequests.map((r) => {
        const c = choices[r.permission] ?? { granted: false, draft: EMPTY_GRANT };
        return (
          <div key={r.permission} className="extension-permission">
            <label>
              <input type="checkbox" disabled={!r.available} checked={c.granted} onChange={(e) => onChange(r.permission, { ...c, granted: e.target.checked })} /> Accorder «{' '}
              {r.label} »
              {r.granted
                ? ` — déjà accordée : ${inspection.existingGrants
                    .filter((g) => g.permission === r.permission)
                    .map((g) => grantText(g))
                    .join(' ; ')}`
                : ''}
            </label>
            <div className="small muted">{r.description}</div>
            {c.granted && (
              <GrantFields
                idPrefix={`consent-${r.permission}`}
                permission={r.permission}
                requested={inspection.manifest?.permissions ?? []}
                projects={projects.data ?? []}
                declaredHosts={inspection.manifest?.network?.hosts ?? []}
                value={c.draft}
                onChange={(v) => onChange(r.permission, { ...c, draft: v })}
              />
            )}
          </div>
        );
      })}
      {inspection.grantsNeedReconfirmation && (
        <div className="extension-reconfirm" aria-label="Accords à reconduire">
          <p className="small">
            Ce paquet n’a aucune identité commune avec la version installée (paquet non signé, ou première signature d’une extension installée non signée). Les accords existants ne sont repris que si vous les
            reconduisez ; les autres seront retirés.
          </p>
          {inspection.existingGrants.map((g) => {
            // EC-53, LN4-2 : version qui déclare relayer une IA → « Appliquer sans confirmation » retiré quoi qu'il arrive.
            const ai = g.permission === 'data.apply' && inspection.manifest?.relaysAiOutput === true;
            // FDP-12 : lecture de plusieurs projets, retirée d'une extension reliée au réseau.
            const wide = isOneProjectRead(g.permission, inspection.manifest?.permissions ?? []) && (g.scope?.kind === 'workspace' || (g.scope?.kind === 'type' && !g.scope.projectId));
            const dropped = ai || wide;
            return (
              <label key={g.id} className="extension-unsigned">
                <input type="checkbox" checked={!dropped && keep.has(g.id)} disabled={dropped} onChange={(e) => onKeep(g.id, e.target.checked)} /> Reconduire « {permissionName(g.permission)} » —{' '}
                {grantText(g)}
                {dropped && <span className="text-warning"> — sera retiré ({ai ? 'sortie d’IA relayée' : 'un seul projet à la fois'})</span>}
              </label>
            );
          })}
        </div>
      )}
      {inspection.requiresUnsignedConsent && (
        <label className="extension-unsigned">
          <input type="checkbox" checked={acceptUnsigned} onChange={(e) => onAcceptUnsigned(e.target.checked)} /> J’accepte d’installer cette extension non signée
          : son éditeur et son intégrité ne sont pas vérifiés ; elle sera marquée « non vérifiée » et restera isolée.
        </label>
      )}
    </section>
  );
}

export function InstallDialog({ onClose, onInstalled }: { onClose: () => void; onInstalled: (id: string) => void }) {
  const toast = useToast();
  const [path, setPath] = useState('');
  const [inspection, setInspection] = useState<ExtensionInspection | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const [choices, setChoices] = useState<Record<string, GrantChoice>>({});
  const [acceptUnsigned, setAcceptUnsigned] = useState(false);
  const [approveKey, setApproveKey] = useState(false);
  const [approveName, setApproveName] = useState('');
  const [keep, setKeep] = useState<Set<string>>(new Set());
  useEffect(() => {
    setChoices({});
    setAcceptUnsigned(false);
    setApproveKey(false);
    setApproveName(inspection?.signature.publisher ?? '');
    setKeep(new Set());
  }, [inspection]);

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
      const grants = Object.entries(choices)
        .filter(([, c]) => c.granted)
        .map(([permission, c]) => toGrant(permission, c.draft, inspection.manifest?.permissions ?? [])!);
      const r = await call('extensions.install', {
        path: inspection.path,
        checksum: inspection.checksum,
        ...(inspection.requiresKeyApproval && approveKey ? { approveKey: inspection.signature.fingerprint!, approveName: approveName.trim() } : {}),
        ...(inspection.execution ? { grants, acceptUnsigned, ...(inspection.grantsNeedReconfirmation ? { keepGrants: [...keep] } : {}) } : {}),
      });
      toast.success(`Extension installée : ${r.extension.name} ${inspection.manifest!.version} (${plural(r.added, 'ajout', 'ajouts')}, ${plural(r.unchanged, 'déjà présent', 'déjà présents')})`);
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
          <Button disabled={busy} onClick={onClose}>Annuler</Button>
          {inspection ? (
            <Button variant="primary" disabled={busy || !inspection.installable || (inspection.requiresUnsignedConsent && !acceptUnsigned) || (inspection.requiresKeyApproval && (!approveKey || !approveName.trim())) || Object.entries(choices).some(([permission, c]) => c.granted && !toGrant(permission, c.draft, inspection.manifest?.permissions ?? []))} onClick={() => void install()}>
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
          Une extension apporte des méthodes et des modèles de documents ; une extension à code s’exécute seulement dans un environnement isolé, avec les
          permissions que vous lui accordez. Le fichier est d’abord inspecté sans rien modifier ; rien n’est installé avant votre confirmation, et aucune
          méthode ni aucun modèle existant n’est remplacé.
        </p>
        <FormField label="Fichier de l’extension" htmlFor="extension-path" hint="Fichier .posext (archive) reçu ou créé depuis un autre Espace de travail.">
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
      {inspection?.installable && inspection.requiresKeyApproval && (
        <section className="extension-consent" aria-label="Approbation de la clé de l’éditeur">
          <p>
            Éditeur non reconnu : cette clé n’a jamais été approuvée dans cet Espace de travail. Le nom « <bdi>{inspection.signature.publisher}</bdi> » est celui que le paquet
            déclare ; rien ne le prouve. Demandez à l’éditeur l’empreinte de sa clé par un autre moyen (courrier, site officiel, téléphone) et comparez-la :
          </p>
          <p>
            <code className="extension-fingerprint">{formatFingerprint(inspection.signature.fingerprint!)}</code>
          </p>
          <label className="extension-unsigned">
            <input type="checkbox" checked={approveKey} onChange={(e) => setApproveKey(e.target.checked)} /> L’empreinte est identique à celle que l’éditeur m’a communiquée. J’approuve cette clé pour cet Espace de travail (elle rejoint les éditeurs approuvés de la politique de signature).
          </label>
          <FormField label="Nom sous lequel approuver cette clé" htmlFor="extension-approve-name" hint="Proposé : le nom que déclare le paquet. Mettez celui de l’éditeur à qui vous avez demandé l’empreinte ; c’est lui qui s’affichera après « Éditeur vérifié ».">
            <input id="extension-approve-name" value={approveName} maxLength={200} onChange={(e) => setApproveName(e.target.value)} />
          </FormField>
        </section>
      )}
      {inspection?.installable && inspection.execution && (
        <PermissionConsent
          inspection={inspection}
          choices={choices}
          onChange={(p, c) => setChoices((x) => ({ ...x, [p]: c }))}
          acceptUnsigned={acceptUnsigned}
          onAcceptUnsigned={setAcceptUnsigned}
          keep={keep}
          onKeep={(id, v) =>
            setKeep((k) => {
              const next = new Set(k);
              if (v) next.add(id);
              else next.delete(id);
              return next;
            })
          }
        />
      )}
      {inspection && !inspection.installable && (
        <BlockedHelp inspection={inspection} />
      )}
    </Modal>
  );
}
