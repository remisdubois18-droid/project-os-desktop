/** « Ajouter des invités » (D-1112) : une liste collée ou écrite, une personne par ligne. Rien n'est écrit avant « Ajouter ». */
import { useMemo, useState } from 'react';
import type { FieldValues } from '../../../core/contracts/entities';
import { GUEST_TITLE, guestFields, GUESTS_PASTE_MAX, planGuests, readGuestLines, type GuestLine, type GuestsOverview, type GuestsPart, type Moment } from '../../../core/guests';
import { withBatch } from '../../api/client';
import { useDirtyGuard } from '../../components/leave-guard';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';

/** Textes laissés de côté, montrés au plus. */
const LEFT_SHOWN = 5;

/** Ce qui sera ajouté, colonne par colonne (D-1500) : un tableau mal lu se voit avant d'être rangé. */
function Preview({ config, lines }: { config: GuestsPart; lines: readonly GuestLine[] }) {
  return (
    <div className="table-wrap guests-preview" tabIndex={0} role="region" aria-label="Personnes à ajouter">
      <table className="table guests-table" aria-label="Personnes à ajouter">
        <thead>
          <tr>
            <th scope="col">Nom</th>
            {config.organisationField && <th scope="col">Organisation</th>}
            {config.emailField && <th scope="col">Courriel</th>}
          </tr>
        </thead>
        <tbody>
          {lines.slice(0, GUESTS_PASTE_MAX).map((l, i) => (
            <tr key={i}>
              <th scope="row">{l.name}</th>
              {config.organisationField && <td>{l.organisation ?? ''}</td>}
              {config.emailField && <td>{l.email ?? ''}</td>}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function AddGuestsDialog({ ctx, config, overview, moments, onClose }: { ctx: ProjectContext; config: GuestsPart; overview: GuestsOverview; moments: readonly Moment[]; onClose: () => void }) {
  const [text, setText] = useState('');
  const [second, setSecond] = useState<boolean | undefined>(undefined);
  const [at, setAt] = useState<ReadonlySet<string>>(new Set());
  const { run, error, busy } = useRunner({ once: true });
  useDirtyGuard(text.trim() !== '');
  const read = useMemo(() => readGuestLines(text, second), [text, second]);
  const plan = useMemo(() => planGuests(overview, read.lines), [overview, read]);
  const def = ctx.method.definition;
  const many = def.objectTypes.find((t) => t.key === config.typeKey)?.fields.find((f) => f.key === config.momentsField)?.type === 'references';
  const tooMany = plan.create.length > GUESTS_PASTE_MAX;
  const left = [...new Set(read.left)];
  const say = [
    plan.create.length > 0 && plural(plan.create.length, 'personne à ajouter', 'personnes à ajouter'),
    plan.known.length > 0 && `déjà dans la liste : ${plan.known.map((l) => l.name).join(', ')}`,
    read.unnamed.length > 0 && `sans nom, laissé de côté : ${read.unnamed.join(', ')}`,
    left.length > 0 && `pas repris : ${left.slice(0, LEFT_SHOWN).join(', ')}${left.length > LEFT_SHOWN ? `, et ${left.length - LEFT_SHOWN} de plus` : ''}`,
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
        hint="Nom ; organisation ; courriel. Seul le nom est obligatoire. Un tableau copié depuis Excel convient, avec ou sans ligne de titres."
        error={tooMany ? `On n’ajoute pas plus de ${GUESTS_PASTE_MAX} personnes à la fois.` : undefined}
      >
        <textarea id="guests-paste" rows={8} value={text} disabled={busy} onChange={(e) => setText(e.target.value)} />
      </FormField>
      {read.secondIsFirstName !== null && (
        <label className="checkbox">
          <input type="checkbox" checked={read.secondIsFirstName} disabled={busy} onChange={(e) => setSecond(e.target.checked)} /> La deuxième colonne est le prénom
        </label>
      )}
      {plan.create.length > 0 && <Preview config={config} lines={plan.create} />}
      <p className="small" role="status" data-guests-plan="">
        {say && `${say.charAt(0).toUpperCase()}${say.slice(1)}.`}
      </p>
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
      <p className="small muted">N’écrivez que ce qui sert à accueillir ces personnes. Leur nom n’entre pas dans la liste des personnes.</p>
      <ErrorBanner error={error} title="Personne n’a été ajouté." />
    </Modal>
  );
}
