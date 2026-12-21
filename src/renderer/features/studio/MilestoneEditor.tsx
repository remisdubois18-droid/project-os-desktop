/**
 * Édition des jalons dans le Studio (UC-09, REV-ST-3 a, stu-T1) : éléments attendus d'une phase, prérequis d'un jalon
 * (de sortie de phase ou de clôture), dérogation permise. La décision reste humaine : les prérequis sont seulement
 * contrôlés avant elle (onglet « Phases et jalons » et panneau de clôture du projet).
 * ERG-01 : un prérequis replié tient sur une ligne (son texte, sa nature) et s'ouvre à la demande, un seul à la fois par jalon.
 */
import { useContext, useEffect, useState } from 'react';
import type { Condition, MethodDefinition, MilestoneDef, PhaseCheck, PhaseDef } from '../../../core/contracts/method';
import { toBuilder } from '../../../core/studio/condition-builder';
import {
  CHECK_KIND_LABELS,
  changeCheckKind,
  checkFields,
  checkStates,
  conditionToList,
  hasRealCategoryField,
  listToCondition,
  milestoneIsEmpty,
  newCheck,
  type CheckKind,
} from '../../../core/studio/milestone-editing';
import { methodElementIds, newMethodElementId } from '../../../core/studio/ids';
import { Button } from '../../components/ui';
import { ConditionsEditor } from './ConditionsEditor';
import { fid } from './paths';
import { RevealContext, revealedIndex } from './reveal-context';

const KINDS: CheckKind[] = ['all_items', 'min_items', 'project'];

/** Éléments attendus d'une phase : types d'éléments proposés et suivis dans la phase. */
export function DeliverableTypesEditor({ def, phase, index, onChange }: { def: MethodDefinition; phase: PhaseDef; index: number; onChange: (keys: string[]) => void }) {
  const selected = phase.deliverableTypes ?? [];
  const unknown = selected.filter((k) => !def.objectTypes.some((t) => t.key === k));
  return (
    <fieldset className="studio-radios" id={fid('phases', index, 'deliverableTypes')}>
      <legend>Éléments attendus dans l’étape {index + 1} (livrables, activités)</legend>
      {def.objectTypes.length === 0 && <p className="muted small">Aucun type d’élément dans la méthode.</p>}
      {def.objectTypes.map((t) => (
        <label key={t.key} className="studio-inline-label">
          <input
            type="checkbox"
            checked={selected.includes(t.key)}
            onChange={(e) => onChange(e.target.checked ? [...selected, t.key] : selected.filter((k) => k !== t.key))}
          />{' '}
          {t.pluralLabel}
        </label>
      ))}
      {unknown.map((k) => (
        <label key={k} className="studio-inline-label">
          <input type="checkbox" checked onChange={() => onChange(selected.filter((x) => x !== k))} /> {k} (type inconnu, décochez pour le retirer)
        </label>
      ))}
    </fieldset>
  );
}

/**
 * Retire un jalon devenu vide : simple décision humaine. Un jalon qui porte encore un membre du format 2 (identifiant, description,
 * niveau…) n'est jamais retiré (SM-14, Demande L2 de SM-13).
 */
function normalized(m: MilestoneDef): MilestoneDef | undefined {
  return milestoneIsEmpty(m) ? undefined : m;
}

/** Condition proposée quand une condition obligatoire doit être remplacée (condition avancée effacée). */
function defaultCondition(def: MethodDefinition, check: PhaseCheck): Condition {
  if (check.kind === 'project') return { op: 'filled', field: def.projectFields[0]?.key ?? 'title' };
  return hasRealCategoryField(def, check.typeKeys) ? { op: 'filled', field: 'title' } : { op: 'in', field: 'category', values: ['done', 'cancelled'] };
}

