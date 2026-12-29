/** « Ajouter des invités » (D-1112) : une liste collée ou écrite, une personne par ligne. Rien n'est écrit avant « Ajouter ». */
import { useMemo, useState } from 'react';
import type { FieldValues } from '../../../core/contracts/entities';
import { GUEST_TITLE, guestFields, GUESTS_PASTE_MAX, planGuests, readGuestLines, type GuestsOverview, type GuestsPart, type Moment } from '../../../core/guests';
import { withBatch } from '../../api/client';
import { useDirtyGuard } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

export function AddGuestsDialog({ ctx, config, overview, moments, onClose }: { ctx: ProjectContext; config: GuestsPart; overview: GuestsOverview; moments: readonly Moment[]; onClose: () => void }) {
  const [text, setText] = useState('');
  const [at, setAt] = useState<ReadonlySet<string>>(new Set());
  const { run, error, busy } = useRunner({ once: true });
  useDirtyGuard(text.trim() !== '');
  const read = useMemo(() => readGuestLines(text), [text]);
  const plan = useMemo(() => planGuests(overview, read.lines), [overview, read]);
  const def = ctx.method.definition;
  const many = def.objectTypes.find((t) => t.key === config.typeKey)?.fields.find((f) => f.key === config.momentsField)?.type === 'references';
  const tooMany = plan.create.length > GUESTS_PASTE_MAX;
  const say = [
    plan.create.length > 0 && plural(plan.create.length, 'personne à ajouter', 'personnes à ajouter'),
    plan.known.length > 0 && `déjà dans la liste : ${plan.known.map((l) => l.name).join(', ')}`,
    read.unnamed.length > 0 && `sans nom, laissé de côté : ${read.unnamed.join(', ')}`,
  ]
    .filter(Boolean)
    .join(' ; ');
  const send = async () => {
    const done = await run(
      () =>
        withBatch(async (c) => {
          for (const l of plan.create) await c('items.create', { projectId: ctx.project.id, typeKey: config.typeKey, title: GUEST_TITLE, fields: guestFields(def, config, l, [...at]) as FieldValues });
          return plan.create.length;
        }),
      (n) => plural(n, 'invité ajouté.', 'invités ajoutés.'),
    );
    if (done) onClose();
  };
  return (
    <Modal
      title="Ajouter des invités"
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || tooMany || plan.create.length === 0} onClick={() => void send()}>
            Ajouter
          </Button>
        </>
      }
    >
      <FormField
        label="Une personne par ligne"
        htmlFor="guests-paste"
        hint="Nom ; organisation ; courriel. Seul le nom est obligatoire. Un tableau copié depuis Excel convient."
        error={tooMany ? `On n’ajoute pas plus de ${GUESTS_PASTE_MAX} personnes à la fois.` : undefined}
      >
        <textarea id="guests-paste" rows={8} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {config.momentsField && moments.length > 0 && (
        <fieldset className="guests-moments" disabled={busy}>
          <legend>Invités à</legend>
          <p className="small muted">{many ? 'Rien de coché : tout l’événement.' : 'Rien de choisi : tout l’événement.'}</p>
          {moments.map((m) => (
            <label key={m.id} className="checkbox">
              <input
                type="checkbox"
                checked={at.has(m.id)}
                onChange={(e) => {
                  const next = new Set(many ? at : []);
                  if (e.target.checked) next.add(m.id);
                  else next.delete(m.id);
                  setAt(next);
                }}
              />{' '}
              {m.title}
            </label>
          ))}
        </fieldset>
      )}
      <p className="small" role="status" data-guests-plan="">
        {say && `${say.charAt(0).toUpperCase()}${say.slice(1)}.`}
      </p>
      <p className="small muted">N’écrivez que ce qui sert à accueillir ces personnes. Leur nom n’entre pas dans la liste des personnes.</p>
      <ErrorBanner error={error} title="Personne n’a été ajouté." />
    </Modal>
  );
}
