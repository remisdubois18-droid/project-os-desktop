/**
 * Barre « Correspondances enregistrées » de l'étape « Correspondances » de l'assistant d'import (UC-06, P4a) :
 * « Enregistrer sous… » mémorise les destinations par **nom de colonne** (projet et type d'objet) ; « Appliquer… » les
 * reporte sur le fichier ouvert, en signalant les colonnes manquantes ou nouvelles (rien n'est deviné).
 */
import { useEffect, useState } from 'react';
import type { ImportPreview, ImportSavedMapping, ImportSettings, ImportTarget } from '../../../core/contracts/api/imports';
import { appliedWarnings, applySavedMapping, entriesFromColumns, readableSource, savedSourceSettings, settingsFromSaved } from '../../../core/imports/saved-mappings';
import { call, toApiError, type ApiError } from '../../api/client';
import { Button, ErrorBanner } from '../../components/ui';
import { plural } from '../../components/text';
import { applyToolProfile, TOOL_PROFILES } from '../../../core/imports/profiles';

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
      const { reading, warnings: sourceWarnings } = readableSource(savedSourceSettings(m), preview.source);
      const differs =
        (reading.sheet !== undefined && reading.sheet !== preview.source.sheet) ||
        (reading.delimiter !== undefined && reading.delimiter !== (settings.delimiter ?? preview.source.delimiter)) ||
        (reading.encoding !== undefined && reading.encoding !== (settings.encoding ?? preview.source.encoding));
      const basis = differs ? await call('imports.preview', { target, sourcePath: sourcePath.trim(), typeKey, settings: reading }) : preview;
      const applied = applySavedMapping(m.entries, basis.columns.map((c) => c.header), basis.targets.map((t) => t.key));
      setWarnings([...sourceWarnings, ...appliedWarnings(applied)]);
      setNotice(`Correspondance « ${m.name} » appliquée.`);
      onApply({ ...settingsFromSaved(m, applied), ...(reading.sheet !== undefined ? { sheet: reading.sheet } : {}) });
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

/**
 * Menu « Profil d'outil » (CONN-S1a) : pré-remplit les correspondances d'après l'export d'un outil de gestion de projet.
 * C'est une suggestion : chaque destination reste modifiable, une colonne non reconnue n'est pas importée.
 */
export function ToolProfileBar({ preview, settings, busy, onApply }: { preview: ImportPreview; settings: ImportSettings; busy: boolean; onApply: (s: ImportSettings) => void }) {
  const [chosen, setChosen] = useState('');
  const [notice, setNotice] = useState('');
  const [unrecognized, setUnrecognized] = useState<string[]>([]);
  const apply = () => {
    const profile = TOOL_PROFILES.find((p) => p.key === chosen);
    if (!profile) return; // entrée neutre : aucun profil n'est appliqué sans choix explicite
    const applied = applyToolProfile(profile, preview.columns.map((c) => c.header), preview.targets);
    const valueMappings = { ...(settings.valueMappings ?? {}) };
    if (applied.valueMappings.state) valueMappings.state = { ...(valueMappings.state ?? {}), ...applied.valueMappings.state };
    setUnrecognized(applied.unrecognized);
    setNotice(`Profil « ${profile.label} » appliqué : ${plural(applied.mapping.filter(Boolean).length, 'colonne reconnue', 'colonnes reconnues')} sur ${applied.mapping.length}.`);
    onApply({ ...settings, mapping: applied.mapping, ...(applied.mapping.includes('externalKey') ? { externalSource: applied.source } : {}), ...(Object.keys(valueMappings).length ? { valueMappings } : {}) });
  };
  return (
    <div className="imports-saved" data-imports="profil-outil">
      <h3>Profil d’outil</h3>
      <p>Choisissez l’outil d’où vient le fichier : ses colonnes reçoivent une destination proposée, que vous pouvez modifier. Rien n’est renvoyé à l’outil.</p>
      <p className="small">Vérifiez les noms de colonnes avant d’importer.</p>
      <p className="small">
        Un élément déjà présent est retrouvé d’abord par le numéro de ticket de l’outil (« Clé externe »), puis par la référence Project OS, puis par le titre. Le numéro de ticket n’est connu que des
        éléments importés avec lui. Pour un élément créé avant, ou à la main, un titre modifié crée un doublon, annulable par lot.
      </p>
      <div className="imports-saved-row">
        <label htmlFor="imports-profile-choice">Profil d’outil</label>
        <select id="imports-profile-choice" value={chosen} onChange={(e) => setChosen(e.target.value)} disabled={busy}>
          <option value="">— Choisir un outil —</option>
          {TOOL_PROFILES.map((p) => (
            <option key={p.key} value={p.key}>
              {p.label}
            </option>
          ))}
        </select>
        <Button onClick={apply} disabled={busy || !chosen}>
          Appliquer le profil
        </Button>
      </div>
      {notice && (
        <p className="small" role="status">
          {notice}
        </p>
      )}
      {unrecognized.length > 0 && (
        <p className="small imports-saved-warnings" role="alert">
          Colonnes non reconnues, non importées tant que vous ne choisissez pas leur destination : {unrecognized.map((h) => `« ${h} »`).join(', ')}.
        </p>
      )}
    </div>
  );
}
