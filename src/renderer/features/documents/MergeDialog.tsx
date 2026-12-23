/**
 * Générer depuis une liste (publipostage, audit du 2026-12-11, US-052 / FUN-12, D-345) : un document par ligne d'une
 * feuille de classeur ou d'un CSV, depuis un modèle publié, en une seule action. Les colonnes dont le nom est celui d'un
 * emplacement du modèle le remplissent ; toutes les lignes sont générées dans un seul lot (toutes ou aucune, D-314).
 */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { MergeList } from '../../../core/contracts/api/documents-merge';
import { typesWithTrait } from '../../../core/domain/method-model';
import { checkGenerationValues, generationFieldGroups, generationStartValues, issuesByField, usedDocFieldKeys } from '../../../core/documents/generation-fields';
import { mergeRowValues, mergeTitle } from '../../../core/documents/merge-list';
import { plural } from '../../../core/domain/text';
import { ApiError, call, toApiError, withBatch } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { exceptProjectContent } from '../../api/refresh';
import { useToast } from '../../components/toast';
import { FileChoice } from '../../components/file-choice';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import type { ProjectContext } from '../types';
import { focusFirstFault, GenerationFields, refusalSummary } from './GenerationFields';
import { MOTS } from './mots-modeles';

const LIST_FILTERS = [{ name: 'Classeurs et listes (XLSX, ODS, CSV)', extensions: ['xlsx', 'ods', 'csv', 'txt'] }];
/** Lignes montrées en aperçu sous le rapprochement. */
const PREVIEW_ROWS = 5;

