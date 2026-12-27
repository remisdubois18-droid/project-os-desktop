/** Saisie et modification d'une demande (FUN-02, D-575). Une demande proche déjà reçue est signalée pendant la saisie, jamais refusée. */
import { useMemo, useState, type FormEvent } from 'react';
import { REQUEST_STATUS_LABELS, REQUEST_URGENCY_LABELS, type PortfolioPrograms, type PortfolioRequest, type RequestUrgency } from '../../../../core/contracts/api/portfolio-demand';
import { parseNumber } from '../../../../core/domain/values';
import { similarRequests } from '../../../../core/portfolio/request-follow';
import { call } from '../../../api/client';
import { Sign } from '../../../components/icons';
import { useFormDraft } from '../../../components/leave-guard';
import { usePeople } from '../../../components/people-context';
import { PersonInput } from '../../../components/PersonInput';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { closeForm } from '../../../components/close-form';
import { useEditElsewhere } from '../programs/edit-elsewhere';

interface FormValues {
  title: string;
  requester: string;
  direction: string;
  sponsor: string;
  need: string;
  expectedResult: string;
  constraints: string;
  desiredDate: string;
  urgency: RequestUrgency;
  estimate: string;
  cost: string;
  currency: string;
  loadDays: string;
  owner: string;
  answerBy: string;
  programId: string;
}

const typed = (n: number | null | undefined) => (n === null || n === undefined ? '' : String(n).replace('.', ','));

const valuesOf = (r: PortfolioRequest | null): FormValues => ({
  title: r?.title ?? '',
  requester: r?.requester ?? '',
  direction: r?.direction ?? '',
  sponsor: r?.sponsor ?? '',
  need: r?.need ?? '',
  expectedResult: r?.expectedResult ?? '',
  constraints: r?.constraints ?? '',
  desiredDate: r?.desiredDate ?? '',
  urgency: r?.urgency ?? 'normal',
  estimate: r?.estimate ?? '',
  cost: typed(r?.cost),
  currency: r?.currency ?? '€',
  loadDays: typed(r?.loadDays),
  owner: r?.owner ?? '',
  answerBy: r?.answerBy ?? '',
  programId: r?.programId ?? '',
});

/** Valeurs telles qu'elles s'enregistrent ; les nombres sont lisibles à ce stade. */
const bodyOf = (v: FormValues) => ({
  ...v,
  cost: optionalNumber(v.cost).value,
  currency: v.currency.trim() || '€',
  loadDays: optionalNumber(v.loadDays).value,
  desiredDate: v.desiredDate || null,
  answerBy: v.answerBy || null,
  programId: v.programId || null,
});

const FIELD_LABELS: Record<keyof FormValues, string> = {
  title: 'Intitulé',
  requester: 'Demandeur',
  direction: 'Direction ou service',
  sponsor: 'Commanditaire pressenti',
  need: 'Besoin exprimé',
  expectedResult: 'Résultat attendu et bénéfices',
  constraints: 'Contraintes connues',
  desiredDate: 'Date souhaitée',
  urgency: 'Urgence',
  estimate: 'Première estimation',
  cost: 'Coût prévu',
  currency: 'Devise',
  loadDays: 'Charge prévue',
  owner: 'Responsable',
  answerBy: 'Réponse promise pour le',
  programId: 'Programme',
};
/** Un coût n'a de sens qu'avec sa devise. */
const TOGETHER = ['cost', 'currency'] as const;

/** Nombre facultatif : vide → `null` ; illisible ou négatif → la phrase à montrer sous le champ. */
export function optionalNumber(text: string): { value: number | null; error?: string } {
  if (!text.trim()) return { value: null };
  const p = parseNumber(text);
  if (!p.ok) return { value: null, error: p.error };
  return p.value < 0 ? { value: null, error: 'Un nombre positif est attendu.' } : { value: p.value };
}

