/**
 * « Suivi agile » dans l'onglet « Types d'objets » du brouillon de méthode (emplacement `studioInserts`, BAO-19, étape 1).
 * La personne choisit le type sprint, le type et le champ des points, le champ qui relie un élément à son sprint, l'unité et la
 * fenêtre de vélocité (valeurs d'exemple, modifiables). Le brouillon complet est calculé par `insertAgileBlock` (validé par
 * `validateMethodDefinition`) puis transmis à `apply` : rien n'est enregistré avant « Enregistrer ».
 */
import { useMemo, useState } from 'react';
import { resolveAgileConfig, type AgileConfig } from '../../../core/agile/config';
import { agileChoices, insertAgileBlock, otherCarriers, removeAgileBlock } from '../../../core/agile/insert';
import { findType } from '../../../core/domain/method-model';
import { Button } from '../../components/ui';
import type { StudioDraftContext } from '../types';

/** Valeurs d'exemple proposées au premier remplissage : à modifier par la personne, aucune n'est une règle. */
const EXAMPLE_UNIT = 'points';
const EXAMPLE_WINDOW = 3;

export function AgileStudioInsert({ draft, apply }: StudioDraftContext) {
  const state = resolveAgileConfig(draft);
  const raw = draft.modules?.agile as Partial<AgileConfig> | undefined;
  const first = Array.isArray(raw?.items) ? raw!.items[0] : undefined;
  const [open, setOpen] = useState(false);
  const [sprintType, setSprintType] = useState<string>(typeof raw?.sprintType === 'string' ? raw.sprintType : '');
  const [typeKey, setTypeKey] = useState<string>(first?.typeKey ?? '');
  const [pointsField, setPointsField] = useState<string>(first?.pointsField ?? '');
  const [sprintField, setSprintField] = useState<string>(first?.sprintField ?? '');
  const [versionType, setVersionType] = useState<string>(typeof raw?.versionType === 'string' ? raw.versionType : '');
  const [versionField, setVersionField] = useState<string>(first?.versionField ?? '');
  // Champ de version des autres porteurs : choisi ici, jamais deviné (un type peut viser la version par plusieurs champs).
  const [otherVersion, setOtherVersion] = useState<Record<string, string>>(() => Object.fromEntries(otherCarriers(draft).map((c) => [c.typeKey, c.versionField ?? ''])));
  const [unit, setUnit] = useState<string>(typeof raw?.unit === 'string' ? raw.unit : EXAMPLE_UNIT);
  const [windowSize, setWindowSize] = useState<string>(String(typeof raw?.velocityWindow === 'number' ? raw.velocityWindow : EXAMPLE_WINDOW));
  // Les types porteurs déjà déclarés au-delà du premier sont gardés tels quels : listés à l'écran et retirés des choix.
  const others = useMemo(() => otherCarriers(draft), [draft]);
  const choices = agileChoices(draft, sprintType, typeKey, others.map((c) => c.typeKey), versionType);
  const ready = !!(sprintType && typeKey && pointsField && sprintField);
  const result = useMemo(() => {
    if (!ready) return null;
    const kept = others.map(({ versionField: _before, ...c }) => ({ ...c, ...(versionType && otherVersion[c.typeKey] ? { versionField: otherVersion[c.typeKey] } : {}) }));
    const config: AgileConfig = {
      sprintType,
      items: [{ typeKey, pointsField, sprintField, ...(versionType && versionField ? { versionField } : {}) }, ...kept],
      ...(versionType ? { versionType } : {}),
      unit: unit.trim(),
      velocityWindow: Number(windowSize),
    };
    return insertAgileBlock(draft, config);
  }, [draft, otherVersion, ready, others, sprintType, typeKey, pointsField, sprintField, versionType, versionField, unit, windowSize]);

  return (
    <details className="packs-insert" open={open} onToggle={(e) => setOpen((e.target as HTMLDetailsElement).open)}>
      <summary>Suivi agile (sprints et points)</summary>
      {open && (
        <div className="studio-panel">
          <p className="muted small">
            Déclarez quel type est le sprint et quels éléments portent des points : la rubrique « Suivi des sprints » des projets de cette méthode affichera les totaux, la
            vélocité et le burndown. Rien n’est enregistré avant « Enregistrer le brouillon ».
          </p>
          {state.source === 'method' && state.issues.length > 0 && (
            <div className="banner banner-error" role="alert">
              <strong>Ces réglages sont à corriger : la rubrique « Suivi des sprints » reste masquée.</strong>
              <ul>
                {state.issues.map((i, n) => (
                  <li key={n}>{i.message}</li>
                ))}
              </ul>
            </div>
          )}
          <div className="studio-grid">
            <div className="studio-label">
              <label htmlFor="agile-sprint-type">Type qui représente le sprint</label>
              <select id="agile-sprint-type" value={sprintType} onChange={(e) => { setSprintType(e.target.value); setSprintField(''); }}>
                <option value="">— choisir —</option>
                {choices.sprintTypes.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor="agile-item-type">Type qui porte les points</label>
              <select id="agile-item-type" value={typeKey} onChange={(e) => { setTypeKey(e.target.value); setPointsField(''); setSprintField(''); setVersionField(''); }}>
                <option value="">— choisir —</option>
                {choices.itemTypes.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor="agile-points-field">Champ des points (nombre)</label>
              <select id="agile-points-field" value={pointsField} onChange={(e) => setPointsField(e.target.value)} disabled={!typeKey}>
                <option value="">— choisir —</option>
                {choices.pointsFields.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor="agile-sprint-field">Champ qui relie l’élément à son sprint</label>
              <select id="agile-sprint-field" value={sprintField} onChange={(e) => setSprintField(e.target.value)} disabled={!typeKey || !sprintType}>
                <option value="">— choisir —</option>
                {choices.sprintFields.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor="agile-version-type">Type qui représente la version (facultatif)</label>
              <select id="agile-version-type" value={versionType} onChange={(e) => { setVersionType(e.target.value); setVersionField(''); setOtherVersion({}); }} disabled={!typeKey}>
                <option value="">— aucun —</option>
                {choices.versionTypes.map((t) => (
                  <option key={t.key} value={t.key}>{t.label}</option>
                ))}
                {versionType !== '' && !choices.versionTypes.some((t) => t.key === versionType) && <option value={versionType}>{findType(draft, versionType)?.label ?? versionType}</option>}
              </select>
            </div>
            <div className="studio-label">
              <label htmlFor="agile-version-field">Champ qui relie l’élément à sa version</label>
              <select id="agile-version-field" value={versionField} onChange={(e) => setVersionField(e.target.value)} disabled={!typeKey || !versionType}>
                <option value="">— choisir —</option>
                {choices.versionFields.map((f) => (
                  <option key={f.key} value={f.key}>{f.label}</option>
                ))}
              </select>
            </div>
            {versionType !== '' &&
              others.map((c) => {
                const type = findType(draft, c.typeKey);
                return (
                  <div className="studio-label" key={c.typeKey}>
                    <label htmlFor={`agile-version-field-${c.typeKey}`}>Champ de version de « {type?.label ?? c.typeKey} »</label>
                    <select id={`agile-version-field-${c.typeKey}`} value={otherVersion[c.typeKey] ?? ''} onChange={(e) => setOtherVersion({ ...otherVersion, [c.typeKey]: e.target.value })}>
                      <option value="">— aucun : non compté dans les versions —</option>
                      {type?.fields.filter((f) => f.type === 'reference' && f.refType === versionType).map((f) => (
                        <option key={f.key} value={f.key}>{f.label}</option>
                      ))}
                    </select>
                  </div>
                );
              })}
            <div className="studio-label">
              <label htmlFor="agile-unit">Unité affichée (exemple, modifiable)</label>
              <input id="agile-unit" value={unit} maxLength={20} onChange={(e) => setUnit(e.target.value)} />
            </div>
            <div className="studio-label">
              <label htmlFor="agile-window">Sprints terminés pris dans la vélocité moyenne (exemple, modifiable)</label>
              <input id="agile-window" type="number" min={1} max={50} step={1} value={windowSize} onChange={(e) => setWindowSize(e.target.value)} />
            </div>
          </div>
          {others.length > 0 && (
            <p className="muted small" data-agile="autres-porteurs">
              Autres types qui portent des points, déjà déclarés et conservés avec leurs points et leur sprint :{' '}
              {others.map((c) => findType(draft, c.typeKey)?.label ?? c.typeKey).join(', ')}. Pour les changer, retirez le suivi agile puis réécrivez-le.
            </p>
          )}
          {typeKey && sprintType && choices.sprintFields.length === 0 && (
            <p className="muted small">Ce type n’a aucun champ « référence » vers le type sprint choisi : ajoutez-en un dans ses champs.</p>
          )}
          {result && (
            <div role="status" aria-live="polite">
              {result.definition ? (
                <Button variant="primary" onClick={() => { apply(result.definition!); setOpen(false); }}>
                  Écrire le suivi agile dans le brouillon
                </Button>
              ) : (
                <div className="banner banner-error" role="alert">
                  <strong>Écriture impossible :</strong>
                  <ul>
                    {result.issues.map((i, n) => (
                      <li key={n}>{i.message}</li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          )}
          {raw !== undefined && (
            <Button onClick={() => { apply(removeAgileBlock(draft)); setOpen(false); }}>Retirer le suivi agile du brouillon</Button>
          )}
        </div>
      )}
    </details>
  );
}