export function MergeDialog({ ctx, onClose, onDone }: { ctx: ProjectContext; onClose: () => void; onDone: (firstId: string) => void }) {
  const toast = useToast();
  const templates = useQuery(() => call('documents.listTemplates', { projectId: ctx.project.id }), [ctx.project.id, ctx.project.methodKey], exceptProjectContent);
  const docTypes = typesWithTrait(ctx.method.definition, 'document').map((t) => t.key);
  const usable = (templates.data ?? []).filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey));
  const [chosen, setChosen] = useState('');
  const template = usable.find((t) => t.id === chosen) ?? usable[0];
  const [path, setPath] = useState('');
  const [sheet, setSheet] = useState<string | undefined>(undefined);
  const [list, setList] = useState<MergeList | null>(null);
  const [reading, setReading] = useState(false);
  const [titleColumn, setTitleColumn] = useState(0);
  const [error, setError] = useState<ApiError | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number } | null>(null);
  const [values, setValues] = useState<FieldValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  const formRef = useRef<HTMLFormElement>(null);

  const detail = useQuery(() => (template ? call('documents.getTemplate', { templateId: template.id }) : Promise.resolve(null)), [template?.id], exceptProjectContent);
  const shownVersion = (detail.data?.versions ?? []).filter((v) => v.status === 'published').pop();
  const docType = ctx.method.definition.objectTypes.find((t) => t.key === template?.typeKey);
  const groups = useMemo(() => generationFieldGroups(docType?.fields ?? [], usedDocFieldKeys(shownVersion?.bindings ?? [])), [docType, shownVersion]);
  const ordered = [...groups.main, ...groups.others];
  const referenceOptions = (refType: string | undefined) => ctx.items.filter((i) => i.typeKey === refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

  useEffect(() => {
    setValues(generationStartValues(docType?.fields ?? []));
    setErrors({});
  }, [template?.id]);

  // La liste est relue à chaque choix (fichier, feuille, modèle) : le rapprochement dépend du modèle.
  useEffect(() => {
    if (!path || !template) {
      setList(null);
      return;
    }
    let live = true;
    setReading(true);
    setError(null);
    call('documents.readMergeList', { projectId: ctx.project.id, templateId: template.id, sourcePath: path, ...(sheet ? { sheet } : {}) })
      .then((l) => {
        if (!live) return;
        setList(l);
        setTitleColumn(l.plan.matches[0]?.index ?? 0);
      })
      .catch((e) => {
        if (!live) return;
        setList(null);
        setError(toApiError(e));
      })
      .finally(() => live && setReading(false));
    return () => {
      live = false;
    };
  }, [path, sheet, template?.id, ctx.project.id]);

  const busy = reading || progress !== null;
  const canGenerate = !!template && !!list && list.plan.matches.length > 0 && !busy;

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!template || !list || !canGenerate) return;
    const checked = checkGenerationValues(docType?.fields ?? [], values);
    const found = issuesByField(checked.issues);
    if (checked.issues.length) {
      setErrors(found);
      setTimeout(() => formRef.current && focusFirstFault(formRef.current, 'documents-merge-f', ordered, found), 0);
      return;
    }
    setErrors({});
    setError(null);
    const fields = Object.keys(checked.values).length ? checked.values : undefined;
    /** Ligne en cours d'envoi ; `null` hors de la boucle (ouverture ou validation du lot). */
    let current: number | null = null;
    setProgress({ done: 0, total: list.rows.length });
    try {
      // Un seul lot : toutes les lignes sont enregistrées, ou aucune (D-314).
      const ids = await withBatch(async (inBatch) => {
        const out: string[] = [];
        for (const row of list.rows) {
          current = row.line;
          const r = await inBatch('documents.generateMerged', {
            projectId: ctx.project.id,
            templateId: template.id,
            title: mergeTitle(template.name, row.cells, titleColumn, row.line),
            ...(fields ? { fields } : {}),
            merge: { list: list.fileName, line: row.line, values: mergeRowValues(row.cells, list.plan) },
          });
          out.push(r.document.item.id);
          setProgress({ done: out.length, total: list.rows.length });
        }
        current = null;
        return out;
      });
      toast.success(`${plural(ids.length, 'document généré', 'documents générés')} depuis « ${list.fileName} ».`);
      onDone(ids[0]!);
    } catch (err) {
      const apiError = toApiError(err);
      setError(new ApiError(apiError.code, `${current !== null ? `Ligne ${current} : ` : ''}${apiError.message} Aucun document n’a été enregistré.`, apiError.details));
      const byField = issuesByField(apiError.issues);
      if (Object.keys(byField).length) setErrors(byField);
    } finally {
      setProgress(null);
    }
  };

  const rows = list?.rows ?? [];
  return (
    <Modal
      title="Générer depuis une liste"
      onClose={busy ? () => undefined : onClose}
      wide
      footer={
        <>
          <Button onClick={onClose} disabled={progress !== null}>
            Annuler
          </Button>
          <Button variant="primary" type="submit" form="documents-merge" disabled={!canGenerate}>
            {list ? `Générer ${plural(rows.length, 'document', 'documents')}` : 'Générer'}
          </Button>
        </>
      }
    >
      <ErrorBanner error={error} />
      {templates.loading && !templates.data && <Spinner />}
      {templates.data && usable.length === 0 && (
        <div className="banner banner-warning" role="status">
          {MOTS.aucunModeleAilleurs}
        </div>
      )}
      <form id="documents-merge" ref={formRef} onSubmit={submit} noValidate>
        <p className="muted small">
          Un document par ligne de la liste. Dans le modèle, écrivez le nom d’une colonne entre doubles accolades, par exemple {'{{Nom}}'} pour la colonne « Nom », et reliez ce champ à « Colonne de la liste ». Une cellule vide est signalée dans le document, jamais inventée.
        </p>
        <FormField label="Modèle" htmlFor="documents-merge-template" required>
          <select id="documents-merge-template" aria-labelledby="documents-merge-template-label" value={template?.id ?? ''} onChange={(e) => setChosen(e.target.value)} disabled={busy}>
            {usable.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (v{t.publishedVersion}, {t.typeLabel ?? t.typeKey})
              </option>
            ))}
          </select>
        </FormField>
        <FormField label="Liste (classeur ou CSV)" htmlFor="documents-merge-list" required>
          <FileChoice
            id="documents-merge-list"
            value={path}
            disabled={busy}
            choose={() => call('shell.chooseFile', { title: 'Choisir la liste', filters: LIST_FILTERS })}
            onChosen={(p) => {
              setSheet(undefined);
              setPath(p);
            }}
            onError={setError}
          />
        </FormField>
        {list && list.sheets.length > 1 && (
          <FormField label="Feuille" htmlFor="documents-merge-sheet">
            <select id="documents-merge-sheet" value={list.sheet ?? ''} onChange={(e) => setSheet(e.target.value)} disabled={busy}>
              {list.sheets.map((s) => (
                <option key={s} value={s}>
                  {s}
                </option>
              ))}
            </select>
          </FormField>
        )}
        {reading && <Spinner />}
        {list && (
          <div data-merge-plan>
            <p role="status">
              {plural(rows.length, 'ligne lue', 'lignes lues')} dans « {list.fileName} »{list.sheet ? ` (feuille « ${list.sheet} »)` : ''}, pour le modèle « {list.template.name} » v{list.template.version}.
            </p>
            {list.plan.matches.length === 0 ? (
              <div className="banner banner-warning" role="alert" data-merge-nomatch>
                Aucune colonne ne porte le nom d’un emplacement du modèle. Renommez les colonnes de la liste comme les emplacements du modèle, puis choisissez de nouveau le fichier.
              </div>
            ) : (
              <ul className="small" data-merge-matches>
                {list.plan.matches.map((m) => (
                  <li key={m.slot}>
                    Colonne « {m.column} » → emplacement {`{{${m.slot}}}`}
                    {m.replaces ? ` (à la place de « ${m.replaces} » ; une cellule vide garde « ${m.replaces} »)` : ''}
                  </li>
                ))}
              </ul>
            )}
            {list.plan.slotsLeft.length > 0 && (
              <p className="muted small" data-merge-left>
                Sans colonne :{' '}
                {list.plan.slotsLeft.map((s) => (s.bound ? `${s.slot} (rempli par « ${s.bound} »)` : `${s.slot} (signalé absent)`)).join(', ')}.
              </p>
            )}
            {list.plan.ignoredColumns.length > 0 && (
              <p className="muted small" data-merge-ignored>
                Colonnes non utilisées : {list.plan.ignoredColumns.join(', ')}.
              </p>
            )}
            {list.problems.length > 0 && (
              <div className="banner banner-warning" role="status">
                {list.problems.slice(0, 5).join(' ')}
              </div>
            )}
            <FormField label="Titre de chaque document" htmlFor="documents-merge-title" hint={`Nom du modèle, puis la valeur de cette colonne. Exemple : « ${rows[0] ? mergeTitle(list.template.name, rows[0].cells, titleColumn, rows[0].line) : ''} ».`}>
              <select id="documents-merge-title" value={titleColumn} onChange={(e) => setTitleColumn(Number(e.target.value))} disabled={busy}>
                {list.headers.map((h, i) => (
                  <option key={`${i}-${h}`} value={i}>
                    {h}
                  </option>
                ))}
              </select>
            </FormField>
            <div className="table-wrap">
              <table className="table" aria-label="Premières lignes de la liste">
                <thead>
                  <tr>
                    <th scope="col">Ligne</th>
                    {list.headers.map((h, i) => (
                      <th key={`${i}-${h}`} scope="col">
                        {h}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {rows.slice(0, PREVIEW_ROWS).map((r) => (
                    <tr key={r.line}>
                      <td>{r.line}</td>
                      {list.headers.map((h, i) => (
                        <td key={`${i}-${h}`}>{r.cells[i] ?? ''}</td>
                      ))}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {rows.length > PREVIEW_ROWS && <p className="muted small">… et {plural(rows.length - PREVIEW_ROWS, 'autre ligne', 'autres lignes')}.</p>}
          </div>
        )}
        {ordered.length > 0 && (
          <>
            <p className="muted small">Ces champs valent pour tous les documents générés.</p>
            {Object.keys(errors).length > 0 && (
              <div className="banner banner-error" role="alert">
                {refusalSummary(ordered, errors)}
              </div>
            )}
            <GenerationFields
              groups={groups}
              values={values}
              errors={errors}
              onChange={(key: string, v: FieldValue) => setValues((cur) => ({ ...cur, [key]: v }))}
              referenceOptions={referenceOptions}
              idPrefix="documents-merge-f"
            />
          </>
        )}
        {progress && (
          <p role="status" aria-live="polite" data-merge-progress>
            Génération en cours : {progress.done} sur {progress.total}…
          </p>
        )}
      </form>
    </Modal>
  );
}
