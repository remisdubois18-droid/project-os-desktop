/** En-tête ou pied de page d'un modèle Word (D-678) : trois places, de six lignes au plus (D-754), dans la marge de la page. */
import { useState } from 'react';
import { RUNNING_LINES_MAX, RUNNING_PAGE, RUNNING_PAGES, RUNNING_TEXT_MAX, type RunningZone, type TemplateRunning, type TemplateRunningEdit } from '../../../../core/contracts/api/documents-template-editor';
import { MenuButton } from '../../../components/Menu';
import { Button } from '../../../components/ui';
import { PictureShown, usePictureChoice } from './SlidePicture';
import { SlotArea } from './SlotInput';

type Kind = 'header' | 'footer';
const NAMES: Record<Kind, { name: string; add: string; here: string }> = {
  header: { name: 'En-tête', add: 'Ajouter un en-tête', here: 'de l’en-tête' },
  footer: { name: 'Pied de page', add: 'Ajouter un pied de page', here: 'du pied de page' },
};
const PLACES = [['left', 'À gauche'], ['center', 'Au centre'], ['right', 'À droite']] as const;
const EMPTY: RunningZone = { left: '', center: '', right: '' };

const written = (z: RunningZone | null): RunningZone | null => (z && (z.logo || PLACES.some(([p]) => z[p].trim())) ? z : null);
const state = (r: TemplateRunning, kind: Kind): string => {
  const z = written(r[kind]);
  return JSON.stringify([z && [z.left, z.center, z.right, z.logo], r[`${kind}Elsewhere`]]);
};

/** Ce qui a changé depuis l'enregistrement ; `null` : rien. */
export function runningEdit(now: TemplateRunning | undefined, saved: TemplateRunning | undefined): TemplateRunningEdit | null {
  if (!now || !saved) return null;
  const changed = (['header', 'footer'] as const).filter((k) => state(now, k) !== state(saved, k));
  if (changed.length === 0 && now.skipFirst === saved.skipFirst) return null;
  return { skipFirst: now.skipFirst, ...Object.fromEntries(changed.map((k) => [k, written(now[k])])) };
}

/** Au plus six lignes, chacune à la longueur que le fichier accepte ; une tabulation collée devient une espace. */
const fitted = (text: string): string => text.replace(/\t/g, ' ').split('\n').slice(0, RUNNING_LINES_MAX).map((l) => l.slice(0, RUNNING_TEXT_MAX)).join('\n');

export function RunningEditor({ kind, value, saved, onChange }: { kind: Kind; value: TemplateRunning; /** Tel qu'enregistré. */ saved: TemplateRunning | undefined; onChange: (next: TemplateRunning) => void }) {
  const { name, add, here } = NAMES[kind];
  const { [`${kind}Elsewhere` as const]: elsewhere, ...own } = value;
  const zone = value[kind];
  const [last, setLast] = useState<(typeof PLACES)[number][0]>('right');
  const set = (next: RunningZone | null) => onChange({ ...(own as TemplateRunning), [kind]: next });
  const logo = usePictureChoice(`Logo ${here}`, (id) => set({ ...(zone ?? EMPTY), logo: id }));
  if (value.refusal) return kind === 'header' ? <p className="template-running small muted" data-kind={kind} role="note">En-tête et pied de page : {value.refusal}</p> : null;
  if (elsewhere !== undefined) {
    return (
      <section className="template-running" data-kind={kind} aria-label={name}>
        <p className="small muted">{name} écrit dans Word, gardé tel quel : « {elsewhere} »</p>
        <div className="documents-actions">
          <Button size="sm" variant="ghost" onClick={() => set({ ...EMPTY })}>Le remplacer par un texte écrit ici</Button>
          <Button size="sm" variant="ghost" onClick={() => set(null)}>Le retirer</Button>
        </div>
      </section>
    );
  }
  const fromWord = saved?.[`${kind}Elsewhere`];
  /** Tant que rien n'est enregistré, l'en-tête venu de Word se reprend. */
  const restore = fromWord !== undefined && <Button size="sm" variant="ghost" onClick={() => onChange({ ...(own as TemplateRunning), [kind]: null, [`${kind}Elsewhere`]: fromWord })}>Reprendre celui de Word</Button>;
  if (!zone) {
    return (
      <div className="template-running is-empty" data-kind={kind}>
        <Button size="sm" variant="ghost" onClick={() => set({ ...EMPTY })} data-testid={`template-${kind}-add`}>{add}</Button>
        {restore}
      </div>
    );
  }
  /** Entrée du menu : ajoute ce texte à la place où l'on écrivait, si elle le contient. */
  const entry = (key: string, label: string, text: string) => {
    const next = `${zone[last]}${zone[last] && !zone[last].endsWith(' ') ? ' ' : ''}${text}`;
    return { key, label, onSelect: () => set({ ...zone, [last]: next }), ...(next.split('\n').some((l) => l.length > RUNNING_TEXT_MAX) ? { disabled: 'Cette place est pleine.' } : {}) };
  };
  const { logo: shown, ...withoutLogo } = zone;
  return (
    <section className="template-running" data-kind={kind} aria-label={name} data-testid={`template-${kind}`} inert={logo.busy}>
      <div className="template-running-head">
        <span className="small muted">{name}</span>
        <MenuButton size="sm" label="Numéro de page" ariaLabel={`Numéro de page ${here}`} entries={[entry('page', 'Numéro de la page', RUNNING_PAGE), entry('pages', 'Page … sur …', `Page ${RUNNING_PAGE} sur ${RUNNING_PAGES}`)]} />
        {shown ? <Button size="sm" variant="ghost" onClick={() => set(withoutLogo)}>Retirer le logo</Button> : <Button size="sm" variant="ghost" onClick={logo.pick}>Ajouter un logo</Button>}
        {logo.field}
        <Button size="sm" variant="ghost" onClick={() => set(null)}>{kind === 'header' ? 'Retirer l’en-tête' : 'Retirer le pied de page'}</Button>
        {restore}
      </div>
      {logo.problem && <p className="banner banner-warning small" role="alert">{logo.problem}</p>}
      <div className="template-running-line">
        {PLACES.map(([place, label]) => (
          <div key={place} data-place={place}>
            {place === 'left' && shown && <PictureShown picture={{ id: shown, alt: 'Logo' }} className="template-running-logo" />}
            <SlotArea rows={Math.max(1, zone[place].split('\n').length)} aria-label={`${name}, ${label.toLowerCase()}`} placeholder={label} value={zone[place]} onFocus={() => setLast(place)} onChange={(e) => set({ ...zone, [place]: fitted(e.target.value) })} />
          </div>
        ))}
      </div>
      <label className="checkbox small">
        <input type="checkbox" checked={value.skipFirst} onChange={(e) => onChange({ ...value, skipFirst: e.target.checked })} /> Ni en-tête ni pied de page sur la première page
      </label>
    </section>
  );
}
