/**
 * « Méthodes prêtes à l'emploi » (REV-PI-4, Q-STU-6, stu-T3a) : bibliothèque de méthodes complètes à ajouter
 * à l'espace — rien n'est installé d'office. L'ajout passe par `methods.importDefinition`. Ajout définitif ; une version ajoutée peut ensuite être archivée.
 */
import { useEffect, useState } from 'react';
import type { MethodVersionRecord, MethodVersionSummary } from '../../../core/contracts/entities';
import { METHOD_LIBRARY, type MethodLibraryEntry } from '../../../core/methods/library';
import { libraryEntryState, librarySummary, type LibraryEntryState } from '../../../core/studio/library';
import { compareSemver } from '../../../core/domain/semver';
import { canonicalJson } from '../../../core/domain/canonical';
import { ApiError, call, toApiError } from '../../api/client';
import { Badge, Button, ErrorBanner, Modal } from '../../components/ui';
import { useToast } from '../../components/toast';
import { plural } from '../../components/text';

const STATE_LABELS: Record<LibraryEntryState, { text: string; tone: string }> = {
  absent: { text: 'Pas encore dans l’Espace de travail', tone: 'neutral' },
  added: { text: 'Déjà dans l’Espace de travail', tone: 'success' },
  deprecated: { text: 'Dans l’Espace de travail, archivée', tone: 'warning' },
  key_taken: { text: 'Nom court déjà utilisé par une méthode de l’Espace de travail', tone: 'warning' },
};

/** La version la plus récente de chaque méthode ; les autres restent, repliées. */
const LATEST = METHOD_LIBRARY.filter((e) => !METHOD_LIBRARY.some((o) => o.definition.key === e.definition.key && compareSemver(o.definition.version, e.definition.version) > 0));
const OLDER = METHOD_LIBRARY.filter((e) => !LATEST.includes(e));

/** État de chaque entrée : catalogue de l'espace, puis contenu comparé quand la même clé et version existent. */
async function readStates(methods: MethodVersionSummary[]): Promise<LibraryEntryState[]> {
  return Promise.all(
    METHOD_LIBRARY.map(async (entry) => {
      const found = methods.find((m) => m.key === entry.definition.key && m.version === entry.definition.version);
      if (!found || found.status === 'draft') return libraryEntryState(entry, methods, null);
      const record = await call('methods.get', { key: found.key, version: found.version });
      return libraryEntryState(entry, methods, canonicalJson(record.definition) === canonicalJson(entry.definition));
    }),
  );
}

function EntryCard({ entry, state, failed, busy, onAdd, onReinstate }: {
  entry: MethodLibraryEntry;
  /** `undefined` pendant la lecture de l'espace. */
  state: LibraryEntryState | undefined;
  /** La lecture de l'état a échoué : aucun état affiché, aucune action. */
  failed: boolean;
  busy: boolean;
  onAdd: () => void;
  onReinstate: () => void;
}) {
  const def = entry.definition;
  const summary = librarySummary(def);
  const label = state ? STATE_LABELS[state] : failed ? { text: 'État inconnu', tone: 'neutral' } : { text: 'Lecture…', tone: 'neutral' };
  return (
    <li className="studio-card" data-library={def.key}>
      <h4>
        {def.name} <span className="muted small">v{def.version}</span>
      </h4>
      <p>
        <Badge tone={label.tone}>{label.text}</Badge>
      </p>
      <p>{entry.idea}</p>
      <ul className="small">
        <li>Éléments : {summary.types.join(', ')}</li>
        <li>Étapes : {summary.phases.join(' → ') || 'aucune'}</li>
        <li>Réunions : {summary.meetings.join(', ') || 'type générique'}</li>
        <li>{plural(summary.starters, 'élément de départ proposé, décochable,', 'éléments de départ proposés, décochables,', 'Aucun élément de départ proposé')} à la création d’un projet</li>
      </ul>
      <details className="library-older">
        <summary>Description complète</summary>
        <p className="small">{def.description}</p>
      </details>
      {state === 'key_taken' && (
        <p className="small studio-expr-warning">
          Une méthode de l’Espace de travail porte déjà le nom court {def.key} {def.version} avec un autre contenu (créée avant cette bibliothèque, ou importée d’un fichier) : elle
          n’est pas remplacée, et cette méthode prête à l’emploi ne peut pas être ajoutée.
        </p>
      )}
      <div className="studio-card-actions">
        {state === 'absent' && (
          <Button variant="primary" disabled={busy} aria-label={`Ajouter à l’Espace de travail « ${def.name} » v${def.version}`} onClick={onAdd}>
            Ajouter à l’Espace de travail
          </Button>
        )}
        {state === 'deprecated' && (
          <>
            <p className="muted small" id={`library-restore-note-${def.key}`}>
              La version redevient proposée pour les nouveaux projets ; son contenu ne change pas.
            </p>
            <Button disabled={busy} aria-label={`Restaurer « ${def.name} » v${def.version}`} aria-describedby={`library-restore-note-${def.key}`} onClick={onReinstate}>
              Restaurer
            </Button>
          </>
        )}
      </div>
    </li>
  );
}

