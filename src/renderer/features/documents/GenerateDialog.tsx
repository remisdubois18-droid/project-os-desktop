/** Génération d'un document (nouveau ou nouvelle version) depuis un modèle publié (UC-25). */
import { useEffect, useMemo, useRef, useState, type FormEvent } from 'react';
import type { FieldValue, FieldValues } from '../../../core/contracts/entities';
import type { ReuseLine, ReusePlan } from '../../../core/contracts/api/documents';
import { typesWithTrait } from '../../../core/domain/method-model';
import { originLine } from '../../../core/documents/template-serving';
import { isRedactionMissing } from '../../../core/documents/sources';
import { askedSlots, documentFieldHints, WRITTEN_MAX } from '../../../core/documents/written-slots';
import { formatDateFr } from '../../../core/domain/dates';
import { signatairesWarning } from '../../../core/quality/proces-verbal';
import { checkGenerationValues, generationFieldGroups, generationStartValues, issuesByField, usedDocFieldKeys } from '../../../core/documents/generation-fields';
import { call } from '../../api/client';
import { useQuery } from '../../api/hooks';
import { askConfirm } from '../../components/confirm-dialog';
import { exceptProjectContent } from '../../api/refresh';
import { Button, ErrorBanner, FormField, Modal, Spinner } from '../../components/ui';
import { useRunner } from '../../components/use-runner';
import type { ProjectContext } from '../types';
import { focusFirstFault, GenerationFields, refusalSummary } from './GenerationFields';
import { MOTS } from './mots-modeles';
import { ReusePanel, useReusePlan, type ReuseMode } from './ReusePanel';
import { sectionToOpen, sheetGaps, sheetSectionAnchor } from './sheet-gaps';

/**
 * `restrictLists` (BAO-14 étape 4, facultatif) : restriction des listes envoyée telle quelle à `documents.generate` pour un
 * nouveau document (jamais avec `documentId`), et ses phrases (`restrictNotes`), dites sous le modèle.
 *
 * D-288 (Doc-B2) : `initialTitle` (facultatif) propose le titre du document (« Créer ce livrable ») à la place du nom du
 * modèle ; pour une copie du procès-verbal de mise en production, l'avertissement « signataires » de la recette
 * (`signatairesWarning`, `proces-verbal.ts`, réutilisé tel quel) est dit sous le modèle.
 */
