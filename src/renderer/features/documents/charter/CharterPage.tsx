/**
 * Rubrique « Charte » du Studio (D-690) : logo, couleurs, polices, en-tête et pied de page, une fois pour toutes. Les nouveaux modèles, les
 * PDF et les diaporamas la prennent ; un modèle déjà écrit la prend par « Appliquer la charte ». En équipe, un administrateur la règle.
 */
import { useState, type FormEvent } from 'react';
import { CHARTER_CODE, CHARTER_DATE, CHARTER_LIMITS, CHARTER_PROJECT, charterSchema, RUNNING_PAGE, RUNNING_PAGES, type Charter, type CharterRead, type NativePicture } from '../../../../core/contracts/api/documents';
import { jsonEqual } from '../../../../core/domain/canonical';
import { CHARTER_FONTS, CHARTER_STARTERS } from '../../../../core/documents/charter';
import { contrast } from '../../../../core/documents/ink';
import { ApiError, call } from '../../../api/client';
import { useQuery } from '../../../api/hooks';
import { useCharter } from '../../../components/charter';
import { askConfirm } from '../../../components/confirm-dialog';
import { formatDateTime } from '../../../components/dates';
import { useDirtyGuard } from '../../../components/leave-guard';
import { MenuButton } from '../../../components/Menu';
import { Button, ErrorBanner, FormField, Spinner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { AccentPicker } from '../template-editor/AccentPicker';
import { KnownPictures, usePictureChoice } from '../template-editor/SlidePicture';
import { CharterPreview } from './CharterPreview';
import '../template-editor/template-editor.css';
import './charter.css';

const PLACES = [['left', 'À gauche'], ['center', 'Au centre'], ['right', 'À droite']] as const;
type Place = (typeof PLACES)[number][0];
/** Ce qui s'écrit seul dans chaque document. */
const FILLED: readonly [string, string][] = [
  ['Nom du projet', CHARTER_PROJECT],
  ['Code du projet', CHARTER_CODE],
  ['Date du document', CHARTER_DATE],
  ['Numéro de la page', RUNNING_PAGE],
  ['Page … sur …', `Page ${RUNNING_PAGE} sur ${RUNNING_PAGES}`],
];
/** En dessous, un texte de cette couleur se lit mal sur du papier. */
const READABLE = 4.5;

interface Draft {
  charter: Charter;
  logo: NativePicture | null;
}

export function CharterPage() {
  const read = useCharter();
  const team = useQuery(() => call('team.overview'), [], (n) => n.some((x) => x.entityKind === 'team' || x.entityKind === 'workspace'));
  const saved = read.data;
  if (!saved || !team.data) return <div className="page"><ErrorBanner error={read.error ?? team.error} />{!read.error && !team.error && <Spinner />}</div>;
  const inTeam = team.data.kind === 'active';
  return <Body saved={saved} inTeam={inTeam} locked={team.data.kind === 'active' && !team.data.admin} />;
}

function Body({ saved, inTeam, locked }: { saved: CharterRead; inTeam: boolean; /** Seul un administrateur de l'équipe la change. */ locked: boolean }) {
  const { run, error, busy } = useRunner();
  /** Ce qui n'est pas enregistré, et la révision dont il part. */
  const [draft, setDraft] = useState<(Draft & { rev: number }) | null>(null);
  const shown: Draft = draft ?? { charter: saved.charter ?? CHARTER_STARTERS[0]!.charter, logo: saved.logo };
  const c = shown.charter;
  const dirty = draft !== null && !(jsonEqual(draft.charter, saved.charter) && draft.logo?.data === saved.logo?.data);
  const change = (next: Partial<Draft>) => setDraft((d) => ({ ...(d ?? { ...shown, rev: saved.rev }), ...next }));
  const set = (next: Partial<Charter>) => change({ charter: { ...c, ...next } });

  const [preparing, setPreparing] = useState(false);
  const pictures = {
    known: {},
    add: (_id: string, picture: NativePicture) => change({ logo: picture }),
    busy: preparing,
    track: (work: Promise<void>) => {
      setPreparing(true);
      void work.catch(() => undefined).finally(() => setPreparing(false));
    },
  };

  const save = async (): Promise<boolean> => {
    const { rev, charter, logo } = draft ?? { ...shown, rev: saved.rev };
    const done = await run(async () => {
      const checked = charterSchema.safeParse(charter);
      if (!checked.success) throw new ApiError('VALIDATION', `${checked.error.issues[0]!.message} Rien n’a été enregistré.`);
      return call('documents.saveCharter', { charter: checked.data, rev, ...(logo?.data === saved.logo?.data ? {} : { logo: logo?.data ?? null }) });
    }, 'Charte enregistrée');
    if (done) setDraft(null);
    return !!done;
  };
  useDirtyGuard(dirty, save);
  const submit = (e: FormEvent) => {
    e.preventDefault();
    void save();
  };
  const remove = async () => {
    const yes = await askConfirm({ title: 'Retirer la charte ?', message: 'Les prochains documents reprendront l’aspect de Project OS. Les modèles et les documents déjà écrits ne changent pas.', confirmLabel: 'Retirer la charte', cancelLabel: 'La garder', danger: true });
    if (yes && (await run(() => call('documents.removeCharter', { rev: saved.rev }), 'Charte retirée'))) setDraft(null);
  };

  return (
    <div className="page charter" data-testid="charter-page">
      <header className="page-header">
        <div>
          <h1>Charte de vos documents</h1>
          <p className="muted">Vos nouveaux modèles, vos PDF et vos diaporamas prennent cette allure.{inTeam && ' Elle vaut pour toute l’équipe.'}</p>
        </div>
      </header>
      {locked && <p className="banner banner-info" role="note">{saved.charter ? 'La charte de l’équipe est réglée par un administrateur.' : 'L’équipe n’a pas encore de charte. Un administrateur peut la régler.'}</p>}
      <div className="charter-body">
        <form className="charter-form" onSubmit={submit}>
          <fieldset className="charter-all" disabled={locked || busy || preparing}>
            {!saved.charter && !locked && (
              <fieldset className="charter-starters">
                <legend>Partir d’une allure</legend>
                {CHARTER_STARTERS.map((s) => (
                  <Button key={s.key} size="sm" type="button" onClick={() => set({ accent: s.charter.accent, second: s.charter.second, titleFont: s.charter.titleFont, textFont: s.charter.textFont })}>
                    <span className="charter-swatches" aria-hidden="true">{[s.charter.accent, s.charter.second].map((x) => <span key={x} style={{ background: `#${x}` }} />)}</span>
                    {s.label}
                  </Button>
                ))}
              </fieldset>
            )}
            <section aria-labelledby="charter-look">
              <h2 id="charter-look">Couleurs et polices</h2>
              <AccentPicker legend="Couleur principale" name="charter-accent" other="Autre couleur principale" value={c.accent} onChange={(accent) => set({ accent })} />
              <AccentPicker legend="Seconde couleur" name="charter-second" other="Autre seconde couleur" value={c.second} onChange={(second) => set({ second })} />
              {[c.accent, c.second].some((x) => contrast(x, 'FFFFFF') < READABLE) && <p className="banner banner-warning small" role="status">Une de ces couleurs est claire : les titres se liront mal sur du papier blanc.</p>}
              <div className="charter-fonts">
                {([['titleFont', 'Police des titres'], ['textFont', 'Police du texte']] as const).map(([key, label]) => (
                  <FontField key={key} id={`charter-${key}`} label={label} value={c[key]} onChange={(font) => set({ [key]: font })} />
                ))}
              </div>
              <p className="muted small">Une police absente d’un ordinateur y est remplacée par une autre.</p>
            </section>
            <KnownPictures value={pictures}>
              <Logo {...shown} onRemove={() => change({ logo: null })} onChange={set} />
            </KnownPictures>
            <Zone kind="header" charter={c} onChange={set} />
            <Zone kind="footer" charter={c} onChange={set} />
            <label className="checkbox">
              <input type="checkbox" checked={c.skipFirst} onChange={(e) => set({ skipFirst: e.target.checked })} /> Ni en-tête ni pied de page sur la première page
            </label>
          </fieldset>
          <ErrorBanner error={error} />
          {!locked && (
            <div className="charter-actions">
              <Button variant="primary" type="submit" data-shortcut="save" disabled={busy || preparing || (!dirty && saved.charter !== null)}>Enregistrer la charte</Button>
              {dirty && <Button disabled={busy} onClick={() => setDraft(null)}>Annuler les changements</Button>}
              {saved.charter && !dirty && <Button variant="ghost" disabled={busy} onClick={() => void remove()}>Retirer la charte…</Button>}
            </div>
          )}
          {saved.charter && saved.updatedAt && <p className="muted small">Enregistrée le {formatDateTime(saved.updatedAt)}, {saved.updatedBy}.</p>}
          <p className="muted small">Un modèle déjà écrit garde son aspect. Pour le changer, ouvrez-le, puis cliquez « Appliquer la charte ».</p>
        </form>
        <CharterPreview charter={c} logo={shown.logo} />
      </div>
    </div>
  );
}

const OTHER = '';
/** Une police proposée, ou une autre écrite par son nom. */
function FontField({ id, label, value, onChange }: { id: string; label: string; value: string; onChange: (font: string) => void }) {
  const known = (CHARTER_FONTS as readonly string[]).includes(value);
  const [writing, setWriting] = useState(false);
  const other = writing || !known;
  return (
    <div>
      <FormField label={label} htmlFor={id}>
        <select id={id} value={other ? OTHER : value} onChange={(e) => {
          setWriting(e.target.value === OTHER);
          if (e.target.value !== OTHER) onChange(e.target.value);
        }}>
          {CHARTER_FONTS.map((f) => <option key={f} value={f}>{f}</option>)}
          <option value={OTHER}>Une autre police…</option>
        </select>
      </FormField>
      {other && <input aria-label={`Nom de la ${label.toLowerCase()}`} value={value} maxLength={CHARTER_LIMITS.font} required onChange={(e) => onChange(e.target.value)} />}
    </div>
  );
}

function Logo({ charter, logo, onRemove, onChange }: Draft & { onRemove: () => void; onChange: (next: Partial<Charter>) => void }) {
  // L'image arrive par `KnownPictures` : la charte la garde elle-même, et non son empreinte.
  const choice = usePictureChoice('Logo de la charte', () => undefined);
  return (
    <section aria-labelledby="charter-logo">
      <h2 id="charter-logo">Logo</h2>
      {choice.field}
      {choice.problem && <p className="banner banner-warning small" role="alert">{choice.problem}</p>}
      <div className="charter-logo">
        {logo && <img src={`data:${logo.mime};base64,${logo.data}`} alt={charter.logoAlt || 'Logo'} />}
        <Button size="sm" onClick={choice.pick} data-testid="charter-logo-pick">{logo ? 'Changer le logo' : 'Choisir un logo'}</Button>
        {logo && <Button size="sm" variant="ghost" onClick={onRemove}>Retirer le logo</Button>}
        {!logo && <span className="muted small">Image PNG ou JPEG</span>}
      </div>
      {logo && (
        <div className="charter-fonts">
          <FormField label="Place dans une page" htmlFor="charter-logo-in">
            <select id="charter-logo-in" value={charter.logoIn} onChange={(e) => onChange({ logoIn: e.target.value as Charter['logoIn'] })}>
              <option value="header">En haut, à gauche</option>
              <option value="footer">En bas, à gauche</option>
            </select>
          </FormField>
          <FormField label="Description du logo" htmlFor="charter-logo-alt">
            <input id="charter-logo-alt" value={charter.logoAlt} maxLength={CHARTER_LIMITS.logoAlt} placeholder="Pour qui ne le voit pas" onChange={(e) => onChange({ logoAlt: e.target.value })} />
          </FormField>
        </div>
      )}
    </section>
  );
}

function Zone({ kind, charter, onChange }: { kind: 'header' | 'footer'; charter: Charter; onChange: (next: Partial<Charter>) => void }) {
  const name = kind === 'header' ? 'En-tête' : 'Pied de page';
  const zone = charter[kind];
  const [last, setLast] = useState<Place>('right');
  const set = (place: Place, text: string) => onChange({ [kind]: { ...zone, [place]: text } });
  return (
    <section aria-labelledby={`charter-${kind}`}>
      <div className="charter-zone-head">
        <h2 id={`charter-${kind}`}>{name}</h2>
        <MenuButton size="sm" label="Ajouter…" ariaLabel={`Ajouter dans ${kind === 'header' ? 'l’en-tête' : 'le pied de page'}`} entries={FILLED.map(([label, text]) => {
          const next = `${zone[last]}${zone[last] && !zone[last].endsWith(' ') ? ' ' : ''}${text}`;
          return { key: label, label, onSelect: () => set(last, next), ...(next.length > CHARTER_LIMITS.text ? { disabled: 'Cette place est pleine.' } : {}) };
        })} />
      </div>
      <div className="charter-zone">
        {PLACES.map(([place, label]) => (
          <FormField key={place} label={label} htmlFor={`charter-${kind}-${place}`}>
            <input id={`charter-${kind}-${place}`} aria-labelledby={`charter-${kind} charter-${kind}-${place}-label`} value={zone[place]} maxLength={CHARTER_LIMITS.text} onFocus={() => setLast(place)} onChange={(e) => set(place, e.target.value)} />
          </FormField>
        ))}
      </div>
    </section>
  );
}
