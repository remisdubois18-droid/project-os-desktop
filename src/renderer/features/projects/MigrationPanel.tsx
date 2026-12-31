/**
 * Version de méthode du projet et migration (UC-14) : impacts présentés avant toute modification,
 * correspondances d'états, pertes de valeurs à confirmer, retour arrière tant que rien n'a changé.
 * Changement de méthode vers une copie (stu-T4, REV-ST-1) : les copies qui descendent de la méthode du projet (filiation
 * `derivedFromKey`) sont proposées comme les autres versions ; jamais le retour vers un ancêtre. La disposition personnelle
 * du tableau de bord (rangée par clé de méthode) est reprise pour la copie si aucun projet ne l'utilise encore (stu-T4-c).
 */
import { formatDayOf } from '../../components/dates';
import { projectSheetFields } from '../../../core/vat';
import { METHOD_VERSION_ANCHOR } from '../../components/anchor-focus';
import { WordHelp } from '../../components/word-help';
import { useEffect, useMemo, useState } from 'react';
import type { FieldValue, LeftBehindDecision, LeftBehindItem, LeftBehindRecord, MethodVersionSummary, MigrationPlan, MigrationStop, Project } from '../../../core/contracts/entities';
import { diffMethods } from '../../../core/domain/method-diff';
import { CHANGES, changeLines, limitNote, summaryLine } from '../../../core/studio/diff';
import { brokenTemplates, stopWords } from '../../../core/studio/method-projects';
import { joinReasons } from '../../../core/domain/text';
import { findState, findWorkflow, TRAIT_LABELS } from '../../../core/domain/method-model';
import { displayValue, itemNames, type ItemNames } from '../../../core/domain/fields';
import type { MethodDefinition } from '../../../core/contracts/method';
import { compareSemver } from '../../../core/domain/semver';
import { isLibraryKey } from '../../../core/studio/library';
import { ApiError, call, toApiError } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { useLockGuard } from '../../components/leave-guard';
import { QueryView } from '../../components/query-state';
import { Badge, Button, ErrorBanner, FormField, Modal, Spinner, formatDateTime } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';
import { usePrefs } from '../../shell/menu/usePreferences';
import { CARRY_FAILED, carryDashboard, dashboardToCarry } from './dashboard-carry';
import { ProjectsCompare } from './ProjectsCompare';
import { askConfirm } from '../../components/confirm-dialog';
import { ownerNote, ownsProject } from '../../../core/domain/project-writable';
import { isLinkField } from '../../../core/domain/link-fields';

const CHANGE_LABELS: Record<MigrationPlan['fields'][number]['change'], string> = {
  added: 'Nouveau champ',
  removed: 'Champ supprimé',
  type_changed: 'Type modifié',
  options_removed: 'Options retirées',
  became_required: 'Devient obligatoire',
  became_computed: 'Devient calculé',
  formula_changed: 'Formule modifiée',
};

/** Mots des deux choix d'un élément resté derrière le projet (D-145) : aucun choix par défaut, aucun automatisme. */
export const LEFT_BEHIND_WORDS = {
  complete: 'À compléter',
  notApplicable: (version: string) => `Non applicable : projet géré sous la version ${version}`,
};

/** Paramètre `resolutions` : seulement les choix qui portent sur un élément de la liste du plan. */
export function resolutionsOf(choices: Readonly<Record<string, LeftBehindDecision>>, items: readonly LeftBehindItem[]): Record<string, LeftBehindDecision> {
  return Object.fromEntries(items.flatMap((i) => (choices[i.key] ? [[i.key, choices[i.key]!] as const] : [])));
}

/** Une décision enregistrée, en mots : « Non applicable : projet géré sous la version 1.0.0 — validé par Marie le 11/11/2026 ». */
export function recordWords(r: Pick<LeftBehindRecord, 'decision' | 'version' | 'decidedBy' | 'decidedAt'>): string {
  const when = formatDayOf(r.decidedAt);
  return r.decision === 'not_applicable' ? `${LEFT_BEHIND_WORDS.notApplicable(r.version)} — validé par ${r.decidedBy} le ${when}` : `${LEFT_BEHIND_WORDS.complete} — décidé par ${r.decidedBy} le ${when}`;
}

/**
 * Une valeur retirée, en mots de l'ancienne version (STU-04, V-21) : « A-3 — Priorité : Haute ». Le type de l'élément se lit dans le
 * préfixe de sa référence (« A-3 »). La valeur en mots vient du plan (`shown`) ; une réponse d'une version plus ancienne ne l'a pas : l'ancienne
 * version la traduit ; pas (encore) lue, la valeur reste telle quelle.
 */
