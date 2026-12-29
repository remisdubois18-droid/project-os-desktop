/** VIT-10 (audit du 29/12/2026) : qui donne l'accord d'un achat, et quand, se lit dans la méthode. */
import { expect, it } from 'vitest';
import { phasesMethod_1_16_0 as def } from '../../src/core/methods/builtin/phases-1.16.0';
import { agreementHolds, signingOf } from '../../src/core/procurement/agreement';
import { resolveProcurementConfig } from '../../src/core/procurement/config';

const pieces = resolveProcurementConfig(def).config!.pieces!;
const order = pieces.find((p) => p.kind === 'order')!;
const invoice = pieces.find((p) => p.kind === 'invoice')!;

it.each([order, invoice])('$kind : la personne et la date de l’accord viennent du passage qui accorde', (cfg) => {
  const signing = signingOf(def, cfg)!;
  const { set } = signing.transition;
  expect(set!.find((x) => x.field === signing.person)?.to).toBe('me');
  expect(set!.find((x) => x.field === signing.date)?.to).toBe('today');
});

it('une méthode sans date d’accord garde la personne ; sans personne, aucun accord ne se suit', () => {
  const change = (keep: (to: string) => boolean) => ({ ...def, workflows: def.workflows.map((w) => ({ ...w, transitions: w.transitions?.map((t) => ({ ...t, ...(t.set ? { set: t.set.filter((x) => keep(x.to as string)) } : {}) })) })) });
  expect(signingOf(change((to) => to !== 'today'), order)).toMatchObject({ person: signingOf(def, order)!.person, date: null });
  expect(signingOf(change((to) => to !== 'me'), order)).toBeNull();
});

it('l’accord ne vaut plus sans signataire, avant le passage qui accorde, ni une fois la commande close', () => {
  const signing = signingOf(def, order)!;
  const holds = (state: string, signed = true) => agreementHolds(def, signing, { typeKey: 'commande', state, fields: signed ? { [signing.person]: 'Alix Martin' } : {} }, 'order');
  expect(holds(signing.transition.to)).toBe(true);
  expect(holds(signing.transition.to, false)).toBe(false);
  for (const from of signing.transition.from as string[]) expect(holds(from)).toBe(false);
  const flow = def.workflows.find((w) => w.key === def.objectTypes.find((t) => t.key === 'commande')!.workflow)!;
  for (const s of flow.states.filter((x) => x.category === 'done' || x.category === 'cancelled')) expect(holds(s.key)).toBe(false);
});
