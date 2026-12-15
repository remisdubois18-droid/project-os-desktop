/**
 * Panneau de premier choix du modèle de menu (UI-08, lot UI ; chantier U ; ADR-U1 v3 §6.1) : affiché tant que le
 * compte courant n'a aucune disposition de menu enregistrée, quand il peut en enregistrer une. Choix explicite entre
 * les modèles proposés (« Personne seule », « Essentiel », « Complet », modèles d'équipe) avec l'aperçu réel des
 * rubriques de chacun ; « Personne seule » est conseillé pour débuter dans un espace individuel (A1). Jamais bloquant : « Décider plus tard » écarte le panneau pour ce compte
 * sur cette ouverture, le modèle par défaut s'applique alors. Le choix est enregistré par `ui.adoptTemplate` (sur le
 * poste en mode « poste », comme « Personnaliser le menu ») — jamais `localStorage`.
 * Compacté en tranche D (CH-76) : l'aperçu de chaque modèle est replié par défaut (« Aperçu des rubriques », ouverture
 * au clic) pour borner la hauteur du panneau — le contenu repoussait ~500 px (voir `MenuModelChoice.css`).
 */
import { useEffect, useState } from 'react';
import './MenuModelChoice.css';
import type { UiTemplate } from '../../../core/contracts/api/ui';
import type { MenuLayout } from '../../../core/ui/layout';
import { resolveMenu, type AvailableEntry, type EntryRight, type ResolvedGroup } from '../../../core/ui/resolve';
import { providedMenu } from '../../../core/ui/templates';
import { callIfAllowed } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { Badge, Button } from '../../components/ui';
import type { Preferences } from './usePreferences';

/** Un modèle proposé au premier choix (fourni ou d'équipe), avec sa disposition de menu quand elle existe. */
export interface ModelCandidate {
  ref: string;
  name: string;
  kind: 'provided' | 'team';
  menu: MenuLayout | null;
}

/**
 * Modèles du premier choix : ceux de `ui.listTemplates` (fournis d'abord — « Personne seule », « Essentiel »,
 * « Complet » —, puis les modèles d'équipe proposés par l'espace) ; « Personne seule » n'est pas proposé dans un espace
 * d'équipe ; repli sur les modèles fournis si la liste n'est pas lisible (droit refusé — ils restent adoptables).
 */
const PROVIDED_NAMES: Record<string, string> = { 'personne-seule': 'Personne seule', essentiel: 'Essentiel', complet: 'Complet' };
const PROVIDED_ORDER = ['personne-seule', 'essentiel', 'complet'];

export function modelCandidates(templates: UiTemplate[] | null, team: boolean): ModelCandidate[] {
  if (!templates || templates.length === 0) {
    return (PROVIDED_ORDER as ('personne-seule' | 'essentiel' | 'complet')[])
      .filter((ref) => !team || ref !== 'personne-seule')
      .map((ref) => ({ ref, name: PROVIDED_NAMES[ref]!, kind: 'provided', menu: providedMenu(ref) }));
  }
  const order = (t: UiTemplate) => (t.kind === 'provided' ? PROVIDED_ORDER.indexOf(t.ref) : PROVIDED_ORDER.length);
  return templates
    .filter((t) => (t.kind === 'provided' && !(team && t.ref === 'personne-seule')) || t.kind === 'team')
    .sort((a, b) => order(a) - order(b))
    .map((t) => ({ ref: t.ref, name: t.name, kind: t.kind, menu: t.menu }));
}

/** Aperçu des rubriques d'un modèle : groupes et entrées du menu tel qu'il s'affichera (droits du compte compris). */
export function previewOf(menu: MenuLayout | null, available: AvailableEntry[], right: (key: string) => EntryRight): ResolvedGroup[] {
  return menu ? resolveMenu(menu, available, right).groups : [];
}

/**
 * Le panneau s'affiche : compte lu, qui peut enregistrer une disposition, aucune disposition de menu enregistrée et
 * choix non écarté pour ce compte (`dismissed`, propre à l'ouverture de l'espace). Un compte qui ne peut pas
 * enregistrer n'est pas sollicité : sa raison est déjà lisible dans « Personnaliser le menu ».
 */