function CheckEditor({
  def,
  phase,
  check,
  base,
  n,
  scopeLabel,
  onChange,
  onRemove,
  open,
  onToggle,
}: {
  /** Prérequis déplié : ses réglages sont affichés ; replié, il tient sur une ligne. */
  open: boolean;
  onToggle: () => void;
  def: MethodDefinition;
  phase: PhaseDef | null;
  check: PhaseCheck;
  base: (string | number)[];
  n: number;
  /** Jalon de rattachement, pour des noms accessibles distincts (« jalon de sortie de la phase 1 »). */
  scopeLabel: string;
  onChange: (check: PhaseCheck) => void;
  onRemove: () => void;
}) {
  const [refused, setRefused] = useState(false);
  // Le refus concerne la dernière action seulement : il disparaît dès que le prérequis change.
  useEffect(() => setRefused(false), [check]);
  const id = (...s: (string | number)[]) => fid(...base, ...s);
  const name = `prérequis ${n}, ${scopeLabel}`;
  const fields = checkFields(def, check);
  const states = checkStates(def, check);
  const conditions = check.kind === 'min_items' && !check.condition ? undefined : conditionToList(check.condition);
  const advanced = conditions !== undefined && toBuilder(conditions) === null;
  const setConditions = (list: Condition[] | undefined) => {
    const condition = listToCondition(list);
    if (!condition) {
      if (check.kind === 'min_items') {
        const { condition: _c, ...rest } = check;
        onChange(rest);
      } else if (advanced) {
        // « Remplacer par le constructeur simple » : la condition avancée est remplacée par une condition simple à modifier.
        onChange({ ...check, condition: defaultCondition(def, check) } as PhaseCheck);
      } else {
        // « Tous les éléments » et « fiche du projet » exigent une condition : la dernière ne se retire pas.
        setRefused(true);
      }
      return;
    }
    onChange({ ...check, condition } as PhaseCheck);
  };
  const messageEmpty = check.message.trim() === '';

  return (
    <fieldset className={open ? 'studio-card studio-field open' : 'studio-card studio-field'} id={id()} data-check={n} data-check-open={open ? 'true' : 'false'}>
      <legend>Prérequis {n}</legend>
      <div className="studio-card-actions">
        <span className={messageEmpty ? 'studio-field-summary small studio-expr-error' : 'studio-field-summary muted small'} data-check-summary>
          {messageEmpty ? 'Texte obligatoire' : `« ${check.message} »`} · {CHECK_KIND_LABELS[check.kind]}
        </span>
        <Button size="sm" aria-expanded={open} aria-controls={open ? id('details') : undefined} aria-label={`${open ? 'Replier' : 'Modifier'} le ${name}`} onClick={onToggle}>
          {open ? 'Replier' : 'Modifier'}
        </Button>
        <Button size="sm" variant="danger" aria-label={`Retirer le ${name}`} onClick={onRemove}>
          Retirer le prérequis
        </Button>
      </div>
      {open && (
        <div id={id('details')} className="studio-field-details">
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={id('kind')}>Nature du {name}</label>
          <select
            id={id('kind')}
            value={check.kind}
            onChange={(e) => {
              const next = changeCheckKind(check, e.target.value as CheckKind, def, phase);
              if (next) onChange(next);
            }}
          >
            {KINDS.map((k) => (
              <option key={k} value={k} disabled={k !== 'project' && def.objectTypes.length === 0}>
                {CHECK_KIND_LABELS[k]}
              </option>
            ))}
          </select>
        </div>
        {check.kind !== 'project' && phase && (
          <div className="studio-label">
            <label htmlFor={id('scope')}>Éléments comptés ({name})</label>
            <select id={id('scope')} value={check.scope} onChange={(e) => onChange({ ...check, scope: e.target.value as 'phase' | 'project' })}>
              <option value="phase">ceux de l’étape</option>
              <option value="project">tous ceux du projet</option>
            </select>
          </div>
        )}
        {check.kind === 'min_items' && (
          <div className="studio-label">
            <label htmlFor={id('min')}>Nombre minimal ({name})</label>
            <input
              id={id('min')}
              type="number"
              min={1}
              step={1}
              value={check.min}
              onChange={(e) => {
                const v = Math.floor(Number(e.target.value));
                // Saisie vide ou incomplète : la valeur précédente reste ; toujours un entier d'au moins 1.
                if (e.target.value !== '' && Number.isFinite(v)) onChange({ ...check, min: Math.max(1, v) });
              }}
            />
          </div>
        )}
        <div className="studio-label studio-grow">
          <label htmlFor={id('message')}>Texte affiché du {name}</label>
          <input
            id={id('message')}
            value={check.message}
            maxLength={500}
            aria-invalid={messageEmpty || undefined}
            aria-describedby={id('message', 'hint')}
            onChange={(e) => onChange({ ...check, message: e.target.value })}
          />
          <span className={messageEmpty ? 'hint studio-expr-error' : 'hint'} id={id('message', 'hint')}>
            {messageEmpty ? 'Texte obligatoire : écrivez ce que doit vérifier la personne qui décide.' : 'Ce que voit la personne qui décide du jalon, rempli ou non.'}
          </span>
        </div>
      </div>
      {check.kind !== 'project' && (
        <fieldset className="studio-radios" id={id('typeKeys')}>
          <legend>Types d’éléments concernés ({name})</legend>
          {def.objectTypes.map((t) => (
            <label key={t.key} className="studio-inline-label">
              <input
                type="checkbox"
                checked={check.typeKeys.includes(t.key)}
                // Au moins un type : le dernier coché ne se retire pas (le format l'exige).
                disabled={check.typeKeys.length === 1 && check.typeKeys[0] === t.key}
                onChange={(e) =>
                  onChange({ ...check, typeKeys: e.target.checked ? [...check.typeKeys, t.key] : check.typeKeys.filter((k) => k !== t.key) })
                }
              />{' '}
              {t.pluralLabel}
            </label>
          ))}
          {check.typeKeys
            .filter((k) => !def.objectTypes.some((t) => t.key === k))
            .map((k) => (
              <span key={k} className="muted small">
                {k} (type inconnu){' '}
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={`Retirer le type inconnu ${k} du ${name}`}
                  onClick={() => onChange({ ...check, typeKeys: check.typeKeys.filter((x) => x !== k) })}
                  disabled={check.typeKeys.length === 1}
                >
                  Retirer
                </Button>
              </span>
            ))}
        </fieldset>
      )}
      <p className="muted small">
        {check.kind === 'project'
          ? 'Condition sur les champs de la fiche du projet ; ses messages d’explication sont montrés quand elle n’est pas remplie.'
          : `${check.kind === 'all_items' ? 'Chaque élément concerné doit remplir la condition' : 'Seuls les éléments qui remplissent la condition comptent'} ; « Catégorie de statut » vaut l’avancement de l’élément (à faire, en cours, terminé, annulé). Les messages d’explication des conditions ne sont pas montrés : seul le texte affiché du prérequis l’est, avec les éléments en cause.`}
      </p>
      {check.kind !== 'project' && hasRealCategoryField(def, check.typeKeys) && (
        <p className="small studio-expr-warning">
          Un type concerné a un champ nommé « category » : il remplace « Catégorie de statut » quand il est renseigné. Préférez une condition sur le statut.
        </p>
      )}
      {conditions === undefined ? (
        <p className="muted small">
          Sans condition : tout élément concerné compte.{' '}
          <Button size="sm" onClick={() => onChange({ ...check, condition: defaultCondition(def, check) } as PhaseCheck)}>
            Ajouter une condition
          </Button>
        </p>
      ) : (
        <ConditionsEditor conditions={conditions} fields={fields} states={states} idBase={[...base, 'condition']} onChange={setConditions} />
      )}
      <p className="small studio-expr-error" role="status">
        {refused ? 'Ce prérequis exige au moins une condition : choisissez la nature « un nombre minimal d’éléments » pour n’en avoir aucune, ou retirez le prérequis.' : ''}
      </p>
        </div>
      )}
    </fieldset>
  );
}

