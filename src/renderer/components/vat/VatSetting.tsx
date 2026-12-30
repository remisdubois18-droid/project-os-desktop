/** Réglage de la TVA d'un projet (D-1150), ouvert du budget et des achats : une phrase dit la règle en cours, la fenêtre montre les totaux avant et après. */
import { useId, useMemo, useState } from 'react';
import type { Item, Project } from '../../../core/contracts/entities';
import type { MethodDefinition } from '../../../core/contracts/method';
import { projectWritable } from '../../../core/domain/project-writable';
import { projectBudget } from '../../../core/finance/project-budget';
import { PROJECT_VAT, VAT_BASIS_LABELS, VAT_RATE_MAX, vatOf, type Vat, type VatBasis } from '../../../core/vat';
import { call } from '../../api/client';
import { Dialog } from '../gesture-dialog';
import { Money } from '../money';
import { Button, FormField } from '../ui';
import { useRunner } from '../use-runner';
import { readNumber } from '../number-text';
import { rateText } from './text';
import './vat.css';

const USUAL_RATE = 20;

interface VatScope {
  project: Project;
  def: MethodDefinition;
  items: Item[];
}

export function VatSetting(p: VatScope) {
  const [open, setOpen] = useState(false);
  const vat = vatOf(p.project.fields);
  const writable = projectWritable(p.project, 'pilotage');
  if (!vat && !writable) return null;
  return (
    <div className="vat-setting" data-vat="setting">
      {vat && (
        <span className="small muted" data-vat="rule">
          Montants en {VAT_BASIS_LABELS[vat.tracked]}, TVA habituelle de {rateText(vat.rate)}
          {vat.entered !== vat.tracked && ` ; un montant sans précision est écrit en ${VAT_BASIS_LABELS[vat.entered]}`}.
        </span>
      )}
      {writable && <Button onClick={() => setOpen(true)}>{vat ? 'Changer la TVA…' : 'Gérer la TVA…'}</Button>}
      {open && <VatDialog {...p} vat={vat} onClose={() => setOpen(false)} />}
    </div>
  );
}

const NONE = 'none';

function VatDialog({ project, def, items, vat, onClose }: VatScope & { vat: Vat | null; onClose: () => void }) {
  const id = useId();
  const runner = useRunner({ once: true });
  const [tracked, setTracked] = useState<VatBasis | typeof NONE>(vat?.tracked ?? 'ht');
  // À la première mise en route, les montants déjà écrits sont pris dans la base choisie : aucun total ne bouge tant que la personne n'en dit pas plus.
  const [said, setSaid] = useState<VatBasis | null>(vat?.entered ?? null);
  const [text, setText] = useState(String(vat?.rate ?? USUAL_RATE).replace('.', ','));
  const rate = readNumber(text);
  const wrong = tracked !== NONE && (rate === null || rate < 0 || rate > VAT_RATE_MAX);
  const entered = tracked === NONE ? null : (said ?? tracked);
  const fields = useMemo(
    () => ({ [PROJECT_VAT.tracked]: tracked === NONE ? null : tracked, [PROJECT_VAT.entered]: entered, [PROJECT_VAT.rate]: tracked === NONE || wrong ? null : rate }),
    [tracked, entered, rate, wrong],
  );
  const save = async () => {
    const done = await runner.run(
      () => call('projects.update', { id: project.id, rev: project.rev, fields }),
      tracked === NONE ? 'La TVA n’est plus gérée dans ce projet.' : `Montants suivis en ${VAT_BASIS_LABELS[tracked]}.`,
    );
    if (done) onClose();
  };
  return (
    <Dialog title="TVA de ce projet" submit="Enregistrer" ready={!wrong} runner={runner} onSubmit={() => void save()} onClose={onClose}>
      <FormField label="Montrer le budget et les achats en" htmlFor={`${id}-tracked`} hint={tracked === NONE ? 'Chaque montant compte tel qu’il est écrit.' : 'Les paiements et les accords se comptent toujours en TTC.'}>
        <select id={`${id}-tracked`} value={tracked} onChange={(e) => setTracked(e.target.value as VatBasis | typeof NONE)} data-autofocus="">
          <option value="ht">Hors taxes (HT)</option>
          <option value="ttc">Toutes taxes comprises (TTC)</option>
          <option value={NONE}>Ne pas gérer la TVA</option>
        </select>
      </FormField>
      {tracked !== NONE && entered && (
        <>
          <FormField label="Un montant sans précision est écrit en" htmlFor={`${id}-entered`} hint="Vaut pour les montants déjà écrits et pour l’enveloppe. Une fiche peut dire autre chose.">
            <select id={`${id}-entered`} value={entered} onChange={(e) => setSaid(e.target.value as VatBasis)}>
              <option value="ht">Hors taxes (HT)</option>
              <option value="ttc">Toutes taxes comprises (TTC)</option>
            </select>
          </FormField>
          <FormField label="Taux habituel (%)" htmlFor={`${id}-rate`} required error={wrong ? `Écrivez un nombre entre 0 et ${VAT_RATE_MAX}.` : undefined} hint="Une fiche peut porter un autre taux.">
            <input id={`${id}-rate`} type="text" inputMode="decimal" value={text} onChange={(e) => setText(e.target.value)} />
          </FormField>
        </>
      )}
      {!wrong && <Preview project={project} def={def} items={items} fields={fields} />}
      <p className="small muted">Les montants écrits dans les fiches ne sont pas modifiés : seul l’affichage est converti.</p>
    </Dialog>
  );
}

/** Totaux du budget avant et après, calculés comme à l'écran. */
function Preview({ project, def, items, fields }: VatScope & { fields: Record<string, string | number | null> }) {
  const [now, next] = useMemo(() => [projectBudget(def, items, project.fields), projectBudget(def, items, { ...project.fields, ...fields })], [def, items, project.fields, fields]);
  const shown = now.measures.filter((m) => m.available);
  if (!now.configured || now.lines.length === 0 || shown.length === 0) return null;
  const same = shown.every((m) => now.totals[m.key] === next.totals[m.key]);
  return (
    <div data-vat="preview">
      <table className="table vat-table" aria-label="Totaux du budget avant et après">
        <thead>
          <tr>
            <th scope="col">Total</th>
            <th scope="col" className="finance-num">Maintenant</th>
            <th scope="col" className="finance-num">Avec ce réglage</th>
          </tr>
        </thead>
        <tbody>
          {shown.map((m) => (
            <tr key={m.key} data-vat-total={m.key}>
              <th scope="row">{m.label}</th>
              <td className="finance-num">
                <Money value={now.totals[m.key]} currency={now.currency} />
              </td>
              <td className="finance-num">
                <Money value={next.totals[m.key]} currency={next.currency} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="small">{same ? 'Aucun total ne change.' : 'Les totaux changent, car des montants sont convertis.'}</p>
    </div>
  );
}
