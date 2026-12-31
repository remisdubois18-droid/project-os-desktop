/**
 * « Placer sur le plan… » et « Voir sur le plan » (D-792) : le document choisi, page par page, avec un repère par réserve. Le repère porte le
 * numéro de la réserve. Il vaut pour la version du plan où il a été posé : sur une autre version, il est annoncé, pas montré.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import type { FieldValues } from '../../../core/contracts/entities';
import { findType } from '../../../core/domain/method-model';
import { linkChoices } from '../../../core/domain/reference-choices';
import { isPending, planSpotText, RESERVE_STATUS_WORDS, type PlanSpot, type ReserveLine, type ReservesConfig } from '../../../core/visits';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { plural } from '../../components/text';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import { ViewerContentView } from '../../components/viewer/DocumentViewer';
import { PlaceLayer } from '../../components/viewer/PlaceLayer';
import type { ProjectContext } from '../types';

/** Numéro montré par un repère : celui de la référence (« RS-012 » : 12). */
const numberOf = (ref: string): number => Number(/(\d+)$/.exec(ref)?.[1] ?? 0);

export function PlanDialog({ ctx, config, rows, reserve, rev, preset, onClose }: { ctx: ProjectContext; config: ReservesConfig; rows: readonly ReserveLine[]; /** `null` : des réserves nouvelles se notent d'un clic sur le plan (D-1076). */ reserve: ReserveLine | null; /** Version lue à l'ouverture ; `null` : le plan se lit seulement. */ rev: number | null; /** Champs d'une réserve nouvelle : sa visite, son lieu. */ preset?: FieldValues | undefined; onClose: (saved: boolean) => void }) {
  const adding = reserve === null;
  const placing = adding || rev !== null;
  const planType = findType(ctx.method.definition, config.typeKey)?.fields.find((f) => f.key === config.planField)?.refType;
  const plans = linkChoices(ctx.items, planType);
  // Le plan de la réserve, sinon celui des autres réserves : sur un même chantier, c'est souvent le même.
  const [planId, setPlanId] = useState(() => reserve?.planId ?? rows.find((r) => r.planId)?.planId ?? (plans.length === 1 ? plans[0]!.id : ''));
  const [draft, setDraft] = useState<PlanSpot | null>(null);
  const [active, setActive] = useState<string | null>(reserve?.id ?? null);
  const [broken, setBroken] = useState<string | null>(null);
  const [jump, setJump] = useState<{ page: number; turn: number } | null>(() => (reserve?.spot ? { page: reserve.spot.page, turn: 1 } : null));
  const [reveal, setReveal] = useState<string | null>(reserve?.spot ? reserve.id : null);
  const { run, error, busy } = useRunner({ once: true });
  const view = useQuery(async () => (planId ? { planId, read: await call('documents.viewVersion', { documentId: planId }) } : null), [planId], () => false, { long: true });
  const onRevealed = useCallback(() => setReveal(null), []);
  const read = view.data?.planId === planId ? view.data.read : null;
  const shown = read && !read.converted ? read : null;
  const onPlan = rows.filter((r) => r.planId === planId && r.spot && (isPending(r) || r.id === reserve?.id));
  const here = onPlan.filter((r) => r.spot!.version === shown?.version);
  const elsewhere = shown ? onPlan.length - here.length : 0;
  const chosen = rows.find((r) => r.id === active);
  const [title, setTitle] = useState('');
  const [added, setAdded] = useState(0);
  const titleRef = useRef<HTMLInputElement>(null);
  useEffect(() => {
    if (adding && draft) titleRef.current?.focus({ preventScroll: true });
  }, [adding, draft]);
  /** Champs de la réserve notée à l'endroit choisi. */
  const fieldsAt = (spot: PlanSpot): FieldValues => ({ ...preset, [config.planField!]: planId, [config.spotField!]: planSpotText(spot) });
  const add = async () => {
    if (!draft || !title.trim()) return;
    const done = await run(() => call('items.create', { projectId: ctx.project.id, typeKey: config.typeKey, title: title.trim(), fields: fieldsAt(draft) }), (r) => `${r.ref} est notée sur le plan.`);
    if (!done) return;
    // Le plan reste ouvert : sur place, les réserves se notent l'une après l'autre.
    setDraft(null);
    setTitle('');
    setActive(done.id);
    setAdded((n) => n + 1);
  };
  const save = async () => {
    if (!draft || rev === null || !reserve) return;
    const saved = await run(() => call('items.update', { id: reserve.id, rev, fields: { [config.planField!]: planId, [config.spotField!]: planSpotText(draft) } }), `${reserve.ref} est placée sur le plan.`);
    if (saved) onClose(true);
  };
  return (
    <Modal
      wide
      unsaved={draft !== null && (!adding || title.trim() !== '')}
      title={adding ? 'Noter des réserves sur le plan' : rev === null ? `${reserve.ref} sur le plan` : `Placer ${reserve.ref} sur le plan`}
      onClose={() => onClose(added > 0)}
      footer={
        adding ? (
          <Button onClick={() => onClose(added > 0)}>Terminer</Button>
        ) : rev === null ? (
          <Button onClick={() => onClose(false)}>Fermer</Button>
        ) : (
          <>
            <Button onClick={() => onClose(false)}>Annuler</Button>
            <Button variant="primary" disabled={busy || draft === null} onClick={() => void save()}>
              Enregistrer l’endroit
            </Button>
          </>
        )
      }
    >
      <ErrorBanner error={error} title={adding ? 'La réserve n’est pas notée.' : 'L’endroit n’est pas enregistré.'} />
      {placing && (
        <FormField label="Plan" htmlFor="visits-plan" hint="Un document du projet, en PDF ou en image.">
          <select
            id="visits-plan"
            value={planId}
            onChange={(e) => {
              setPlanId(e.target.value);
              setDraft(null);
              setBroken(null);
              setJump(null);
            }}
          >
            <option value="">À choisir</option>
            {plans.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </FormField>
      )}
      {placing && plans.length === 0 && <p className="muted">Ajoutez d’abord le plan dans « Documents ».</p>}
      {planId && !read && !view.error && <Spinner label="Lecture du plan…" />}
      <ErrorBanner error={read ? null : view.error} title="Le plan ne peut pas être montré." />
      {read?.converted && <p className="banner banner-warning">Ce document n’est ni un PDF ni une image : enregistrez-le en PDF pour y placer une réserve.</p>}
      {broken && (
        <p className="banner banner-error" role="alert">
          {broken}
        </p>
      )}
      {shown && (
        <>
          <p className="small" role="status">
            {placing
              ? draft
                ? `Endroit choisi : page ${draft.page}. Cliquez ailleurs pour le déplacer.`
                : `Cliquez sur ${shown.kind === 'image' ? 'l’image' : 'la page'}, à l’endroit de la réserve.${added > 0 ? ` ${plural(added, 'réserve notée', 'réserves notées')} depuis l’ouverture.` : ''}`
              : `${plural(here.length, 'réserve placée', 'réserves placées')} sur ce plan.`}
          </p>
          {adding && draft && (
            <form
              className="visits-add"
              onSubmit={(e) => {
                e.preventDefault();
                void add();
              }}
            >
              <FormField label="Réserve à cet endroit" htmlFor="visits-add-title" required>
                <input ref={titleRef} id="visits-add-title" type="text" maxLength={500} value={title} onChange={(e) => setTitle(e.target.value)} />
              </FormField>
              <Button type="submit" variant="primary" disabled={busy || !title.trim()}>
                Noter la réserve
              </Button>
              <Button
                disabled={busy}
                onClick={() => {
                  onClose(added > 0);
                  ctx.createItem(config.typeKey, { title: title.trim(), fields: fieldsAt(draft) });
                }}
              >
                Remplir toute la fiche…
              </Button>
            </form>
          )}
          {elsewhere > 0 && <p className="small muted">{plural(elsewhere, 'repère a été posé', 'repères ont été posés')} sur une autre version de ce plan : il faut les placer de nouveau.</p>}
          {chosen && chosen.id !== reserve?.id && (
            <p className="small">
              {chosen.ref} {chosen.title} ({RESERVE_STATUS_WORDS[chosen.status].toLowerCase()})
            </p>
          )}
          <ViewerContentView
            content={shown}
            presentation={false}
            alt={`Plan ${plans.find((p) => p.id === planId)?.label ?? ''}`}
            jump={jump}
            zoomable
            onError={setBroken}
            layer={(page) => (
              <PlaceLayer
                pins={here.filter((r) => r.spot!.page === page && !(draft && r.id === reserve?.id)).map((r) => ({ id: r.id, number: numberOf(r.ref), x: r.spot!.x, y: r.spot!.y, label: `${r.ref} ${r.title}` }))}
                active={active}
                draft={draft?.page === page ? draft : null}
                chosen={draft !== null}
                placing={placing}
                reveal={reveal}
                onRevealed={onRevealed}
                onSelect={setActive}
                onPick={(spot) => setDraft({ plan: ctx.items.find((i) => i.id === planId)?.ref ?? '', page, ...spot, version: shown.version })}
                onCancel={() => setDraft(null)}
                what="Endroit de la réserve"
              />
            )}
          />
        </>
      )}
    </Modal>
  );
}