/**
 * Jalon de sortie d'une phase (`phase` donnée) ou de clôture du projet (`phase` null). `base` : chemin du jalon dans la
 * définition (`['phases', i, 'exit']` ou `['closure']`), pour les identifiants des contrôles.
 */
export function MilestoneEditor({
  def,
  milestone,
  phase,
  base,
  title,
  onChange,
  exceptionAllowed = true,
  withIds = false,
}: {
  def: MethodDefinition;
  milestone: MilestoneDef | undefined;
  phase: PhaseDef | null;
  base: (string | number)[];
  title: string;
  onChange: (milestone: MilestoneDef | undefined) => void;
  /** Faux : le réglage « Exception justifiée permise » n'est pas proposé (point « pour information »). */
  exceptionAllowed?: boolean;
  /** Vrai : un prérequis neuf reçoit un identifiant (point d'étape, ou brouillon déjà au format 2). */
  withIds?: boolean;
}) {
  const m: MilestoneDef = milestone ?? { checks: [] };
  const scope = title.toLowerCase();
  const set = (next: MilestoneDef) => onChange(normalized(next));
  // Un seul prérequis déplié à la fois dans ce jalon ; un problème ou un lien qui y mène le déplie (demande de l'éditeur).
  const [openCheck, setOpenCheck] = useState<number | null>(null);
  const reveal = useContext(RevealContext);
  const [revealed, setRevealed] = useState(0);
  if (reveal && reveal.n !== revealed) {
    setRevealed(reveal.n);
    const wanted = revealedIndex(reveal, [...base, 'checks']);
    if (wanted !== null) setOpenCheck(wanted);
  }
  const add = (kind: CheckKind) => {
    const check = newCheck(kind, def, phase);
    // Le prérequis neuf s'ouvre : on vient de l'ajouter pour le régler.
    if (check) setOpenCheck(m.checks.length);
    // Identifiant neuf seulement là où la méthode est déjà au format 2 (point d'étape, ou brouillon au format 2).
    if (check) set({ ...m, checks: [...m.checks, withIds ? (Object.assign({}, check, { id: newMethodElementId('check', methodElementIds(def)) }) as PhaseCheck) : check] });
  };
  return (
    <section className="studio-milestone" id={fid(...base)} aria-label={title}>
      <div className="studio-subtitle">{title}</div>
      <p className="muted small">
        {base.includes('points')
          ? `Les prérequis du point sont contrôlés avant sa décision ; la décision reste celle d’une personne (validé, avec réserves, refusé${exceptionAllowed && m.derogable ? ', ou passage par exception justifiée' : ''}).${exceptionAllowed ? '' : ' Un point pour information n’arrête rien : ses prérequis sont seulement montrés.'}`
          : phase
          ? `Les prérequis sont contrôlés automatiquement avant la décision de jalon ; la décision reste celle d’une personne (validé, avec réserves, refusé${m.derogable ? ', ou passage par exception justifiée' : ''}). Sans prérequis, le jalon se franchit par simple décision.`
          : `Les prérequis sont contrôlés avant la clôture du projet, qui reste décidée par une personne (bilan obligatoire${m.derogable ? ', clôture par exception justifiée possible' : ''}). Sans prérequis, la clôture est une simple décision.`}
      </p>
      <div className="studio-grid">
        <div className="studio-label">
          <label htmlFor={fid(...base, 'label')}>Libellé ({scope})</label>
          <input
            id={fid(...base, 'label')}
            value={m.label ?? ''}
            maxLength={120}
            placeholder="Facultatif"
            onChange={(e) => {
              const { label: _l, ...rest } = m;
              // Un libellé fait d'espaces n'est pas un libellé : il est retiré.
              set(e.target.value.trim() ? { ...rest, label: e.target.value } : rest);
            }}
          />
          {!phase && <span className="hint">Affiché dans la consultation de la méthode.</span>}
        </div>
        {exceptionAllowed && (
          <label className="studio-inline-label studio-check" htmlFor={fid(...base, 'derogable')}>
            <input
              id={fid(...base, 'derogable')}
              type="checkbox"
              checked={!!m.derogable}
              onChange={(e) => {
                const { derogable: _d, ...rest } = m;
                set(e.target.checked ? { ...rest, derogable: true } : rest);
              }}
            />{' '}
            Exception justifiée permise ({scope}) quand des prérequis ne sont pas remplis (motif obligatoire, tracé)
          </label>
        )}
      </div>
      {m.checks.length === 0 && <p className="muted">Aucun prérequis.</p>}
      {m.checks.map((c, j) => (
        <CheckEditor
          key={j}
          def={def}
          phase={phase}
          check={c}
          base={[...base, 'checks', j]}
          n={j + 1}
          scopeLabel={scope}
          open={openCheck === j}
          onToggle={() => setOpenCheck(openCheck === j ? null : j)}
          onChange={(next) => set({ ...m, checks: m.checks.map((x, k) => (k === j ? next : x)) })}
          onRemove={() => {
            // Le prérequis déplié reste celui qu'on réglait, même si un autre, placé avant, est retiré.
            setOpenCheck(openCheck === null || openCheck === j ? null : openCheck > j ? openCheck - 1 : openCheck);
            set({ ...m, checks: m.checks.filter((_, k) => k !== j) });
          }}
        />
      ))}
      <div className="studio-card-actions" role="group" aria-label={`Ajouter un prérequis (${scope})`}>
        <Button size="sm" disabled={def.objectTypes.length === 0} onClick={() => add('all_items')}>
          + Tous les éléments…
        </Button>
        <Button size="sm" disabled={def.objectTypes.length === 0} onClick={() => add('min_items')}>
          + Au moins N éléments…
        </Button>
        <Button size="sm" onClick={() => add('project')}>
          + Fiche du projet…
        </Button>
      </div>
    </section>
  );
}