export function GenerateDialog({
  ctx,
  documentId,
  templateId,
  onClose,
  onDone,
  restrictLists,
  restrictNotes,
  initialTitle,
  onPrepare,
}: {
  ctx: ProjectContext;
  documentId?: string;
  templateId?: string | null;
  onClose: () => void;
  onDone: (id: string) => void;
  restrictLists?: import('../../../core/contracts/api/documents').ListRestriction[];
  restrictNotes?: string[];
  initialTitle?: string | undefined;
  /**
   * NOV-01 : sans modèle prêt, la fenêtre propose les modèles fournis. `start` : livrable à préparer d'emblée (note de cadrage) ;
   * absent : choix parmi les livrables fournis. Absent (écrans qui ne savent pas préparer un livrable) : seule la phrase est dite.
   */
  onPrepare?: ((start?: string) => void) | undefined;
}) {
  const restriction = !documentId && restrictLists ? restrictLists : undefined;
  // Modèles qui servent le projet : ceux de sa méthode, puis ceux de sa méthode d'origine s'il a été passé à une copie (SM-19, STU-5 b).
  const templates = useQuery(() => call('documents.listTemplates', { projectId: ctx.project.id }), [ctx.project.id, ctx.project.methodKey], exceptProjectContent);
  const docTypes = typesWithTrait(ctx.method.definition, 'document').map((t) => t.key);
  const usable = (templates.data ?? []).filter((t) => t.publishedVersion !== null && !!t.typeKey && docTypes.includes(t.typeKey));
  /** NOV-01 : aucun modèle prêt pour ce projet (liste lue). */
  const none = !!templates.data && usable.length === 0;
  const [chosen, setChosen] = useState(templateId ?? '');
  /** Titre saisi ; `null` tant que la personne n'y a pas touché : le titre proposé par le modèle est alors montré. */
  const [typedTitle, setTitle] = useState<string | null>(null);
  /** Version publiée choisie (projet historique), par son identifiant ; vide = la dernière publiée. */
  const [version, setVersion] = useState('');
  const { run, error, busy } = useRunner();
  /** Valeurs des champs du document saisies ici (nouveau document seulement) ; l'état reste à cette fenêtre. */
  const [values, setValues] = useState<FieldValues>({});
  const [errors, setErrors] = useState<Record<string, string>>({});
  /** D-1312 : réponses aux emplacements « à rédiger » d'un procès-verbal, par emplacement (une date reste au format du champ). */
  const [written, setWritten] = useState<Record<string, string>>({});
  const inFlight = useRef(false);
  /** Reprise (B3) : choix de la source, cases cochées ; le plan est calculé par le serveur. */
  const [reuseMode, setReuseMode] = useState<ReuseMode>('none');
  const [fromDocumentId, setFromDocumentId] = useState<string | null>(null);
  const [fromProjectId, setFromProjectId] = useState<string | null>(null);
  const [checked, setChecked] = useState<ReadonlySet<string>>(new Set());
  const applied = useRef<ReusePlan | null>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const template = usable.find((t) => t.id === chosen) ?? (chosen ? undefined : usable[0]);
  // Titre proposé calculé au rendu même où le modèle arrive (et non par un effet après coup) : une saisie commencée pendant
  // le chargement ne peut plus recevoir le nom du modèle devant elle (recette Windows du 18/12).
  const title = typedTitle ?? (template && !documentId ? (initialTitle ?? template.name) : '');

  const detail = useQuery(() => (template ? call('documents.getTemplate', { templateId: template.id }) : Promise.resolve(null)), [template?.id], exceptProjectContent);
  const published = (detail.data?.versions ?? []).filter((v) => v.status === 'published').reverse();

  const docType = ctx.method.definition.objectTypes.find((t) => t.key === template?.typeKey);
  const shownVersion = published.find((v) => v.id === version) ?? published[0];
  const mepWarning = template?.typeKey && shownVersion && (template.originRef ?? '').startsWith('generique.pv_mep ') ? signatairesWarning(ctx.method.definition, template.typeKey, shownVersion.bindings) : null;
  // NOV-01, point 4 : rubriques vides de la fiche projet que ce modèle reprend, dites avant de générer. Un livrable préparé par
  // « Créer un livrable » (`initialTitle`) l'a déjà demandé juste avant : la question n'est pas reposée.
  const gaps = useMemo(() => (initialTitle ? [] : sheetGaps(ctx.method.definition, ctx.project, shownVersion?.bindings ?? [])), [ctx.method.definition, ctx.project, shownVersion, initialTitle]);
  const fillSheet = async () => {
    // La fenêtre se ferme : ce qui y a été saisi serait perdu, la question est posée d'abord.
    const typed = !!typedTitle?.trim() || JSON.stringify(values) !== JSON.stringify(startValues) || Object.values(written).some((v) => v.trim());
    if (typed && !(await askConfirm({ title: 'Fermer cette fenêtre ?', message: MOTS.saisiePerdue, confirmLabel: MOTS.remplirFiche, cancelLabel: 'Rester ici', danger: false }))) return;
    const section = sectionToOpen(gaps);
    onClose();
    ctx.showTab('sheet', section ? { anchor: sheetSectionAnchor(section) } : undefined);
  };
  const groups = useMemo(() => {
    const bindings = shownVersion?.bindings ?? [];
    const hints = documentFieldHints(template?.originRef, bindings);
    const fields = (docType?.fields ?? []).map((f) => (hints.has(f.key) ? { ...f, description: hints.get(f.key)! } : f));
    return generationFieldGroups(fields, usedDocFieldKeys(bindings));
  }, [docType, shownVersion, template?.originRef]);
  const asked = useMemo(() => askedSlots(template?.originRef, shownVersion?.bindings ?? []), [template?.originRef, shownVersion]);
  const ordered = [...groups.main, ...groups.others];
  const referenceOptions = (refType: string | undefined) => ctx.items.filter((i) => i.typeKey === refType).map((i) => ({ id: i.id, label: `${i.ref} — ${i.title}` }));

  const sourceId = reuseMode === 'previous' ? (documentId ?? null) : reuseMode === 'project' || reuseMode === 'other_project' ? fromDocumentId : null;
  const otherSources = useQuery(() => (!documentId && reuseMode === 'other_project' ? call('documents.reuseSources', { projectId: ctx.project.id }) : Promise.resolve(null)), [ctx.project.id, documentId, reuseMode]);
  const sources = useQuery(() => (!documentId && reuseMode === 'project' ? call('documents.list', { projectId: ctx.project.id }) : Promise.resolve([])), [ctx.project.id, documentId, reuseMode]);
  // Un projet ou un document d'origine qui n'est plus dans la liste rechargée (supprimé, devenu illisible) n'est plus un choix :
  // aucun plan ni synthèse de l'ancien choix ne reste affiché.
  useEffect(() => {
    const projects = otherSources.data?.projects;
    if (reuseMode !== 'other_project' || !projects || otherSources.loading) return;
    const project = projects.find((p) => p.id === fromProjectId);
    if (fromProjectId && !project) {
      setFromProjectId(null);
      setFromDocumentId(null);
    } else if (fromDocumentId && !project?.documents.some((d) => d.id === fromDocumentId)) setFromDocumentId(null);
  }, [otherSources.data, otherSources.loading, reuseMode, fromProjectId, fromDocumentId]);
  const planQuery = useReusePlan({ projectId: ctx.project.id, templateId: template?.id, templateVersionId: version || undefined, documentId: reuseMode === 'previous' ? documentId : undefined, fromDocumentId: sourceId });
  const activePlan: ReusePlan | null = reuseMode === 'none' || planQuery.error || planQuery.loading ? null : (planQuery.data ?? null);
  const startValues = useMemo(() => generationStartValues(docType?.fields ?? []), [docType]);
  const lineKey = (l: ReuseLine) => `${l.kind}:${l.key}`;
  const sameValue = (a: FieldValue | undefined, b: FieldValue | undefined) => JSON.stringify(a ?? null) === JSON.stringify(b ?? null);
  const withStart = (cur: FieldValues, key: string): FieldValues => {
    const out = { ...cur };
    if (startValues[key] === undefined) delete out[key];
    else out[key] = startValues[key]!;
    return out;
  };

  // Le plan affiché est la seule chose reprise : les champs cochés sont préremplis (visibles, modifiables) ; un plan qui change
  // ou disparaît rend leur valeur de départ aux champs que la personne n'a pas modifiés.
  useEffect(() => {
    const prev = applied.current;
    setValues((cur) => {
      let out = cur;
      for (const l of prev?.fields ?? []) if (l.carriable && sameValue(out[l.key], l.value)) out = withStart(out, l.key);
      for (const l of activePlan?.fields ?? []) if (l.carriable && l.defaultChecked) out = { ...out, [l.key]: l.value };
      return out;
    });
    setChecked(new Set([...(activePlan?.fields ?? []), ...(activePlan?.slots ?? [])].filter((l) => l.carriable && l.defaultChecked).map(lineKey)));
    applied.current = activePlan;
  }, [activePlan]);

  const toggleLine = (l: ReuseLine, on: boolean) => {
    setChecked((cur) => {
      const next = new Set(cur);
      if (on) next.add(lineKey(l));
      else next.delete(lineKey(l));
      return next;
    });
    if (l.kind === 'field') setValues((cur) => (on ? { ...cur, [l.key]: l.value } : withStart(cur, l.key)));
  };
  const reuseNotes: Record<string, string> = {};
  for (const l of activePlan?.fields ?? []) {
    if (checked.has(lineKey(l))) reuseNotes[l.key] = activePlan!.mode === 'other_project' ? 'Repris d’un document d’un autre projet' : `Repris du document ${activePlan!.fromRef}`;
    else if (l.state === 'missing') reuseNotes[l.key] = 'Manque dans le document d’origine';
    else if (l.state === 'differs') reuseNotes[l.key] = 'Diffère du document d’origine : non repris';
  }
  const othersKeys = new Set(groups.others.map((d) => d.key));
  const hiddenCount = (activePlan?.fields ?? []).filter((l) => checked.has(lineKey(l)) && othersKeys.has(l.key)).length;

  useEffect(() => {
    if (!typedTitle) setTitle(null);
    setVersion('');
  }, [template?.id]);

  useEffect(() => {
    setValues(generationStartValues(docType?.fields ?? []));
    setErrors({});
    setWritten({});
    setReuseMode('none');
    setFromDocumentId(null);
    setFromProjectId(null);
    applied.current = null;
  }, [template?.id]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!template || inFlight.current) return;
    // Nouveau document : contrôle immédiat par la règle du noyau ; le serveur reste l'autorité (refus reportés ci-dessous).
    let fields: FieldValues | undefined;
    if (!documentId) {
      const checked = checkGenerationValues(docType?.fields ?? [], values);
      const found = issuesByField(checked.issues);
      if (checked.issues.length) {
        setErrors(found);
        setTimeout(() => formRef.current && focusFirstFault(formRef.current, 'documents-generate-f', ordered, found), 0);
        return;
      }
      setErrors({});
      fields = checked.values;
    }
    // Reprise : des clés seulement ; un champ n'est déclaré repris que s'il porte encore la valeur préremplie.
    const fieldKeys = (activePlan?.fields ?? []).filter((l) => checked.has(lineKey(l)) && sameValue(fields?.[l.key], l.value)).map((l) => l.key);
    const answers = Object.fromEntries(asked.map((a) => [a.slot, a.date ? formatDateFr(written[a.slot]) : (written[a.slot] ?? '').trim()]).filter(([, v]) => v));
    // Une réponse écrite ici passe devant la même valeur reprise d'un autre document.
    const slotKeys = (activePlan?.slots ?? []).filter((l) => checked.has(lineKey(l)) && !(l.key in answers)).map((l) => l.key);
    const carryOver =
      activePlan && fieldKeys.length + slotKeys.length > 0
        ? { fromDocumentId: activePlan.fromDocumentId, ...(activePlan.fromVersionId ? { fromVersionId: activePlan.fromVersionId } : {}), fields: fieldKeys, slots: slotKeys }
        : undefined;
    inFlight.current = true;
    try {
      const r = await run(
        () =>
          call('documents.generate', {
            projectId: ctx.project.id,
            templateId: template.id,
            ...(documentId ? { documentId } : { title, ...(fields && Object.keys(fields).length ? { fields } : {}) }),
            ...(version ? { templateVersionId: version } : {}),
            ...(carryOver ? { carryOver } : {}),
            ...(restriction ? { restrictLists: restriction } : {}),
            ...(Object.keys(answers).length ? { written: answers } : {}),
          }),
        (g) => {
          // Mandat D-288, Doc-B3 (relecture R2, passage de la coordination) : les sections « à rédiger » sont dites à part des
          // valeurs vraiment absentes.
          const toWrite = g.report.missing.filter(isRedactionMissing).length;
          const absent = g.report.missing.length - toWrite;
          return `${g.document.item.ref} : version ${g.version.version} générée${absent ? ` — ${MOTS.valeursAbsentes(absent)}` : ''}${toWrite ? ` — ${MOTS.sectionsARediger(toWrite)}` : ''}${g.report.notices?.length ? ` — ${g.report.notices.join(' ')}` : ''}`;
        },
        (e) => {
          // Refus du serveur (borne, option inconnue, référence d'un autre projet…) : reportés sous les champs, saisie conservée.
          const found = issuesByField(e.issues);
          setErrors(found);
          if (Object.keys(found).length) setTimeout(() => formRef.current && focusFirstFault(formRef.current, 'documents-generate-f', ordered, found), 0);
        },
      );
      if (r) onDone(r.document.item.id);
    } finally {
      inFlight.current = false;
    }
  };

  return (
    <Modal
      title={documentId ? 'Régénérer le document' : 'Générer un document'}
      onClose={onClose}
      footer={
        <>
          <Button onClick={onClose}>Annuler</Button>
          {!none && (
            <Button variant="primary" type="submit" form="documents-generate" disabled={busy || !template || (!documentId && !title.trim())}>
              Générer
            </Button>
          )}
        </>
      }
    >
      <ErrorBanner error={error} />
      {templates.loading && !templates.data && <Spinner />}
      {none && (
        <div className="banner banner-warning" role="status" data-generate-none>
          <p>{onPrepare ? MOTS.aucunModele : MOTS.aucunModeleAilleurs}</p>
          {onPrepare && (
            <p>
              <Button variant="primary" onClick={() => onPrepare('generique.note_cadrage')}>
                {MOTS.creerNoteCadrage}
              </Button>{' '}
              <Button onClick={() => onPrepare()}>{MOTS.autreLivrable}</Button>
            </p>
          )}
          {onPrepare && <p className="small">{MOTS.aucunModeleSuite}</p>}
        </div>
      )}
      {/* NOV-01 : sans modèle prêt, ni liste vide ni titre grisé : seulement le chemin qui aboutit. */}
      {!none && (
      <form id="documents-generate" ref={formRef} onSubmit={submit} noValidate>
        <FormField label="Modèle" htmlFor="documents-generate-template" required>
          {/* Nom lu « Modèle » (sans la marque d'obligation) : la liste n'est pas l'enfant unique du champ. */}
          <select id="documents-generate-template" aria-labelledby="documents-generate-template-label" value={template?.id ?? ''} onChange={(e) => setChosen(e.target.value)} disabled={!!templateId}>
            {usable.map((t) => (
              <option key={t.id} value={t.id}>
                {t.name} (v{t.publishedVersion}, {t.typeLabel ?? t.typeKey})
              </option>
            ))}
          </select>
          {template && originLine(template) && (
            <p className="muted small" data-template-origin>
              {originLine(template)}
            </p>
          )}
          {mepWarning && (
            <p className="muted small" data-generate-signataires>
              {mepWarning}
            </p>
          )}
          {restriction &&
            (restrictNotes ?? []).map((n) => (
              <p key={n} className="muted small" data-generate-restriction>
                {n}
              </p>
            ))}
        </FormField>
        {gaps.length > 0 && (
          <p className="small" data-generate-sheet-gaps={gaps.length}>
            {MOTS.rubriquesVidesModele(gaps.map((g) => g.label))}{' '}
            <button type="button" className="link-button" onClick={() => void fillSheet()}>
              {MOTS.remplirFiche}
            </button>
          </p>
        )}
        {published.length > 1 && (
          <FormField label="Version du modèle" htmlFor="documents-generate-version" hint="Une version antérieure reste utilisable, par exemple pour un projet resté sur une ancienne version de méthode.">
            <select id="documents-generate-version" value={version} onChange={(e) => setVersion(e.target.value)}>
              <option value="">Dernière publiée (v{published[0]!.version})</option>
              {published.slice(1).map((v) => (
                <option key={v.id} value={v.id}>
                  Version {v.version} (publiée pour la méthode {v.validatedMethodVersion})
                </option>
              ))}
            </select>
          </FormField>
        )}
        {!documentId && (
          <FormField label="Titre du document" htmlFor="documents-generate-title" required>
            <input id="documents-generate-title" value={title} onChange={(e) => setTitle(e.target.value)} maxLength={500} disabled={!template} />
          </FormField>
        )}
        {template && (
          <ReusePanel
            modes={documentId ? ['none', 'previous'] : ['none', 'project', 'other_project']}
            mode={reuseMode}
            onMode={(m) => {
              setReuseMode(m);
              // Aucun état de l'ancien choix ne survit à un autre mode.
              setFromDocumentId(null);
              setFromProjectId(null);
            }}
            otherSources={otherSources.data ?? null}
            otherLoading={reuseMode === 'other_project' && otherSources.loading}
            fromProjectId={fromProjectId}
            onProject={(id) => {
              setFromProjectId(id);
              setFromDocumentId(null);
            }}
            documents={sources.data ?? []}
            fromDocumentId={fromDocumentId}
            onSource={setFromDocumentId}
            plan={activePlan}
            loading={reuseMode !== 'none' && sourceId !== null && planQuery.loading}
            error={reuseMode !== 'none' && sourceId !== null ? planQuery.error : null}
            checked={checked}
            onToggle={toggleLine}
            hiddenCount={hiddenCount}
          />
        )}
        {!documentId && ordered.length > 0 && (
          <>
            {Object.keys(errors).length > 0 && (
              <div className="banner banner-error" role="alert" data-generate-refusal>
                {refusalSummary(ordered, errors)}
              </div>
            )}
            <GenerationFields
              groups={groups}
              values={values}
              errors={errors}
              onChange={(key: string, v: FieldValue) => setValues((cur) => ({ ...cur, [key]: v }))}
              referenceOptions={referenceOptions}
              idPrefix="documents-generate-f"
              notes={reuseNotes}
            />
          </>
        )}
        {asked.length > 0 && (
          <fieldset className="form-section" data-generate-written>
            <legend>{MOTS.aEcrire}</legend>
            <p className="muted small">{documentId ? MOTS.aEcrireEncore : MOTS.aEcrireAide}</p>
            <div className="form-grid">
              {asked.map((a) => {
                const id = `documents-generate-w-${a.slot}`;
                return (
                  <FormField key={a.slot} label={a.label} htmlFor={id} hint={a.hint}>
                    <input id={id} type={a.date ? 'date' : 'text'} maxLength={a.date ? undefined : WRITTEN_MAX} value={written[a.slot] ?? ''} onChange={(e) => setWritten((cur) => ({ ...cur, [a.slot]: e.target.value }))} />
                  </FormField>
                );
              })}
            </div>
          </fieldset>
        )}
        <p className="muted small">
          {MOTS.generationAide} Une valeur absente est signalée dans le
          document et dans le compte rendu, jamais inventée. {documentId ? 'Une nouvelle version est créée ; les précédentes sont conservées.' : ''}
        </p>
      </form>
      )}
    </Modal>
  );
}
