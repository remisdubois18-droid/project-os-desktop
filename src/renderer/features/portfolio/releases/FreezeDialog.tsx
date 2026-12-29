/** Une période où l'on ne met rien en production (D-1062) : son nom, ses dates, sa raison, les projets concernés. */
import { useState, type FormEvent } from 'react';
import type { PortfolioFreeze } from '../../../../core/contracts/api/portfolio-releases';
import { call } from '../../../api/client';
import { closeForm } from '../../../components/close-form';
import { useFormDraft } from '../../../components/leave-guard';
import { Button, ErrorBanner, FormField, Modal } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { KeptProjects } from '../KeptProjects';

export interface FreezeProject {
  id: string;
  name: string;
  active: boolean;
}

export function FreezeDialog({ freeze, projects, onClose }: { freeze?: PortfolioFreeze; projects: readonly FreezeProject[]; onClose: () => void }) {
  // Période lue à l'ouverture : modifiée ailleurs depuis, l'enregistrement le dit au lieu de l'écraser.
  const [opened] = useState(freeze);
  const { value: v, set, dirty } = useFormDraft({
    title: opened?.title ?? '',
    reason: opened?.reason ?? '',
    startsOn: opened?.startsOn ?? '',
    endsOn: opened?.endsOn ?? '',
    all: opened ? opened.projectIds === null : true,
    projectIds: opened?.projectIds ?? [],
  });
  const { run, error, busy } = useRunner({ once: true });
  const change = (patch: Partial<typeof v>) => set((x) => ({ ...x, ...patch }));
  const order = v.startsOn && v.endsOn && v.startsOn > v.endsOn ? 'La fin vient avant le début.' : undefined;
  // Les projets actifs, et ceux que la période cite déjà.
  const offered = projects.filter((p) => p.active || opened?.projectIds?.includes(p.id));
  const unseen = v.projectIds.filter((id) => !projects.some((p) => p.id === id)).length;
  const nobody = !v.all && v.projectIds.length === 0;
  const valid = !!v.title.trim() && !!v.startsOn && !!v.endsOn && !order && !nobody;
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!valid) return;
    const saved = await run(() =>
      call('portfolio.saveFreeze', { ...(opened ? { id: opened.id, rev: opened.rev } : {}), title: v.title, reason: v.reason, startsOn: v.startsOn, endsOn: v.endsOn, projectIds: v.all ? null : v.projectIds }),
    );
    if (saved) onClose();
  };
  const close = () => closeForm(dirty, onClose);
  return (
    <Modal
      title={opened ? 'Modifier la période' : 'Nouvelle période interdite'}
      onClose={close}
      ownQuestion
      footer={
        <>
          <Button onClick={close}>Annuler</Button>
          <Button data-shortcut="save" variant="primary" type="submit" form="freeze-form" disabled={busy || !valid}>
            {opened ? 'Enregistrer' : 'Créer la période'}
          </Button>
        </>
      }
    >
      <form id="freeze-form" className="demand-form" onSubmit={submit}>
        <ErrorBanner error={error} />
        <FormField label="Nom" htmlFor="fz-title" required hint="Par exemple « Clôture des comptes ».">
          <input id="fz-title" maxLength={200} value={v.title} onChange={(e) => change({ title: e.target.value })} data-autofocus="" />
        </FormField>
        <div className="demand-grid">
          <FormField label="Premier jour" htmlFor="fz-from" required>
            <input id="fz-from" type="date" value={v.startsOn} onChange={(e) => change({ startsOn: e.target.value, ...(v.endsOn ? {} : { endsOn: e.target.value }) })} />
          </FormField>
          <FormField label="Dernier jour" htmlFor="fz-to" required error={order}>
            <input id="fz-to" type="date" value={v.endsOn} onChange={(e) => change({ endsOn: e.target.value })} />
          </FormField>
        </div>
        <FormField label="Raison" htmlFor="fz-reason">
          <input id="fz-reason" maxLength={300} value={v.reason} onChange={(e) => change({ reason: e.target.value })} />
        </FormField>
        <fieldset className="demand-part goal-kind">
          <legend>Projets concernés</legend>
          <label>
            <input type="radio" name="fz-scope" checked={v.all} onChange={() => change({ all: true })} /> Tous les projets
          </label>
          <label>
            <input type="radio" name="fz-scope" checked={!v.all} onChange={() => change({ all: false })} /> Certains projets
          </label>
          {!v.all && (
            <div className="goal-projects">
              {offered.map((p) => (
                <label key={p.id}>
                  <input type="checkbox" checked={v.projectIds.includes(p.id)} onChange={(e) => change({ projectIds: e.target.checked ? [...v.projectIds, p.id] : v.projectIds.filter((x) => x !== p.id) })} /> {p.active ? p.name : `${p.name} (clôturé ou archivé)`}
                </label>
              ))}
            </div>
          )}
          {!v.all && <KeptProjects count={unseen} onRemove={() => change({ projectIds: v.projectIds.filter((id) => projects.some((p) => p.id === id)) })} />}
          {nobody && <p className="muted">Cochez au moins un projet.</p>}
        </fieldset>
      </form>
    </Modal>
  );
}