export function lossWords(loss: MigrationPlan['dataLoss'][number], before: MethodDefinition | null, planFields: MigrationPlan['fields'], names?: ItemNames): string {
  const type = loss.itemId === null ? undefined : before?.objectTypes.find((t) => t.refPrefix === loss.ref.slice(0, loss.ref.lastIndexOf('-')));
  const raw = Array.isArray(loss.value) ? loss.value.join(', ') : String(loss.value);
  if (loss.field === 'state' && loss.itemId !== null) return `${loss.ref} — Statut : ${loss.shown || (before && type && findState(findWorkflow(before, type.key), raw)?.label) || raw}`;
  if (loss.field === 'phase' && loss.itemId !== null) return `${loss.ref} — Étape : ${loss.shown ?? before?.phases.find((x) => x.key === raw)?.label ?? raw}`;
  const def = (loss.itemId === null ? before && projectSheetFields(before) : type?.fields)?.find((f) => f.key === loss.field);
  const planned = planFields.find((f) => f.fieldKey === loss.field && (loss.itemId === null ? f.typeKey === null : !type || f.typeKey === type.key));
  return `${loss.ref} — ${def?.label ?? planned?.label ?? loss.field} : ${def && isLinkField(def) && names ? displayValue(def, loss.value as FieldValue, names) : (loss.shown ?? (def ? displayValue(def, loss.value as FieldValue, names) : raw))}`;
}

/** Message du retour arrière ; une personne retirée de la liste depuis y revient, et c'est dit avant d'accepter. */
export function revertMessage(what: string, peopleBack: readonly string[] = []): string {
  const names = peopleBack.map((n) => `« ${n} »`).join(', ');
  const people = peopleBack.length === 0 ? '' : peopleBack.length === 1 ? ` ${names} n’est plus dans la liste des personnes : cette personne y reviendra.` : ` Ces personnes ne sont plus dans la liste et y reviendront : ${names}.`;
  return `Revenir ${what} ? Les éléments reprendront leurs valeurs d’avant ce changement.${people}`;
}

/** Clés qui descendent de `key` par copies successives, d'après la filiation des méthodes de l'espace. */
export function descendantKeys(methods: readonly MethodVersionSummary[], key: string): Set<string> {
  const parent = new Map<string, string>();
  for (const m of methods) if (m.derivedFromKey) parent.set(m.key, m.derivedFromKey);
  const out = new Set<string>();
  for (const k of parent.keys()) {
    const seen = new Set<string>();
    for (let p = parent.get(k); p && !seen.has(p); p = parent.get(p)) {
      if (p === key) {
        out.add(k);
        break;
      }
      seen.add(p);
    }
  }
  return out;
}

/** Méthode cible d'une migration : même clé (nouvelle version) ou copie descendante. */
interface Target {
  key: string;
  version: string;
  name: string;
  /** D-1091 : changement de version que ce passage défait, en gardant le travail fait depuis. */
  back?: string;
}

/** Ce qui empêche (encore) de migrer : calculé avant toute écriture, donc pas un échec (W4-5, demande W3-2-D2). */
export function MigrationBlocking({ blocking }: { blocking: string[] }) {
  // Éléments à trancher : situation normale d’une première ouverture, dite comme une information.
  const aFaire = blocking.filter((b) => A_TRANCHER.test(b));
  const impossibles = blocking.filter((b) => !A_TRANCHER.test(b));
  const liste = (lignes: string[]) => (
    <ul className="reasons">
      {lignes.map((b, i) => (
        <li key={i}>{b}</li>
      ))}
    </ul>
  );
  return (
    <>
      {impossibles.length > 0 && (
        <>
          <p className="banner banner-warning" role="note">
            <strong>Changement impossible en l’état :</strong>
          </p>
          {liste(impossibles)}
        </>
      )}
      {aFaire.length > 0 && (
        <>
          <p className="banner banner-info" role="note">
            <strong>Avant de changer de version, il reste à faire :</strong>
          </p>
          {liste(aFaire)}
        </>
      )}
    </>
  );
}

/** Automatismes et tableaux du projet que la nouvelle version arrête (D-603, D-606) : dits avant d'accepter, jamais bloquants. */
export function MigrationStops({ stops }: { stops: readonly MigrationStop[] }) {
  if (stops.length === 0) return null;
  return (
    <section data-migration="arrets" aria-labelledby="migration-stops-title">
      <h3 id="migration-stops-title">Ce qui ne servira plus</h3>
      <p className="small muted">Rien n’est supprimé : vous pourrez les corriger ou les retirer après le changement.</p>
      <ul className="reasons">
        {stops.map((s, i) => (
          <li key={i} data-stop={s.kind}>
            {stopWords(s)}
          </li>
        ))}
      </ul>
    </section>
  );
}

/**
 * Ce que le retour à la version d'avant rend (D-1091), et les choix qu'il laisse de côté parce que celui dont ils dépendent a changé (D-1424) :
 * les premières lignes, puis le reste replié.
 */