export function LibraryDialog({
  methods,
  onClose,
  onAdded,
}: {
  methods: MethodVersionSummary[];
  onClose: () => void;
  onAdded: (record: MethodVersionRecord) => void;
}) {
  const toast = useToast();
  const [states, setStates] = useState<LibraryEntryState[] | null>(null);
  const [error, setError] = useState<ApiError | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    readStates(methods).then(
      (s) => live && setStates(s),
      (e) => live && setError(toApiError(e)),
    );
    return () => {
      live = false;
    };
  }, [methods]);

  const add = async (entry: MethodLibraryEntry) => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('methods.importDefinition', { definition: entry.definition });
      toast.success(r.created ? `Méthode ajoutée : ${r.record.name}` : 'Méthode déjà présente : rien n’a été modifié.');
      onAdded(r.record);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const reinstate = async (entry: MethodLibraryEntry) => {
    setBusy(true);
    setError(null);
    try {
      const r = await call('methods.reinstate', { key: entry.definition.key, version: entry.definition.version });
      toast.success(`Version ${r.version} restaurée`);
      onAdded(r);
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setBusy(false);
    }
  };

  const card = (entry: MethodLibraryEntry) => (
    <EntryCard
      key={`${entry.definition.key}@${entry.definition.version}`}
      entry={entry}
      state={states?.[METHOD_LIBRARY.indexOf(entry)]}
      failed={states === null && error !== null}
      busy={busy || states === null}
      onAdd={() => void add(entry)}
      onReinstate={() => void reinstate(entry)}
    />
  );
  return (
    <Modal title="Méthodes prêtes à l’emploi" onClose={onClose} wide footer={<Button onClick={onClose}>Fermer</Button>}>
      <ErrorBanner error={error} />
      <p>
        Méthodes complètes — actions, décisions, réunions, documents, risques, budget, charge, étapes et jalons — à ajouter à l’Espace de travail pour démarrer tout de suite.
        Toutes leurs valeurs sont des exemples, modifiables en copiant la méthode ; aucune n’est une règle de votre organisation.
      </p>
      <p className="small muted">Les deux méthodes déjà fournies vont plus loin sur trois points : hypothèses et problèmes, revue et coût probable des risques, date limite des décisions.</p>
      <p className="small muted">L’ajout est définitif (une version ajoutée peut ensuite être archivée).</p>
      <h3>Pour un type de projet</h3>
      <p className="small muted">Chacune arrive avec les rubriques utiles : achats, réceptions, déploiement, formations… selon le type de projet.</p>
      <ul className="studio-list" aria-label="Méthodes par type de projet">
        {LATEST.filter((e) => e.projectType).map(card)}
      </ul>
      <h3>Pour une façon de gérer</h3>
      <ul className="studio-list" aria-label="Méthodes prêtes à l’emploi">
        {LATEST.filter((e) => !e.projectType).map(card)}
      </ul>
      <details className="library-older">
        <summary>{plural(OLDER.length, 'version plus ancienne', 'versions plus anciennes')}</summary>
        <ul className="studio-list" aria-label="Versions plus anciennes">
          {OLDER.map(card)}
        </ul>
      </details>
    </Modal>
  );
}
