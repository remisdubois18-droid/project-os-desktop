/** Où l'équipe échange : un dossier partagé, choisi puis essayé, ou l'adresse d'un petit serveur (D-541), essayée par le geste lui-même. */
import { useId, useRef, useState } from 'react';
import type { TeamExchangeView } from '../../../core/contracts/api/team';
import { call } from '../../api/client';
import { Button, ErrorBanner, FormField } from '../../components/ui';
import { Sign } from '../../components/icons';
import type { Runner } from '../../components/use-runner';
import { placeRefusal } from './team-texts';

export type PlaceKind = NonNullable<TeamExchangeView['place']>['kind'];
/** Ce que les gestes de l'équipe attendent : l'un ou l'autre. `restart` : dossier vide, où l'équipe perdue peut repartir ; à confirmer (`restartQuestion`). */
export type PlaceChoice = { folderPath: string; restart?: true } | { serverAddress: string };

const KINDS: readonly { kind: PlaceKind; label: string; detail: string }[] = [
  { kind: 'folder', label: 'Un dossier partagé', detail: 'rien à installer' },
  { kind: 'server', label: 'Un petit serveur', detail: 'installé par la personne qui gère vos ordinateurs' },
];
const HINTS = {
  folder: {
    create: 'Choisissez un dossier vide, que toute l’équipe peut ouvrir et modifier. Personne d’autre ne peut lire ce qui y passe.',
    join: 'C’est le dossier indiqué par la personne qui vous a invité.',
    back: 'C’est le dossier où l’équipe échange. Sa place est écrite sur la feuille ; si elle a changé, demandez-la à un collègue.',
    move: 'Si le dossier a changé d’emplacement, déplacez-le d’abord en entier. Choisissez-le ensuite ici. S’il est perdu, un administrateur choisit un dossier vide.',
  },
  server: {
    create: 'Collez l’adresse entière, avec son code. Le serveur l’affiche à la fin de son installation.',
    join: 'C’est l’adresse donnée par la personne qui vous a invité.',
    back: 'Un collègue peut la copier en bas de sa page « Équipe », puis vous l’envoyer.',
    move: 'Un administrateur passe le premier, avec l’adresse et son code. Les autres collent ensuite l’adresse sans le code.',
  },
} as const;
/** Quand l'équipe échange déjà par un serveur : elle est d'abord copiée dans le dossier (`exporter`), ou le serveur a changé d'adresse. */
const FROM_SERVER = {
  folder: 'La personne qui gère le serveur copie d’abord l’équipe dans ce dossier. Choisissez-le ensuite ici. Si le serveur est perdu, un administrateur choisit un dossier vide.',
  server: 'Collez la nouvelle adresse. Si le serveur est neuf, un administrateur passe le premier, avec l’adresse et son code.',
} as const;
type Purpose = keyof (typeof HINTS)['folder'];
/** Ce qui manque encore, quand tout le reste est rempli. */
export const placeMissing = (kind: PlaceKind): string => (kind === 'folder' ? 'Choisissez le dossier de l’équipe pour continuer.' : 'Collez l’adresse du serveur pour continuer.');

function FolderChoice({ purpose, hint, folder, onChange, runner }: { purpose: Purpose; hint: string; folder: string | null; onChange: (place: PlaceChoice | null) => void; runner: Runner }) {
  const [refusal, setRefusal] = useState<string | null>(null);
  const [checking, setChecking] = useState(false);
  const choose = () =>
    runner.run(async () => {
      let chosen: string | null;
      try {
        chosen = await call('shell.chooseDirectory', { title: 'Dossier partagé de l’équipe', purpose: 'teamFolder' });
      } catch (e) {
        // Refusé avant même d'être rendu (trop large) : sous le bouton, et le choix d'avant ne reste pas coché.
        onChange(null);
        setRefusal((e as Error).message);
        return;
      }
      if (chosen === null) return;
      onChange(null);
      setRefusal(null);
      setChecking(true);
      const check = await call('team.checkPlace', { folderPath: chosen }).finally(() => setChecking(false));
      const reason = placeRefusal(check, purpose);
      if (reason === null) onChange({ folderPath: chosen, ...(check.canRestart === true && purpose === 'move' ? { restart: true } : {}) });
      else setRefusal(`${chosen} : ${reason}`);
    });
  return (
    <div className="form-field">
      <div className="team-place">
        {folder !== null && (
          <span className="team-path" data-testid="team-place">
            <Sign kind="yes" /> {folder}
          </span>
        )}
        <Button aria-disabled={runner.busy} onClick={() => void choose()}>
          {folder === null ? 'Choisir le dossier…' : 'Changer…'}
        </Button>
      </div>
      <div className="hint" role="status">
        {checking ? 'Vérification du dossier…' : ''}
      </div>
      <div className="hint">{hint}</div>
      {refusal !== null && <ErrorBanner error={{ message: refusal }} />}
    </div>
  );
}

export function PlaceField({ purpose, now = 'folder', place, onChange, onKind, runner }: { purpose: Purpose; now?: PlaceKind; place: PlaceChoice | null; onChange: (place: PlaceChoice | null) => void; onKind?: (kind: PlaceKind) => void; runner: Runner }) {
  const id = useId();
  const [kind, setKind] = useState<PlaceKind>(now);
  /** Choix fait de l'autre côté : il revient si la personne change d'avis. */
  const kept = useRef<Partial<Record<PlaceKind, PlaceChoice | null>>>({});
  const hint = purpose === 'move' && now === 'server' ? FROM_SERVER[kind] : HINTS[kind][purpose];
  return (
    <>
      <fieldset className="team-place-kinds" disabled={runner.busy}>
        <legend>Où l’équipe échange</legend>
        {KINDS.map((k) => (
          <label key={k.kind} className="checkbox">
            <input
              type="radio"
              name={`${id}-kind`}
              checked={kind === k.kind}
              onChange={() => {
                kept.current[kind] = place;
                setKind(k.kind);
                onKind?.(k.kind);
                onChange(kept.current[k.kind] ?? null);
                runner.setError(null);
              }}
            />
            {k.label} <span className="muted small">({k.detail})</span>
          </label>
        ))}
      </fieldset>
      {kind === 'folder' ? (
        <FolderChoice purpose={purpose} hint={hint} folder={place !== null && 'folderPath' in place ? place.folderPath : null} onChange={onChange} runner={runner} />
      ) : (
        <FormField label="Adresse du serveur" htmlFor={`${id}-address`} required hint={hint}>
          {/* Avec son code, l'adresse ouvre une équipe : comme le code d'invitation, elle n'est jamais mise à l'abri au verrouillage. */}
          <input
            id={`${id}-address`}
            data-typing-ignored
            value={place !== null && 'serverAddress' in place ? place.serverAddress : ''}
            maxLength={1000}
            autoComplete="off"
            spellCheck={false}
            placeholder="https://…"
            onChange={(e) => onChange(e.target.value.trim() === '' ? null : { serverAddress: e.target.value.trim() })}
          />
        </FormField>
      )}
    </>
  );
}