export function GivenBackLines({ lines, aside = false }: { lines: NonNullable<MigrationPlan['leftAside']>; aside?: boolean }) {
  if (lines.length === 0) return null;
  const row = (l: (typeof lines)[number], i: number) => (
    <li key={i}>
      {l.ref} — {l.label} : {l.shown}
      {l.why ? `. ${l.why}` : ''}
    </li>
  );
  const id = aside ? 'migration-aside-title' : 'migration-given-title';
  return (
    <section data-migration={aside ? 'de-cote' : 'rendu'} aria-labelledby={id}>
      <h3 id={id}>
        {aside ? 'Choix laissés de côté' : 'Ce qui est rendu'} ({lines.length})
      </h3>
      {aside && <p className="muted small">Ils ne vont plus avec un choix fait depuis. Ils restent lisibles dans l’historique.</p>}
      <ul className="reasons">{lines.slice(0, 8).map(row)}</ul>
      {lines.length > 8 && (
        <details>
          <summary>Voir la suite ({lines.length - 8})</summary>
          <ul className="reasons">{lines.slice(8).map(row)}</ul>
        </details>
      )}
    </section>
  );
}

/** Raison « à trancher » du plan (`src/core/domain/migration.ts`) : des éléments restés derrière, pas une impossibilité. */
const A_TRANCHER = /à trancher avant de changer de version/;