export function showModelChoice(
  prefs: Pick<Preferences, 'loading' | 'canSave' | 'accountKey' | 'saved'>,
  dismissed: ReadonlySet<string>,
): boolean {
  return !prefs.loading && prefs.canSave && !!prefs.accountKey && !prefs.saved('menu') && !dismissed.has(prefs.accountKey);
}

export function MenuModelChoice({
  prefs,
  available,
  right = () => 'yes',
  onClose,
}: {
  prefs: Preferences;
  available: AvailableEntry[];
  right?: (key: string) => EntryRight;
  onClose: () => void;
}) {
  const toast = useToast();
  const [templates, setTemplates] = useState<UiTemplate[] | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    void callIfAllowed('ui.listTemplates', undefined).then(
      (r) => setTemplates(r?.templates ?? []),
      () => setTemplates([]),
    );
  }, []);

  const candidates = modelCandidates(templates, prefs.team);
  // Conseillé pour débuter : « Personne seule » pour une personne seule, « Essentiel » en équipe.
  const recommended = prefs.team ? 'essentiel' : 'personne-seule';
  const disabled = busy || !prefs.canSave;

  const choose = async (c: ModelCandidate) => {
    setBusy(true);
    try {
      await prefs.adopt(c.ref);
      toast.success(`Modèle « ${c.name} » appliqué`);
      onClose();
    } catch (e) {
      toast.error('Impossible d’enregistrer votre choix', [String((e as Error).message)]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <section className="card model-choice" data-testid="menu-model-choice" aria-labelledby="menu-model-choice-h">
      <div className="model-choice-head">
        <h2 id="menu-model-choice-h">Choisissez votre menu</h2>
        <Button variant="ghost" size="sm" disabled={busy} onClick={onClose}>
          Décider plus tard
        </Button>
      </div>
      <p className="muted">
        {prefs.team ? '' : '« Personne seule » garde l’essentiel et range les réglages sous « Réglages et outils » ; '}« Essentiel » ne garde que les rubriques de chaque jour ;
        « Complet » affiche tout. Vous pourrez changer ce choix par « Personnaliser le menu », en bas du menu.
      </p>
      {!prefs.canSave && prefs.cannotSaveReason && <div className="banner banner-warning">{prefs.cannotSaveReason}</div>}
      {prefs.savedOn === 'station' && (
        <p className="muted small">Ce poste est synchronisé avec un autre compte : vos réglages d’affichage sont gardés sur ce poste seulement.</p>
      )}
      <ul className="model-choice-list">
        {candidates.map((c) => {
          const preview = previewOf(c.menu, available, right);
          return (
            <li key={c.ref} className="model-choice-model" data-model={c.ref}>
              <span className="model-choice-name">
                {c.name} {c.ref === recommended && <Badge tone="info">Conseillé pour débuter</Badge>}
                {c.kind === 'team' && <Badge>Modèle d’équipe</Badge>}
              </span>
              {/* Aperçu réel du modèle, replié par défaut (CH-76) : ouverture au clic, droits du compte reflétés. */}
              <details className="model-choice-preview">
                <summary>Aperçu des rubriques</summary>
                {preview.length > 0 ? (
                  <ul className="plain-list small">
                    {preview.map((g) => (
                      <li key={g.key}>
                        <strong>{g.label}</strong> : {g.entries.map((e) => e.label).join(', ')}
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="muted small">Ce modèle ne range pas le menu.</p>
                )}
              </details>
              <Button
                variant={c.ref === recommended ? 'primary' : 'secondary'}
                size="sm"
                className="model-choice-choose"
                disabled={disabled}
                onClick={() => void choose(c)}
              >
                {`Choisir « ${c.name} »`}
              </Button>
            </li>
          );
        })}
      </ul>
      <p className="muted small model-choice-note">
        Le modèle choisi règle aussi la page « Mon travail ». « Toutes les rubriques », « Aide », votre compte et les alertes restent accessibles avec chaque
        modèle.
      </p>
    </section>
  );
}
