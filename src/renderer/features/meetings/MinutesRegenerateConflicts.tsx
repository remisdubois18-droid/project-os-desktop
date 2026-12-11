/**
 * Mandat D-288, tranche r1-regen (RD-3g, UC-32) : régénérer le brouillon du compte rendu sans perdre les corrections.
 * - `MinutesRegenerateButton` : « Régénérer à partir de la réunion », grisé tant que des corrections ne sont pas
 *   enregistrées ; confirmation dont le texte dépend de la base gardée (brouillon ancien : texte d'avant).
 * - `MinutesRegenerateConflicts` : une ligne par section en conflit, les deux textes côte à côte ; « Garder ma correction »,
 *   « Prendre le nouveau texte » (ou « Retirer la section » si la réunion ne la produit plus), « Écrire le texte ». Aucun
 *   choix par défaut : « Appliquer » attend un choix par section. « Annuler » ne fait rien. Fenêtre `Modal` : clavier seul,
 *   Échap = Annuler.
 * - `regenerationSummary` : phrase d'état après un succès.
 */
import { useState, type Ref } from 'react';
import type { MinutesRegeneration, MinutesRegenerationConflictDetail } from '../../../core/contracts/api/meetings';
import { plural } from '../../components/text';
import { Button, Modal } from '../../components/ui';
import './r1-regen.css';

export type RegenerateChoice = 'mine' | 'theirs' | 'remove' | 'text';
export interface RegenerateResolution {
  key: string;
  choice: RegenerateChoice;
  body?: string;
}

/** Texte de la confirmation : avec base gardée, les corrections enregistrées sont gardées quand c'est possible. */
export function regenerateConfirmText(hasBase: boolean): string {
  return hasBase
    ? 'Vos corrections enregistrées seront gardées quand c’est possible. En cas de doute, Project OS vous demandera.'
    : 'Les corrections faites dans le brouillon seront remplacées.';
}

/** Phrase d'état après une régénération fusionnée : « 1 correction gardée, 1 section reprise de la réunion ». */
export function regenerationSummary(r: MinutesRegeneration): string {
  const kept = r.kept.length + r.merged.length;
  const taken = r.taken.length + r.added.length;
  const parts: string[] = [];
  if (kept > 0) parts.push(plural(kept, 'correction gardée', 'corrections gardées'));
  if (taken > 0) parts.push(plural(taken, 'section reprise de la réunion', 'sections reprises de la réunion'));
  if (r.removed.length > 0) parts.push(plural(r.removed.length, 'section retirée', 'sections retirées'));
  return parts.length > 0 ? `${parts.join(', ')}.` : 'Brouillon déjà à jour : rien n’a changé.';
}

/**
 * Phrase d'état gardée pour la révision écrite par la régénération : le brouillon est remonté à chaque révision
 * (`key` de `DraftEditor`), la phrase doit survivre à ce remontage. Mémoire de l'écran seulement, rien n'est écrit.
 */
const lastSummaries = new Map<string, { rev: number; text: string | null; focus: boolean }>();
/** `focus` : la régénération venait de la fenêtre de conflit ; le brouillon remonté rend le focus au bouton d'origine. */
export function rememberRegenerationSummary(meetingId: string, rev: number, text: string | null, focus = false): void {
  lastSummaries.set(meetingId, { rev, text, focus });
}
export function regenerationSummaryFor(meetingId: string, rev: number): string | null {
  const found = lastSummaries.get(meetingId);
  return found && found.rev === rev ? found.text : null;
}
/** Vrai une seule fois après une régénération venue de la fenêtre de conflit, pour cette révision. */
export function takeRegenerationFocus(meetingId: string, rev: number): boolean {
  const found = lastSummaries.get(meetingId);
  if (!found || found.rev !== rev || !found.focus) return false;
  found.focus = false;
  return true;
}

export const UNSAVED_HINT = 'Enregistrez d’abord vos corrections';