function MigrationDialog({ project, target, targetInUse, onClose }: { project: Project; target: Target; targetInUse: boolean; onClose: () => void }) {
  const toast = useToast();
  const prefs = usePrefs();
  const toVersion = target.version;
  const switching = target.key !== project.methodKey;
  // Disposition personnelle du tableau de bord : reprise seulement si aucun projet de l'espace n'utilise encore la copie (la portée vaut
  // pour tous les projets d'une méthode : elle changerait leur tableau de bord).
  const layoutToCarry = switching && !targetInUse && !target.back ? dashboardToCarry(prefs, project.methodKey, target.key) : null;
  const keyParam = { ...(switching && { toKey: target.key }), ...(target.back && { back: target.back }) };
  const goal = switching ? `« ${target.name} » v${toVersion}` : `la version ${toVersion}`;
  // Éléments nouveaux restés derrière le projet (D-145) : un choix pour chacun ; le plan relit le blocage à chaque choix.
  const [choices, setChoices] = useState<Record<string, LeftBehindDecision>>({});
  const plan = useQuery(
    () => call('projects.migrationPlan', { id: project.id, toVersion, ...keyParam, ...(Object.keys(choices).length > 0 ? { resolutions: choices } : {}) }),
    [project.id, project.rev, toVersion, target.key, target.back, JSON.stringify(choices)],
  );
  // Ce qui change entre les deux versions (SM-16, ARB-R-14) : calcul pur sur deux définitions déjà lisibles ; une lecture qui échoue ne bloque rien.
  const changes = useQuery(
    async () => {
      const [before, after] = await Promise.all([call('methods.get', { key: project.methodKey, version: project.methodVersion }), call('methods.get', { key: target.key, version: toVersion })]);
      return { before: before.definition, diff: diffMethods(before.definition, after.definition) };
    },
    [project.methodKey, project.methodVersion, target.key, toVersion],
    exceptProjectContent,
  );
  // Un lien retiré se dit par l'élément qu'il désignait.
  const names = useQuery(() => call('items.list', { projectId: project.id }).then(itemNames), [project.id]);
  // Impact documentaire (demande D-3) : modèles publiés dont une correspondance casse dans la version cible. Après un
  // changement de méthode, les modèles de l'ancienne méthode ne servent plus à ce projet (limite, demande STU-5 b à SD).
  const documents = useQuery(
    () => (switching ? Promise.resolve([]) : call('documents.checkMethodVersion', { methodKey: project.methodKey, version: toVersion }).then(brokenTemplates)),
    [project.methodKey, toVersion, switching],
    exceptProjectContent,
  );
  const [mappings, setMappings] = useState<Record<string, Record<string, string>>>({});
  // Verrouillage de l'espace (FDP-04) : un choix par statut et par élément, listes redessinées à chaque choix.
  const chosen = Object.keys(mappings).length > 0 || Object.keys(choices).length > 0;
  useLockGuard(chosen, 'refuse');
  // L'accord vaut pour les pertes montrées quand la case a été cochée : le projet peut changer pendant l'examen, et la liste avec lui.
  const [accepted, setAccepted] = useState<string | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);
  const p = plan.data;
  const losses = JSON.stringify(p?.dataLoss ?? []);
  const acceptLoss = accepted === losses;
  const effective = useMemo(() => {
    const m: Record<string, Record<string, string>> = {};
    for (const sm of p?.stateMappings ?? []) m[sm.typeKey] = { ...(m[sm.typeKey] ?? {}), [sm.fromState]: mappings[sm.typeKey]?.[sm.fromState] ?? sm.suggested };
    return m;
  }, [p, mappings]);
  const typeLabel = (key: string | null) => (key === null ? 'Fiche projet' : p?.types.find((t) => t.typeKey === key)?.label ?? key);
  /** STU-04 : un statut qui disparaît sans choix fait attendre la migration. */
  const unchosen = (p?.stateMappings ?? []).some((sm) => !effective[sm.typeKey]?.[sm.fromState]);

  const migrate = async () => {
    setBusy(true);
    setError(null);
    try {
      await call('projects.migrate', { id: project.id, rev: project.rev, toVersion, ...keyParam, stateMappings: effective, acceptDataLoss: acceptLoss, ...(p?.leftBehind?.length ? { resolutions: resolutionsOf(choices, p.leftBehind) } : {}) });
      toast.success(switching ? `Projet passé à « ${target.name} » v${toVersion}` : `Projet passé à la version ${toVersion}`);
      if (layoutToCarry && prefs) {
        await carryDashboard(prefs, layoutToCarry, target.key).catch((e: Error) => toast.error(CARRY_FAILED.title, [CARRY_FAILED.detail, e.message]));
      }
      onClose();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <Modal
      title={target.back ? `Retour à ${goal}` : switching ? `Changement de méthode vers « ${target.name} » v${toVersion}` : `Passage à la version ${toVersion}`}
      onClose={onClose}
      unsaved={chosen && !busy}
      wide
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          <Button variant="primary" disabled={busy || !p || plan.loading || plan.failed || p.blocking.length > 0 || unchosen || (p.dataLoss.length > 0 && !acceptLoss)} onClick={() => void migrate()}>
            {target.back ? 'Revenir' : 'Passer'} à {goal}
          </Button>
        </>
      }
    >
      {plan.loading && !p && <Spinner />}
      <ErrorBanner error={plan.error ?? error} />
      {p && (
        <div className="migration-plan">
          <p>
            {target.back ? (
              <>
                Le projet revient à {goal} et garde le travail fait depuis ({plural(p.itemCount, 'élément', 'éléments')}). Ce que le changement de version avait
                retiré est rendu, là où personne n’y a touché.
              </>
            ) : switching ? (
              <>
                Le projet change de méthode : de la version <strong>{p.fromVersion}</strong> de sa méthode actuelle à la version{' '}
                <strong>{p.toVersion}</strong> de « {target.name} », une copie de sa méthode ({plural(p.itemCount, 'élément', 'éléments')}).
              </>
            ) : (
              <>
                Le projet passe de la version <strong>{p.fromVersion}</strong> à la version <strong>{p.toVersion}</strong> ({plural(p.itemCount, 'élément', 'éléments')}).
              </>
            )}{' '}
            Rien n’est modifié tant que vous ne confirmez pas. L’état d’avant est gardé : vous pourrez revenir à la version {p.fromVersion}, même après avoir travaillé.
          </p>
          {switching && (
            <p className="banner banner-warning" role="note" data-migration="modeles">
              Les modèles de documents de la méthode actuelle ne pourront plus servir à ce projet après le changement (les documents
              déjà générés ne changent pas). Les éléments du projet, leurs valeurs et leur historique sont gardés.
            </p>
          )}
          {layoutToCarry && (
            <p className="muted" data-migration="tableau-de-bord">
              Votre disposition du tableau de bord de la méthode actuelle sera reprise pour « {target.name} » ; vos projets de la
              méthode actuelle gardent la leur. Une annulation du passage ne la retire pas.
            </p>
          )}
          <MigrationBlocking blocking={p.blocking} />
          <GivenBackLines lines={p.givenBack ?? []} />
          <GivenBackLines lines={p.leftAside ?? []} aside />
          {changes.data && (
            <section className="studio-changes" data-migration="ce-qui-change" aria-labelledby="migration-changes-title">
              <h3 id="migration-changes-title">{CHANGES.title}</h3>
              <p data-changes-summary>{summaryLine(changes.data.diff)}</p>
              {changeLines(changes.data.diff).length > 0 && (
                <details>
                  <summary>{CHANGES.detail}</summary>
                  <ul>
                    {changeLines(changes.data.diff).map((l, i) => (
                      <li key={i}>{l}</li>
                    ))}
                  </ul>
                </details>
              )}
              {limitNote(changes.data.diff) && <p className="muted small">{limitNote(changes.data.diff)}</p>}
            </section>
          )}
          {p.impacts && p.impacts.length > 0 && (
            <section data-migration="impacts" aria-labelledby="migration-impacts-title">
              <h3 id="migration-impacts-title">Ce qui change pour ce projet</h3>
              <ul>
                {p.impacts.map((line, i) => (
                  <li key={i}>{line}</li>
                ))}
              </ul>
            </section>
          )}
          {p.toVerify && p.toVerify.length > 0 && (
            <ul className="reasons" data-migration="a-verifier">
              {p.toVerify.map((line, i) => (
                <li key={i}>{line}</li>
              ))}
            </ul>
          )}
          {p.leftBehind && p.leftBehind.length > 0 && (
            <section data-migration="restes-derriere" aria-labelledby="migration-left-title">
              <h3 id="migration-left-title">Éléments nouveaux restés derrière le projet (à trancher un par un)</h3>
              <p className="small muted">
                « Non applicable » demande la validation du Responsable de projet : votre nom et la date sont gardés à l’historique du projet. Il pourra être repassé en « À compléter » ensuite, sur
                la fiche du projet, par la même personne. Un élément « À compléter » devient attendu au prochain point ; rien n’est rouvert.
              </p>
              {p.leftBehind.map((item) => (
                <fieldset key={item.key} className="migration-left-behind" data-left-behind={item.key}>
                  <legend>{item.text}</legend>
                  <label className="checkbox">
                    <input
                      type="radio"
                      name={`left-${item.key}`}
                      checked={choices[item.key] === 'complete'}
                      onChange={() => setChoices((c) => ({ ...c, [item.key]: 'complete' }))}
                    />{' '}
                    {LEFT_BEHIND_WORDS.complete}
                  </label>{' '}
                  <label className="checkbox">
                    <input
                      type="radio"
                      name={`left-${item.key}`}
                      checked={choices[item.key] === 'not_applicable'}
                      onChange={() => setChoices((c) => ({ ...c, [item.key]: 'not_applicable' }))}
                    />{' '}
                    {LEFT_BEHIND_WORDS.notApplicable(p.fromVersion)}
                  </label>
                </fieldset>
              ))}
            </section>
          )}
          <MigrationStops stops={p.stops ?? []} />
          {documents.data && documents.data.length > 0 && (
            <section data-migration="documents" aria-labelledby="migration-documents-title">
              <h3 id="migration-documents-title">Modèles de documents à revoir</h3>
              <p className="small muted">
                Ces modèles publiés utilisent des données modifiées ou supprimées dans la version {toVersion} : à revoir dans « Modèles de documents »
                avant de générer de nouveaux documents. Les documents déjà générés ne changent pas.
              </p>
              <ul className="reasons">
                {documents.data.map((t) => (
                  <li key={t.templateId}>
                    <strong>{t.templateName}</strong> (version {t.version}) :{' '}
                    {t.issues.map((i) => `${i.message}${i.suggestion ? ` (suggestion : ${i.suggestion.label})` : ''}`).join(' ; ')}
                  </li>
                ))}
              </ul>
            </section>
          )}
          <h3>Changements de configuration</h3>
          {p.fields.length === 0 && p.lostTraits.length === 0 && p.types.every((t) => t.change === 'kept') ? (
            <p className="muted">Aucun changement de type ni de champ.</p>
          ) : (
            <table aria-label="Changements de configuration" className="table">
              <thead>
                <tr>
                  <th scope="col">Type</th>
                  <th scope="col">Champ</th>
                  <th scope="col">Changement</th>
                  <th scope="col">Éléments concernés</th>
                </tr>
              </thead>
              <tbody>
                {p.types
                  .filter((t) => t.change !== 'kept')
                  .map((t) => (
                    <tr key={`t-${t.typeKey}`}>
                      <td>{t.label}</td>
                      <td>—</td>
                      <td>{t.change === 'added' ? 'Nouveau type' : 'Type supprimé'}</td>
                      <td>{t.itemCount}</td>
                    </tr>
                  ))}
                {p.lostTraits.map((t) => (
                  <tr key={`u-${t.typeKey}-${t.trait}`} data-migration="trait">
                    <td>{t.label}</td>
                    <td>—</td>
                    <td>Usage retiré : {TRAIT_LABELS[t.trait]}</td>
                    <td>{t.itemCount}</td>
                  </tr>
                ))}
                {p.fields.map((f) => (
                  <tr key={`${f.typeKey}-${f.fieldKey}-${f.change}`}>
                    <td>{typeLabel(f.typeKey)}</td>
                    <td>{f.label}</td>
                    <td>{CHANGE_LABELS[f.change]}</td>
                    <td>{f.affectedItems}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
          {p.lostTraits.some((t) => t.itemCount > 0) && (
            <p className="small muted" data-migration="traits">
              Un type perd un usage alors que des éléments l’utilisent : ces éléments et leurs données sont conservés et restent visibles dans les vues du
              projet, mais les fonctions liées à cet usage (registre, onglet ou encart dédié) ne les présentent plus comme tels. Une version ultérieure de la
              méthode peut rétablir l’usage.
            </p>
          )}
          {p.stateMappings.length > 0 && (
            <>
              <h3>Statuts qui disparaissent</h3>
              {/* V-06 : rien n'est choisi d'avance quand le sens pourrait changer ; le bouton de passage attend chaque choix. */}
              {unchosen && (
                <p className="small" role="status" data-migration="statuts-a-choisir">
                  Choisissez le nouveau statut pour chaque ligne : le changement de version attend votre choix.
                </p>
              )}
              {p.stateMappings.map((m) => (
                <FormField
                  key={`${m.typeKey}-${m.fromState}`}
                  label={`${typeLabel(m.typeKey)} — « ${m.fromLabel} » (${plural(m.itemCount, 'élément', 'éléments')}) devient :`}
                  htmlFor={`map-${m.typeKey}-${m.fromState}`}
                  required
                >
                  <select
                    id={`map-${m.typeKey}-${m.fromState}`}
                    value={effective[m.typeKey]?.[m.fromState] ?? m.suggested}
                    onChange={(e) => setMappings({ ...mappings, [m.typeKey]: { ...(mappings[m.typeKey] ?? {}), [m.fromState]: e.target.value } })}
                  >
                    {/* STU-04 : aucun statut ne s'impose → aucun présélectionné, le choix est exigé. */}
                    {!m.suggested && <option value="">Choisir…</option>}
                    {m.candidates.map((c) => (
                      <option key={c.key} value={c.key}>
                        {c.label}
                      </option>
                    ))}
                  </select>
                </FormField>
              ))}
            </>
          )}
          {p.ruleViolations.length > 0 && (
            <>
              <h3>Éléments à corriger après le changement</h3>
              <p className="muted small">Ils ne respecteront pas un contrôle bloquant de la nouvelle version : leur prochaine modification exigera une correction.</p>
              <ul className="reasons">
                {p.ruleViolations.map((v) => (
                  <li key={v.itemId}>
                    {v.ref} : {joinReasons(v.messages)}
                  </li>
                ))}
              </ul>
            </>
          )}
          {p.dataLoss.length > 0 && (
            <>
              <h3>Valeurs qui seront retirées</h3>
              <ul className="reasons">
                {p.dataLoss.map((d, i) => (
                  <li key={i}>
                    {/* STU-04, V-21 : le libellé du champ et de la valeur, jamais leur clé (« Priorité : Haute », pas « haute »). */}
                    {lossWords(d, changes.data?.before ?? null, p.fields, names.data)}
                  </li>
                ))}
              </ul>
              <label className="checkbox">
                <input type="checkbox" checked={acceptLoss} onChange={(e) => setAccepted(e.target.checked ? losses : null)} />
                J’accepte le retrait de {p.dataLoss.length > 1 ? `ces ${p.dataLoss.length} valeurs` : 'cette valeur'} (elles restent consultables dans l’historique)
              </label>
            </>
          )}
        </div>
      )}
    </Modal>
  );
}

/**
 * La copie cible sert-elle déjà un projet de l'espace, corbeille comprise ? « Utilisée par » ne compte plus la corbeille (SM-07) ; un projet
 * à la corbeille garde sa disposition du tableau de bord et la retrouve à sa restauration : la copie est donc « en service » s'il en existe un
 * (intégration de SM-07, D-160).
 */
export function targetInUseOf(methods: readonly { key: string; projectCount: number }[], trashed: readonly { methodKey: string }[], key: string): boolean {
  return methods.some((m) => m.key === key && m.projectCount > 0) || trashed.some((p) => p.methodKey === key);
}

/** Éléments tranchés aux changements de version (fiche projet). */
export function ResolvedLeftBehind({ resolutions, active: projectActive, onReopen }: { resolutions: readonly LeftBehindRecord[]; active: boolean; onReopen: (key: string) => void }) {
  const inForce = resolutions.filter((r) => r.active);
  if (resolutions.length === 0) return null;
  return (
    <section data-migration="tranches" aria-labelledby={inForce.length > 0 ? 'migration-resolved-title' : undefined} aria-label={inForce.length > 0 ? undefined : 'Décisions aux changements de version'}>
      {inForce.length > 0 && (
        <>
          <h3 id="migration-resolved-title">Éléments tranchés aux changements de version</h3>
          <ul className="migration-history">
            {inForce.map((r) => (
              <li key={r.id} data-resolved={r.key}>
                <strong>{r.label}</strong> : {recordWords(r)}
                {r.decision === 'not_applicable' && projectActive && (
                  <Button size="sm" variant="ghost" onClick={() => onReopen(r.key)}>
                    Repasser en « À compléter »
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      {resolutions.length > inForce.length && (
        <details>
          <summary>Voir toutes les décisions, les premières comprises</summary>
          <ul>
            {resolutions.map((r) => (
              <li key={r.id}>
                {r.label} : {recordWords(r)}
                {r.active ? '' : ' (plus en vigueur)'}
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}

/**
 * Une version de la méthode proposée à la migration (NOV-18 : mêmes lignes pour les versions plus récentes et, sous « Détails
 * techniques », pour les antérieures). STU-01 (demande n° 153, chantier Fichiers reçus) : une version venue d'un fichier le dit
 * avant toute migration ; signal gardé ici, dans la seule ligne commune aux deux listes.
 */
export function VersionTarget({ version: m, newer, onExamine }: { version: MethodVersionSummary; newer: boolean; onExamine: () => void }) {
  return (
    <li>
      Version {m.version} {newer ? <Badge tone="info">plus récente</Badge> : <Badge>antérieure</Badge>}
      {/* STU-01 : une version venue d'un fichier le dit avant toute migration (son contenu n'a pas été écrit dans cet espace). */}
      {m.origin === 'imported' && !isLibraryKey(m.key) && (
        <Badge tone="warning" title="Cette version a été importée depuis un fichier de méthode : vérifiez d’où il vient avant de changer de version.">
          importée d’un fichier
        </Badge>
      )}
      <Button size="sm" onClick={onExamine}>
        Examiner le passage à la version {m.version}
      </Button>
    </li>
  );
}

export function MigrationPanel({ project, methodName, onAttention }: { project: Project; methodName: string; /** Mots à montrer quand l'encart est replié ; `null` : rien à faire (D-1188). */ onAttention?: ((words: string | null) => void) | undefined }) {
  const toast = useToast();
  const concerns = (n: { projectId: string | null; entityKind: string }[]) => n.some((x) => x.projectId === project.id || x.entityKind === 'method');
  // Brouillons compris : une copie faite depuis un brouillon garde sa filiation (même règle que le noyau, `ancestorsOf`).
  const versions = useQuery(() => call('methods.list', { includeDrafts: true }), [], (n) => n.some((x) => x.entityKind === 'method'));
  const migrations = useQuery(() => call('projects.migrations', { id: project.id }), [project.id], concerns);
  const trashed = useQuery(() => call('projects.list', { deleted: 'only' }), [], (n) => n.some((x) => x.entityKind === 'project'));
  const resolutions = useQuery(() => call('projects.resolutions', { id: project.id }), [project.id, project.rev], concerns);
  const [target, setTarget] = useState<Target | null>(null);
  const [comparing, setComparing] = useState(false);
  const [error, setError] = useState<ApiError | null>(null);
  const others = (versions.data ?? [])
    .filter((m) => m.key === project.methodKey && m.status === 'published' && m.version !== project.methodVersion)
    .sort((a, b) => compareSemver(b.version, a.version));
  const newer = others.filter((m) => compareSemver(m.version, project.methodVersion) > 0);
  const older = others.filter((m) => compareSemver(m.version, project.methodVersion) < 0);
  // Copies descendantes (stu-T4) : la version publiée la plus récente de chacune qui porte elle-même la filiation (une version
  // importée sous la clé d'une copie n'en a pas : jamais proposée, comme au noyau).
  const descendants = descendantKeys(versions.data ?? [], project.methodKey);
  const copies = [...descendants]
    .map((key) =>
      (versions.data ?? []).filter((m) => m.key === key && m.status === 'published' && m.derivedFromKey).sort((a, b) => compareSemver(b.version, a.version))[0],
    )
    .filter((m): m is MethodVersionSummary => m !== undefined)
    .sort((a, b) => a.name.localeCompare(b.name, 'fr'));
  const nameOf = (key: string) => (versions.data ?? []).find((m) => m.key === key)?.name ?? key;

  /** « Repasser en À compléter » : la même personne reprend un « Non applicable » ; une ligne de plus, la première décision reste. */
  const reopen = async (key: string) => {
    setError(null);
    try {
      await call('projects.resolveLeftBehind', { id: project.id, rev: project.rev, key, decision: 'complete' });
      toast.success('Élément repassé en « À compléter »');
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const revert = async (migrationId: string, from: string, fromName: string | null, peopleBack?: string[]) => {
    const what = fromName ? `à « ${fromName} » v${from}` : `à la version ${from} de la méthode`;
    if (!(await askConfirm({ title: 'Annuler le changement de version ?', message: revertMessage(what, peopleBack), confirmLabel: 'Annuler le changement de version', cancelLabel: 'Garder' }))) return;
    setError(null);
    try {
      await call('projects.revertMigration', { id: project.id, rev: project.rev, migrationId });
      toast.success(`Retour à la version ${from}`);
    } catch (e) {
      setError(toApiError(e));
    }
  };

  const lastLive = migrations.data?.find((m) => !m.revertedAt)?.id;
  // Projet partagé (D-535) : changer de version est réservé à la personne responsable.
  const mayChange = project.status === 'active' && ownsProject(project);
  const attention = mayChange && newer.length > 0 ? `version ${newer[0]!.version} disponible` : null;
  useEffect(() => onAttention?.(attention), [attention, onAttention]);
  return (
    <section className="card migration-panel" data-anchor={METHOD_VERSION_ANCHOR} aria-labelledby="method-version-title">
      <div className="title-with-help">
        <h2 id="method-version-title">Version de la méthode</h2>
        <WordHelp word="changement-version" />
      </div>
      <ErrorBanner error={error} />
      {ownerNote(project) && <p className="small muted">{ownerNote(project)}</p>}
      <p>
        {methodName} <Badge>v{project.methodVersion}</Badge>
        {newer.length === 0 && !mayChange && <span className="muted small"> · aucune version plus récente publiée</span>}
      </p>
      {mayChange && newer.length > 0 && (
        <p className="small muted" data-migration="reste-en-version">
          Ce projet suit la version {project.methodVersion} de « {methodName} ». La version {newer[0]!.version} existe : rien ne change pour ce projet tant que vous ne changez pas de version.
        </p>
      )}
      <p>
        <Button size="sm" onClick={() => setComparing(true)}>
          Comparer avec un autre projet…
        </Button>
      </p>
      {/* Audit du 21/12/2026 (NOV-18) : seules les versions plus récentes sont proposées d'emblée ; sans elles, « Votre méthode est à
          jour ». Les versions antérieures restent possibles, rangées sous « Détails techniques », replié. */}
      {mayChange && (
        <>
          {newer.length > 0 ? (
            <ul className="migration-targets" data-migration="plus-recentes">
              {newer.map((m) => (
                <VersionTarget key={m.version} version={m} newer onExamine={() => setTarget({ key: m.key, version: m.version, name: m.name })} />
              ))}
            </ul>
          ) : (
            // V-21 : une lecture en échec n'est jamais « à jour » ; elle le dit, avec « Réessayer ».
            <QueryView q={versions} what="les versions de la méthode" loading={null}>
              {() => (
                <p className="small" data-migration="a-jour">
                  Votre méthode est à jour.
                </p>
              )}
            </QueryView>
          )}
          {older.length > 0 && (
            <details className="migration-older" data-migration="anterieures">
              <summary className="small">
                Détails techniques : revenir à une version antérieure ({older.length})
              </summary>
              <ul className="migration-targets">
                {older.map((m) => (
                  <VersionTarget key={m.version} version={m} newer={false} onExamine={() => setTarget({ key: m.key, version: m.version, name: m.name })} />
                ))}
              </ul>
            </details>
          )}
        </>
      )}
      {mayChange && copies.length > 0 && (
        <>
          <h3>Changer pour une copie de cette méthode</h3>
          <p className="small muted">
            Copies faites dans cet Espace de travail à partir de la méthode du projet, éventuellement retouchées : le projet peut y passer en gardant ses
            éléments. Le retour vers la méthode d’origine se fait dans « Changements de version », plus bas.
          </p>
          <ul className="migration-targets" aria-label="Copies de la méthode du projet">
            {copies.map((m) => (
              <li key={m.key} data-copy={m.key}>
                {m.name} <Badge>v{m.version}</Badge>
                <Button size="sm" onClick={() => setTarget({ key: m.key, version: m.version, name: m.name })}>
                  Examiner le passage à « {m.name} »
                </Button>
              </li>
            ))}
          </ul>
        </>
      )}
      {migrations.data && migrations.data.length > 0 && (
        <>
          <h3>Changements de version</h3>
          <ul className="migration-history">
            {migrations.data.map((m) => (
              <li key={m.id}>
                {formatDateTime(m.at)} ·{' '}
                {m.fromKey !== m.toKey ? `« ${nameOf(m.fromKey)} » v${m.fromVersion} → « ${nameOf(m.toKey)} » v${m.toVersion}` : `${m.fromVersion} → ${m.toVersion}`} · {m.by}
                {m.revertedAt && <span className="muted"> · annulée le {formatDateTime(m.revertedAt)} par {m.revertedBy}</span>}
                {m.id === lastLive && !m.revertible && !m.back && <span className="muted"> · retour impossible : la version d’avant n’est plus sur cet ordinateur</span>}
                {m.back && mayChange && (
                  <Button size="sm" variant="ghost" onClick={() => setTarget({ ...m.back!, name: nameOf(m.back!.key), back: m.id })}>
                    Revenir à {m.back.key === project.methodKey ? `la version ${m.back.version}` : `« ${nameOf(m.back.key)} » v${m.back.version}`} en gardant le travail…
                  </Button>
                )}
                {m.revertible && ownsProject(project) && (
                  <Button size="sm" variant="ghost" onClick={() => void revert(m.id, m.fromVersion, m.fromKey !== m.toKey ? nameOf(m.fromKey) : null, m.peopleBack)}>
                    Annuler le changement de version
                  </Button>
                )}
              </li>
            ))}
          </ul>
        </>
      )}
      <ResolvedLeftBehind resolutions={resolutions.data ?? []} active={mayChange} onReopen={(key) => void reopen(key)} />
      {comparing && <ProjectsCompare project={project} onClose={() => setComparing(false)} />}
      {target && (
        <MigrationDialog
          project={project}
          target={target}
          targetInUse={targetInUseOf(versions.data ?? [], trashed.data ?? [], target.key)}
          onClose={() => setTarget(null)}
        />
      )}
    </section>
  );
}
