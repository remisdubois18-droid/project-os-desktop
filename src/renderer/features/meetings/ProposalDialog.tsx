/**
 * Proposer une action, une décision ou une exigence (rôle « Exigences » déclaré par la méthode) depuis une note de réunion
 * (source = la réunion, extrait = la note).
 * Les alertes de doublon ou de contradiction sont affichées pendant la saisie, sans bloquer.
 * Mandat D-288, atelier (S16), ajout : `origin` (facultatif) pour une source autre qu'une note, comme la synthèse d'un sondage de
 * la réunion : libellé de l'extrait et natures proposables restreintes. Absent : rendu et comportement inchangés.
 * Tranche atelier-exigence : `origin.natures` (action, décision, exigence) remplace `origin.traits`.
 */
import { useEffect, useState, type FormEvent } from 'react';
import { changeField } from '../../../core/domain/field-rules';
import { findWorkflow } from '../../../core/domain/method-model';
import { useShownFields } from '../../components/use-shown-fields';
import type { ProposalAlert } from '../../../core/contracts/api/meetings';
import type { FieldValue } from '../../../core/contracts/entities';
import type { ProposalNature } from '../../../core/meetings/proposable';
import { call } from '../../api/client';
import { FieldInput } from '../../components/FieldInput';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import type { ProjectContext } from '../types';
import { AlertList } from '../projects/AlertList';
import { proposableTypes } from './common';
import { presentedNow } from './SlidesPane';
import { useRunner } from '../../components/use-runner';
import { isWideField } from '../../../core/domain/fields';

export function ProposalDialog({
  ctx,
  meetingId,
  agendaId,
  sourceLabel,
  excerpt,
  origin,
  onClose,
}: {
  ctx: ProjectContext;
  meetingId: string;
  agendaId?: string | undefined;
  sourceLabel: string;
  excerpt: string;
  /** Source autre qu'une note de réunion : libellé de l'extrait, natures proposées (action, décision, exigence). */
  origin?: { excerptLabel: string; natures: readonly ProposalNature[] } | undefined;
  onClose: () => void;
}) {
  const types = proposableTypes(ctx.method.definition, origin?.natures);
  const [typeKey, setTypeKey] = useState(types[0]?.key ?? '');
  const [title, setTitle] = useState('');
  const [values, setValues] = useState<Record<string, FieldValue>>({});
  const [source, setSource] = useState(excerpt);
  const [alerts, setAlerts] = useState<ProposalAlert[]>([]);
  const { run, error, busy } = useRunner();
  const type = types.find((t) => t.key === typeKey);
  const shown = useShownFields(type?.fields ?? [], values, { title, state: findWorkflow(ctx.method.definition, typeKey)?.initial ?? null }, typeKey);
  const issues = new Map((error?.issues ?? []).map((i) => [i.path, i.message]));

  useEffect(() => {
    if (!title.trim() || !typeKey) {
      setAlerts([]);
      return;
    }
    let live = true;
    const t = setTimeout(() => {
      call('meetings.checkProposal', { meetingId, targetTypeKey: typeKey, title }).then(
        (a) => live && setAlerts(a),
        () => live && setAlerts([]),
      );
    }, 250);
    return () => {
      live = false;
      clearTimeout(t);
    };
  }, [meetingId, typeKey, title]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const fields = Object.fromEntries(Object.entries(values).filter(([, v]) => v !== null && v !== ''));
    const r = await run(
      () => {
        // Mandat D-288, B-4 (L2bis-E1) : une proposition faite pendant la projection d'une pièce de la réunion garde la pièce et la
        // diapositive projetées (provenance) ; rien quand rien n'est projeté ou qu'un document du projet l'est (retouche de la coordination).
        const presented = presentedNow(meetingId);
        return call('meetings.createProposal', { meetingId, ...(agendaId ? { agendaId } : {}), targetTypeKey: typeKey, title, fields, ...(source.trim() ? { excerpt: source } : {}), ...(presented ? { presented } : {}) });
      },
      `Proposition enregistrée (${type?.label ?? 'élément'}) : en attente d’examen`,
    );
    if (r) onClose();
  };

  return (
    <Modal
      title={`Proposer depuis « ${sourceLabel} »`}
      onClose={onClose}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" type="submit" form="meetings-proposal" disabled={busy || !title.trim() || !type}>
            Enregistrer la proposition
          </Button>
        </>
      }
    >
      <p className="small muted">
        La proposition n’entre dans le registre qu’après acceptation explicite dans l’onglet « Propositions » de la réunion.
      </p>
      <ErrorBanner error={error} />
      <form id="meetings-proposal" onSubmit={submit}>
        <FormField label="Nature de l’élément proposé" htmlFor="meetings-prop-type">
          <select
            id="meetings-prop-type"
            value={typeKey}
            onChange={(e) => {
              setTypeKey(e.target.value);
              setValues({});
            }}
          >
            {types.map((t) => (
              <option key={t.key} value={t.key}>
                {t.label}
              </option>
            ))}
          </select>
        </FormField>
        <FormField label={type?.titleLabel ?? 'Intitulé'} htmlFor="meetings-prop-title" required error={issues.get('title')}>
          <input id="meetings-prop-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} required />
        </FormField>
        <AlertList alerts={alerts} ctx={ctx} />
        {type && (
          <div className="form-grid">
            {shown.map((f) => (
              <div key={`${type.key}-${f.key}`} className={isWideField(f) ? 'span-2' : ''}>
                <FormField label={f.label} htmlFor={`meetings-prop-f-${f.key}`} hint={f.description} error={issues.get(`fields.${f.key}`)}>
                  <FieldInput
                    def={f}
                    id={`meetings-prop-f-${f.key}`}
                    value={values[f.key]}
                    siblings={values}
                    onChange={(v) => setValues(changeField(type.fields, values, f.key, v))}
                    referenceOptions={ctx.items.filter((i) => i.typeKey === f.refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }))}
                  />
                </FormField>
              </div>
            ))}
          </div>
        )}
        <FormField label={origin?.excerptLabel ?? 'Extrait source (note de réunion)'} htmlFor="meetings-prop-excerpt" hint="Conservé avec la proposition pour vérifier son origine.">
          <textarea id="meetings-prop-excerpt" rows={3} value={source} onChange={(e) => setSource(e.target.value)} />
        </FormField>
      </form>
    </Modal>
  );
}