export function MinutesRegenerateButton({
  unsaved,
  hasBase,
  busy,
  confirming,
  onAsk,
  onConfirm,
  onCancel,
  buttonRef,
  today,
}: {
  unsaved: boolean;
  hasBase: boolean;
  busy: boolean;
  confirming: boolean;
  onAsk: () => void;
  onConfirm: () => void;
  onCancel: () => void;
  buttonRef?: Ref<HTMLButtonElement> | undefined;
  /**
   * Mandat D-288, suites-cr (relance 1) : présent après la première publication, le compte rendu gardant l'état du jour de la
   * réunion : case « Reprendre l'état d'aujourd'hui », décochée par défaut.
   */
  today?: { checked: boolean; onChange: (checked: boolean) => void } | undefined;
}) {
  if (!confirming) {
    return (
      <>
        {/* Bouton natif (classes de `Button`) : `Button` ne transmet pas de `ref`, nécessaire au retour du focus après la fenêtre. */}
        <button
          type="button"
          className="btn btn-secondary"
          ref={buttonRef}
          disabled={busy || unsaved}
          aria-describedby={unsaved ? 'r1-regen-unsaved' : undefined}
          title={unsaved ? UNSAVED_HINT : undefined}
          onClick={onAsk}
          data-regenerate=""
        >
          Régénérer à partir de la réunion
        </button>
        {unsaved && (
          <span id="r1-regen-unsaved" className="small">
            {UNSAVED_HINT}
          </span>
        )}
      </>
    );
  }
  return (
    <span className="meetings-confirm" role="alert" data-regenerate-confirm={hasBase ? 'base' : 'ancien'}>
      {regenerateConfirmText(hasBase)}{' '}
      {today && (
        <label className="small meetings-regen-today">
          <input type="checkbox" checked={today.checked} onChange={(e) => today.onChange(e.target.checked)} data-regenerate-today="" /> Reprendre l’état d’aujourd’hui des éléments liés
          (sinon le compte rendu garde celui du jour de la réunion)
        </label>
      )}{' '}
      <Button size="sm" variant={hasBase ? 'primary' : 'danger'} disabled={busy} onClick={onConfirm}>
        Confirmer la régénération
      </Button>{' '}
      <Button size="sm" variant="ghost" onClick={onCancel}>
        Annuler
      </Button>
    </span>
  );
}

interface ConflictPick {
  choice: RegenerateChoice | null;
  text: string;
}

export function MinutesRegenerateConflicts({
  conflicts,
  busy,
  onApply,
  onCancel,
}: {
  conflicts: MinutesRegenerationConflictDetail[];
  busy: boolean;
  onApply: (resolutions: RegenerateResolution[]) => void;
  onCancel: () => void;
}) {
  const [picks, setPicks] = useState<Record<string, ConflictPick>>(() => Object.fromEntries(conflicts.map((c) => [c.key, { choice: null, text: c.mine }])));
  const set = (key: string, next: Partial<ConflictPick>) => setPicks((p) => ({ ...p, [key]: { ...(p[key] ?? { choice: null, text: conflicts.find((c) => c.key === key)?.mine ?? '' }), ...next } }));
  const ready = conflicts.every((c) => picks[c.key]?.choice != null);
  const apply = () => {
    if (!ready) return;
    onApply(
      conflicts.map((c) => {
        const p = picks[c.key]!;
        return p.choice === 'text' ? { key: c.key, choice: 'text', body: p.text } : { key: c.key, choice: p.choice! };
      }),
    );
  };
  return (
    <Modal
      title="Régénérer : vos choix"
      wide
      onClose={onCancel}
      footer={
        <>
          <Button variant="primary" disabled={busy || !ready} onClick={apply} data-regenerate-apply="">
            Appliquer
          </Button>
          <Button variant="ghost" onClick={onCancel}>
            Annuler
          </Button>
        </>
      }
    >
      <p>
        {plural(conflicts.length, 'section a', 'sections ont')} changé à la fois dans vos corrections et dans la réunion. Choisissez le texte de chacune ; rien n’est
        écrit avant « Appliquer ».
      </p>
      {conflicts.map((c) => {
        const p = picks[c.key] ?? { choice: null, text: c.mine };
        const name = `r1-regen-${c.key}`;
        const absent = c.theirs === null;
        const options: { value: RegenerateChoice; label: string }[] = [
          { value: 'mine', label: 'Garder ma correction' },
          absent ? { value: 'remove', label: 'Retirer la section' } : { value: 'theirs', label: 'Prendre le nouveau texte' },
          { value: 'text', label: 'Écrire le texte' },
        ];
        return (
          <fieldset key={c.key} className="r1-regen-section" data-conflict={c.key}>
            <legend>{c.title}</legend>
            <div className="r1-regen-sides">
              <figure className="r1-regen-side">
                <figcaption>Ma correction</figcaption>
                <pre data-side="mine">{c.mine}</pre>
              </figure>
              <figure className="r1-regen-side">
                <figcaption>Nouveau texte de la réunion</figcaption>
                <pre data-side="theirs">{absent ? 'La réunion ne produit plus cette section.' : c.theirs}</pre>
              </figure>
            </div>
            <div className="r1-regen-choices" role="radiogroup" aria-label={`Texte retenu pour « ${c.title} »`}>
              {options.map((o) => (
                <label key={o.value}>
                  <input type="radio" name={name} value={o.value} checked={p.choice === o.value} onChange={() => set(c.key, { choice: o.value })} /> {o.label}
                </label>
              ))}
            </div>
            {p.choice === 'text' && (
              <textarea aria-label={`Texte de « ${c.title} »`} rows={Math.min(12, Math.max(3, p.text.split('\n').length + 1))} value={p.text} onChange={(e) => set(c.key, { text: e.target.value })} />
            )}
          </fieldset>
        );
      })}
    </Modal>
  );
}
