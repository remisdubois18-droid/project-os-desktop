/**
 * Barre « Correspondances enregistrées » de l'étape « Correspondances » de l'assistant d'import (UC-06, P4a) :
 * « Enregistrer sous… » mémorise les destinations par **nom de colonne** (projet et type d'objet) ; « Appliquer… » les
 * reporte sur le fichier ouvert, en signalant les colonnes manquantes ou nouvelles (rien n'est deviné).
 */
import { useEffect, useState } from 'react';
import type { ImportPreview, ImportSavedMapping, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import { appliedWarnings, applySavedMapping, entriesFromColumns, savedSourceSettings, settingsFromSaved } from '../../../core/imports/saved-mappings';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';

export function SavedMappingBar({
  preview,
  settings,
  busy,
  target,
  sourcePath,
  typeKey,
  onApply,
}: {
  preview: ImportPreview;
  settings: ImportSettings;
  busy: boolean;
  target: ImportTarget | null;
  sourcePath: string;
  typeKey: string;
  onApply: (s: ImportSettings) => void;
}) {
  const projectId = preview.project.id;
  const [saved, setSaved] = useState<ImportSavedMapping[]>([]);
  const [chosen, setChosen] = useState('');
  const [name, setName] = useState('');
  const [warnings, setWarnings] = useState<string[]>([]);
  const [notice, setNotice] = useState('');
  const [error, setError] = useState<ApiError | null>(null);
  const [working, setWorking] = useState(false);

  const reload = async (select?: string) => {
    if (!projectId) return;
    try {
      const list = await call('imports.mappings.list', { projectId, typeKey });
      setSaved(list);
      setChosen(select ?? ((cur) => (list.some((m) => m.id === cur) ? cur : (list[0]?.id ?? '')))(chosen));
    } catch (e) {
      setError(toApiError(e));
    }
  };
  useEffect(() => {
    void reload();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [projectId, typeKey]);

  if (!projectId) {
    return (
      <div className="imports-saved" data-imports="correspondances-enregistrees">
        <h3>Correspondances enregistrées</h3>
        <p className="small muted">Disponibles pour un projet existant : elles sont enregistrées avec le projet.</p>
      </div>
    );
  }

  const run = async (fn: () => Promise<void>) => {
    setWorking(true);
    setError(null);
    setNotice('');
    try {
      await fn();
    } catch (e) {
      setError(toApiError(e));
    } finally {
      setWorking(false);
    }
  };

  const save = () =>
    run(async () => {
      const mapping = await call('imports.mappings.save', {
        projectId,
        typeKey,
        name: name.trim(),
        entries: entriesFromColumns(preview.columns.map((c) => ({ header: c.header, target: c.target }))),
        ...(settings.valueMappings && Object.keys(settings.valueMappings).length ? { valueMappings: settings.valueMappings } : {}),
        ...(preview.source.format === 'xlsx' && preview.source.sheet ? { sheet: preview.source.sheet } : {}),
        ...(settings.encoding && settings.encoding !== 'auto' ? { encoding: settings.encoding } : {}),
        ...(settings.delimiter && settings.delimiter !== 'auto' ? { delimiter: settings.delimiter } : {}),
      });
      setName('');
      setWarnings([]);
      setNotice(`Correspondance « ${mapping.name} » enregistrée.`);
      await reload(mapping.id);
    });

  const apply = () =>
    run(async () => {
      const m = saved.find((x) => x.id === chosen);
      if (!m || !target) return;
      // Les réglages de lecture enregistrés (feuille, encodage, séparateur) déterminent les en-têtes : on les applique d'abord.
      const reading = savedSourceSettings(m);
      const differs =
        (reading.sheet !== undefined && reading.sheet !== preview.source.sheet) ||
        (reading.delimiter !== undefined && reading.delimiter !== (settings.delimiter ?? preview.source.delimiter)) ||
        (reading.encoding !== undefined && reading.encoding !== (settings.encoding ?? preview.source.encoding));
      const basis = differs ? await call('imports.preview', { target, sourcePath: sourcePath.trim(), typeKey, settings: reading }) : preview;
      const applied = applySavedMapping(m.entries, basis.columns.map((c) => c.header), basis.targets.map((t) => t.key));
      setWarnings(appliedWarnings(applied));
      setNotice(`Correspondance « ${m.name} » appliquée.`);
      onApply(settingsFromSaved(m, applied));
    });

  const remove = () =>
    run(async () => {
      const m = saved.find((x) => x.id === chosen);
      if (!m) return;
      await call('imports.mappings.delete', { projectId, id: m.id });
      setWarnings([]);
      setNotice(`Correspondance « ${m.name} » supprimée.`);
      await reload('');
    });

  const disabled = busy || working;
  return (
    <div className="imports-saved" data-imports="correspondances-enregistrees">
      <h3>Correspondances enregistrées</h3>
      <p className="small muted">Mémorisent la destination de chaque colonne par son nom, pour le prochain export du même type. Une colonne absente ou nouvelle est signalée, jamais devinée.</p>
      <ErrorBanner error={error} />
      <div className="imports-saved-row">
        <label htmlFor="imports-saved-choice">Correspondance enregistrée</label>
        <select id="imports-saved-choice" value={chosen} onChange={(e) => setChosen(e.target.value)} disabled={disabled || saved.length === 0}>
          {saved.length === 0 && <option value="">Aucune correspondance enregistrée</option>}
          {saved.map((m) => (
            <option key={m.id} value={m.id}>
              {m.name}
            </option>
          ))}
        </select>
        <Button onClick={() => void apply()} disabled={disabled || !chosen}>
          Appliquer…
        </Button>
        <Button onClick={() => void remove()} disabled={disabled || !chosen}>
          Supprimer
        </Button>
      </div>
      <div className="imports-saved-row">
        <label htmlFor="imports-saved-name">Nom de la correspondance</label>
        <input id="imports-saved-name" value={name} onChange={(e) => setName(e.target.value)} maxLength={120} placeholder="Ex. Export mensuel" />
        <Button onClick={() => void save()} disabled={disabled || !name.trim()}>
          Enregistrer sous…
        </Button>
      </div>
      {notice && (
        <p className="small" role="status">
          {notice}
        </p>
      )}
      {warnings.length > 0 && (
        <ul className="small imports-saved-warnings" role="alert">
          {warnings.map((w) => (
            <li key={w}>{w}</li>
          ))}
        </ul>
      )}
    </div>
  );
}
