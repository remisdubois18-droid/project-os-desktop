/**
 * Accord par assistant (UC-41, tranche ap-T4, décision D6) : une case par assistant dont le moteur est intégré, aucune
 * cochée d'avance. L'accord écrit nomme exactement les assistants cochés (`providers.enable({ assistants })`) ; activer
 * sans case est refusé. « Renouveler l'accord » n'apparaît que si un genre de données manque à l'accord (un genre
 * ajouté depuis) ; il garde cochés les assistants déjà accordés et demande une confirmation avant d'en retirer un.
 * Une connexion de transcription n'a aucune case d'assistant (son accord porte sur l'audio envoyé).
 *
 * Limite écrite à l'écran (D-48) : la connexion et sa clé sont celles de ce poste ; T19 (réglages et clés de l'espace)
 * n'est pas engagée.
 */
import { useId, useState } from 'react';
import type { ProviderConfig, ProvidersCatalog } from '../../../core/contracts/api/providers';
import { call, toApiError, type ApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { Button, ErrorBanner, Modal } from '../../components/ui';
import { assistantConsentKinds, consentAssistants, consentKinds, DATA_KIND_LABELS, type DataKind } from '../../../core/providers/consent';

/**
 * Assistants dont le moteur est intégré à cette version et qui ont donc une case : « Réunion — actions », Projet,
 * Administration (tranche T7) et « Réunion — résumé » (C1).
 */
const INTEGRATED_ASSISTANTS: readonly string[] = ['meeting-actions', 'project', 'administration', 'meeting-summary'];

export interface ConsentChoice {
  kind: string;
  label: string;
  description: string;
  /** Données envoyées, en clair, montrées sous la case. */
  dataSent: string[];
}

/** Cases proposées, dans l'ordre de `INTEGRATED_ASSISTANTS`, d'après le catalogue du serveur. */
export function consentChoices(catalog: Pick<ProvidersCatalog, 'assistants' | 'askAssistants'>): ConsentChoice[] {
  const out: ConsentChoice[] = [];
  for (const kind of INTEGRATED_ASSISTANTS) {
    const meeting = catalog.assistants.find((a) => a.kind === kind);
    if (meeting) {
      out.push({ kind, label: meeting.label, description: meeting.description, dataSent: [...meeting.dataSent] });
      continue;
    }
    const ask = catalog.askAssistants.find((a) => a.kind === kind);
    if (!ask) continue;
    const kinds = new Set<DataKind>(ask.tasks.flatMap((t) => t.kinds));
    out.push({ kind, label: ask.label, description: ask.description, dataSent: (Object.keys(DATA_KIND_LABELS) as DataKind[]).filter((k) => kinds.has(k)).map((k) => DATA_KIND_LABELS[k]) });
  }
  return out;
}

const orderOf = (kind: string) => {
  const i = INTEGRATED_ASSISTANTS.indexOf(kind);
  return i < 0 ? INTEGRATED_ASSISTANTS.length : i;
};

/** Message d'un refus d'activation sans case cochée ; `null` si au moins un assistant est nommé. */
export function enableRefusal(checked: ReadonlySet<string>): string | null {
  return checked.size === 0 ? 'Cochez au moins un assistant : l’accord doit nommer ce que vous autorisez à envoyer.' : null;
}

/** Paramètres de `providers.enable` : les assistants cochés, dans l'ordre des cases. */
export function enableArguments(config: Pick<ProviderConfig, 'id' | 'rev'>, checked: ReadonlySet<string>) {
  return { id: config.id, rev: config.rev, consent: true as const, assistants: [...checked].sort((a, b) => orderOf(a) - orderOf(b)) };
}

/** Vrai pour une connexion d'assistant : les cases s'appliquent ; faux pour la transcription (accord sur l'audio). */
export function usesAssistantChoices(config: Pick<ProviderConfig, 'capability'>): boolean {
  return config.capability !== 'transcription';
}

/**
 * Vrai si l'accord d'une connexion d'assistant activée ne couvre plus tous les genres de données de ses assistants
 * (genre ajouté depuis l'accord). Un accord ancien est lu par la table figée du noyau ; une connexion désactivée, sans
 * accord ou de transcription n'a rien à renouveler.
 */
export function needsRenewal(config: Pick<ProviderConfig, 'capability' | 'enabled' | 'consent'>): boolean {
  if (!usesAssistantChoices(config) || !config.enabled || !config.consent) return false;
  const accepted = new Set(consentKinds(config.consent));
  return consentAssistants(config.consent).some((a) => (assistantConsentKinds(a) ?? []).some((k) => !accepted.has(k)));
}

/**
 * Assistants cochés par défaut au renouvellement : tous ceux déjà accordés. Un assistant accordé sans case ici (moteur
 * non intégré à cette version) n'est pas affiché mais reste dans l'accord renouvelé : jamais retiré en silence.
 */
export function renewalDefault(config: Pick<ProviderConfig, 'consent'>): Set<string> {
  return new Set(consentAssistants(config.consent));
}

/** Assistants accordés jusqu'ici que le renouvellement retirerait (et dont le retrait demande une confirmation). */
export function removedAssistants(config: Pick<ProviderConfig, 'consent'>, checked: ReadonlySet<string>): string[] {
  return consentAssistants(config.consent).filter((a) => INTEGRATED_ASSISTANTS.includes(a) && !checked.has(a));
}

/** Groupe de cases, une par assistant ; étiquette et description reliées à chaque case (clavier, lecteur d'écran). */
export function AssistantConsentChoices({
  choices,
  checked,
  onToggle,
  idPrefix,
}: {
  choices: readonly ConsentChoice[];
  checked: ReadonlySet<string>;
  onToggle: (kind: string, on: boolean) => void;
  idPrefix: string;
}) {
  return (
    <fieldset className="providers-assistant-choices">
      <legend>Assistants autorisés à envoyer des données avec cette connexion</legend>
      {choices.map((c) => {
        const id = `${idPrefix}-${c.kind}`;
        return (
          <div key={c.kind} className="providers-assistant-choice">
            <label htmlFor={id} className="providers-check">
              <input id={id} type="checkbox" checked={checked.has(c.kind)} aria-describedby={`${id}-desc`} onChange={(e) => onToggle(c.kind, e.target.checked)} />
              <strong>{c.label}</strong>
            </label>
            <div id={`${id}-desc`} className="small muted">
              <p>{c.description}</p>
              <p>Données envoyées, seulement sur votre demande :</p>
              <ul>
                {c.dataSent.map((d) => (
                  <li key={d}>{d}</li>
                ))}
              </ul>
            </div>
          </div>
        );
      })}
    </fieldset>
  );
}

/** Dialogue d'accord d'une connexion d'assistant (activation et renouvellement). */
function AccordDialog({ config, renewal, onClose, onDone }: { config: ProviderConfig; renewal: boolean; onClose: () => void; onDone: () => void }) {
  const uid = useId();
  const catalog = useQuery(() => call('providers.catalog'), []);
  const choices = catalog.data ? consentChoices(catalog.data) : [];
  const [checked, setChecked] = useState<Set<string>>(() => (renewal ? renewalDefault(config) : new Set()));
  const [refusal, setRefusal] = useState<string | null>(null);
  const [confirming, setConfirming] = useState<string[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const labelOf = (kind: string) => choices.find((c) => c.kind === kind)?.label ?? kind;

  const toggle = (kind: string, on: boolean) => {
    setChecked((prev) => {
      const next = new Set(prev);
      if (on) next.add(kind);
      else next.delete(kind);
      return next;
    });
    setRefusal(null);
    setConfirming(null);
  };
  const submit = async (confirmed: boolean) => {
    const refused = enableRefusal(checked);
    setRefusal(refused);
    if (refused) return;
    const removed = renewal ? removedAssistants(config, checked) : [];
    if (removed.length > 0 && !confirmed) {
      setConfirming(removed);
      return;
    }
    try {
      await call('providers.enable', enableArguments(config, checked));
      onDone();
    } catch (e) {
      setError(toApiError(e));
    }
  };

  return (
    <Modal
      title={renewal ? `Renouveler l’accord de « ${config.label} »` : `Activer « ${config.label} »`}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" onClick={() => void submit(false)}>
            {renewal ? 'Renouveler l’accord' : 'Activer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      <p>
        Destination des données : <strong>{config.destination}</strong> ({config.providerLabel}, modèle « {config.model} »).
      </p>
      {renewal && <p className="small">Un type de données a été ajouté depuis votre accord. Les assistants déjà accordés restent cochés ; vérifiez-les puis confirmez.</p>}
      <p className="small muted">Chaque envoi est précédé de son aperçu. Un court message fixe est envoyé lors du test de connexion.</p>
      <AssistantConsentChoices choices={choices} checked={checked} onToggle={toggle} idPrefix={`${uid}-assistant`} />
      {refusal && (
        <p role="alert" className="providers-error">
          {refusal}
        </p>
      )}
      {confirming && (
        <div role="alert" className="banner banner-warning">
          <p>
            Vous retirez de l’accord : <strong>{confirming.map(labelOf).join(', ')}</strong>. Cet assistant ne pourra plus rien envoyer avec cette connexion tant que vous ne l’aurez pas accordé de nouveau.
          </p>
          <Button size="sm" variant="primary" onClick={() => void submit(true)}>
            Confirmer le retrait et renouveler
          </Button>
        </div>
      )}
      {!config.embedded && <p className="small muted">Coûts et limites : {config.options.costNote ?? 'inconnus (aucune information saisie)'}.</p>}
      <p className="small muted">La connexion et sa clé sont celles de ce poste : sur un autre poste de l’équipe, elles sont à régler de nouveau. L’accord ne vaut que pour ce poste.</p>
    </Modal>
  );
}

/** Dialogue d'activation d'une connexion d'assistant : une case par assistant, aucune cochée d'avance. */
export function AssistantEnableDialog({ config, onClose, onDone }: { config: ProviderConfig; onClose: () => void; onDone: () => void }) {
  return <AccordDialog config={config} renewal={false} onClose={onClose} onDone={onDone} />;
}

/** Bouton « Renouveler l'accord » d'une connexion activée, rendu seulement si un genre manque à son accord. */
export function AssistantConsentRenewal({ config, onDone }: { config: ProviderConfig; onDone: () => void }) {
  const [open, setOpen] = useState(false);
  if (!needsRenewal(config)) return null;
  return (
    <>
      <Button size="sm" onClick={() => setOpen(true)}>
        Renouveler l’accord
      </Button>
      {open && (
        <AccordDialog
          config={config}
          renewal
          onClose={() => setOpen(false)}
          onDone={() => {
            setOpen(false);
            onDone();
          }}
        />
      )}
    </>
  );
}