export function RequestFormDialog({
  request,
  others,
  programs,
  onClose,
  onSaved,
  onOpen,
}: {
  request?: PortfolioRequest;
  /** Demandes déjà reçues, pour signaler celles qui se ressemblent. */
  others: readonly PortfolioRequest[];
  programs: PortfolioPrograms | null;
  onClose: () => void;
  onSaved: (r: PortfolioRequest) => void;
  /** Ouvrir une demande proche ; absent : elle est seulement citée. */
  onOpen?: (id: string) => void;
}) {
  const { value: v, set: setV, dirty } = useFormDraft<FormValues>(valuesOf(request ?? null));
  // Demande lue à l'ouverture : ce qui a changé ailleurs depuis ne s'écrase pas sans être nommé.
  const [opened] = useState(request);
  const elsewhere = useEditElsewhere(FIELD_LABELS, TOGETHER);
  const close = () => closeForm(dirty, onClose);
  const { run, error, busy } = useRunner({ once: true });
  const people = usePeople();
  const set = <K extends keyof FormValues>(k: K, value: FormValues[K]) => setV((x) => ({ ...x, [k]: value }));
  const cost = optionalNumber(v.cost);
  const load = optionalNumber(v.loadDays);
  const similar = useMemo(() => similarRequests({ title: v.title, need: v.need, ...(request ? { id: request.id } : {}) }, others), [v.title, v.need, others, request]);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (cost.error || load.error) return;
    const saved = await run(async () => {
      if (!opened) return call('portfolio.createRequest', bodyOf(v));
      // Seuls les champs touchés partent, sur la version du moment ; un champ changé aussi ailleurs se confirme.
      const current = (await call('portfolio.requests', undefined)).requests.find((r) => r.id === opened.id) ?? opened;
      const patch = elsewhere.patchFor(bodyOf(valuesOf(opened)), bodyOf(v), bodyOf(valuesOf(current)));
      return patch && call('portfolio.updateRequest', { id: opened.id, rev: current.rev, ...patch });
    });
    if (saved) onSaved(saved);
  };
  const activePrograms = (programs?.programs ?? []).filter((p) => p.archivedAt === null || p.id === v.programId);
  return (
    <Modal
      title={request ? `Modifier la demande ${request.ref}` : 'Nouvelle demande'}
      onClose={close}
      wide
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button data-shortcut="save" variant="primary" type="submit" form="demand-form" disabled={busy || !v.title.trim() || !!cost.error || !!load.error}>
            {request ? 'Enregistrer' : 'Enregistrer la demande'}
          </Button>
        </>
      }
    >
      <form id="demand-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        {elsewhere.notice}
        <FormField label="Intitulé" htmlFor="dm-title" required>
          <input id="dm-title" value={v.title} onChange={(e) => set('title', e.target.value)} data-autofocus="" />
        </FormField>
        <div role="status">
          {similar.length > 0 && (
            <div className="demand-similar" data-demandes-proches="">
              <Sign kind="warning" />
              <div>
                <strong>{similar.length > 1 ? 'Des demandes proches existent déjà' : 'Une demande proche existe déjà'}</strong>
                <ul>
                  {similar.map((r) => (
                    <li key={r.id}>
                      {onOpen ? (
                        <button type="button" className="link-button" onClick={() => closeForm(dirty, () => onOpen(r.id))}>
                          {r.ref} · {r.title}
                        </button>
                      ) : (
                        `${r.ref} · ${r.title}`
                      )}{' '}
                      <span className="muted small">{REQUEST_STATUS_LABELS[r.status]}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}
        </div>
        <FormField label="Besoin exprimé" htmlFor="dm-need" hint="Dans les mots du demandeur, sans solution imposée.">
          <textarea id="dm-need" rows={3} value={v.need} onChange={(e) => set('need', e.target.value)} />
        </FormField>
        <div className="demand-grid">
          <FormField label="Demandeur" htmlFor="dm-requester">
            <input id="dm-requester" value={v.requester} onChange={(e) => set('requester', e.target.value)} />
          </FormField>
          <FormField label="Direction ou service" htmlFor="dm-direction">
            <input id="dm-direction" list="dm-directions" value={v.direction} onChange={(e) => set('direction', e.target.value)} />
            <datalist id="dm-directions">
              {(programs?.directions ?? []).map((d) => (
                <option key={d} value={d} />
              ))}
            </datalist>
          </FormField>
          <FormField label="Commanditaire pressenti" htmlFor="dm-sponsor">
            <input id="dm-sponsor" value={v.sponsor} onChange={(e) => set('sponsor', e.target.value)} />
          </FormField>
          <FormField label="Urgence" htmlFor="dm-urgency">
            <select id="dm-urgency" value={v.urgency} onChange={(e) => set('urgency', e.target.value as RequestUrgency)}>
              {(Object.keys(REQUEST_URGENCY_LABELS) as RequestUrgency[]).map((u) => (
                <option key={u} value={u}>
                  {REQUEST_URGENCY_LABELS[u]}
                </option>
              ))}
            </select>
          </FormField>
          <FormField label="Date souhaitée" htmlFor="dm-date">
            <input id="dm-date" type="date" value={v.desiredDate} onChange={(e) => set('desiredDate', e.target.value)} />
          </FormField>
          <FormField label="Programme" htmlFor="dm-program" hint="Le projet créé y sera rattaché.">
            <select id="dm-program" value={v.programId} onChange={(e) => set('programId', e.target.value)}>
              <option value="">Aucun</option>
              {activePrograms.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                </option>
              ))}
            </select>
          </FormField>
        </div>
        <fieldset className="demand-part">
          <legend>Réponse</legend>
          <div className="demand-grid">
            <FormField label="Responsable" htmlFor="dm-owner" hint="La personne qui qualifie la demande et y répond.">
              <PersonInput id="dm-owner" value={v.owner} onChange={(name) => set('owner', name)} choices={people} />
            </FormField>
            <FormField label="Réponse promise pour le" htmlFor="dm-answer">
              <input id="dm-answer" type="date" value={v.answerBy} onChange={(e) => set('answerBy', e.target.value)} />
            </FormField>
          </div>
        </fieldset>
        <fieldset className="demand-part">
          <legend>Estimation</legend>
          <div className="demand-grid">
            <FormField label="Coût prévu" htmlFor="dm-cost" error={cost.error}>
              <input id="dm-cost" inputMode="decimal" value={v.cost} onChange={(e) => set('cost', e.target.value)} />
            </FormField>
            <FormField label="Devise" htmlFor="dm-currency">
              <input id="dm-currency" maxLength={16} value={v.currency} onChange={(e) => set('currency', e.target.value)} />
            </FormField>
            <FormField label="Charge prévue (jours)" htmlFor="dm-load" error={load.error}>
              <input id="dm-load" inputMode="decimal" value={v.loadDays} onChange={(e) => set('loadDays', e.target.value)} />
            </FormField>
          </div>
          <FormField label="Première estimation" htmlFor="dm-estimate" hint="Ce que couvrent ces chiffres, dépendances évidentes.">
            <textarea id="dm-estimate" rows={2} value={v.estimate} onChange={(e) => set('estimate', e.target.value)} />
          </FormField>
        </fieldset>
        <FormField label="Résultat attendu et bénéfices" htmlFor="dm-result">
          <textarea id="dm-result" rows={3} value={v.expectedResult} onChange={(e) => set('expectedResult', e.target.value)} />
        </FormField>
        <FormField label="Contraintes connues" htmlFor="dm-constraints" hint="Délai, budget, réglementation…">
          <textarea id="dm-constraints" rows={2} value={v.constraints} onChange={(e) => set('constraints', e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
