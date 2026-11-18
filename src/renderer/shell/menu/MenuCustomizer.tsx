/**
 * « Personnaliser le menu » (chantier U, lot U3 ; R-50 Q3, R-51) : partir d'un modèle (« Personne seule », « Essentiel »,
 * « Complet », modèle d'équipe proposé), ranger les rubriques par groupes, les retirer du menu (elles restent dans « Toutes les rubriques »),
 * choisir l'écran d'arrivée ; revenir au modèle ; publier sa disposition comme modèle d'équipe (droit d'administration,
 * espace d'équipe seulement : la section n'a aucun sens pour une personne seule, A1).
 * « Toutes les rubriques », « Aide », le compte et « Changer d'espace » ne se personnalisent pas (jamais masqués).
 */
import { useEffect, useState } from 'react';
import type { UiTemplate } from '../../../core/contracts/api/ui';
import type { MenuLayout } from '../../../core/ui/layout';
import type { AvailableEntry } from '../../../core/ui/resolve';
import { FIXED_BOTTOM, OTHER_GROUP } from '../../../core/ui/templates';
import { call } from '../../api/client';
import { callIfAllowed } from '../../components/permissions';
import { useToast } from '../../components/toast';
import { focusField, useDirtyGuard } from '../../components/leave-guard';
import { Button, ConfirmClose, FormField, Modal } from '../../components/ui';
import { canPublishTeamTemplate, type Preferences } from './usePreferences';
import { ThemeChoicePanel } from '../theme-panel';

export interface Draft {
  groups: { key: string; label: string; entries: string[] }[];
  hidden: Set<string>;
  landing: string;
}

export function toDraft(layout: MenuLayout, available: AvailableEntry[]): Draft {
  const fixed = new Set<string>(FIXED_BOTTOM);
  const keys = new Set(available.map((e) => e.key));
  const groups = layout.groups.map((g) => ({ ...g, entries: g.entries.filter((k) => keys.has(k) && !fixed.has(k)) }));
  const placed = new Set(groups.flatMap((g) => g.entries));
  const others = available.filter((e) => !placed.has(e.key) && !fixed.has(e.key)).map((e) => e.key);
  if (others.length) {
    const g = groups.find((x) => x.key === OTHER_GROUP.key);
    if (g) g.entries.push(...others);
    else groups.push({ ...OTHER_GROUP, entries: others });
  }
  return { groups, hidden: new Set(layout.hidden), landing: layout.landing };
}

/** Empreinte d'un brouillon : sert à savoir s'il y a une saisie non enregistrée (l'ordre des retraits ne compte pas). */
const signatureOf = (d: Draft): string => JSON.stringify({ groups: d.groups, hidden: [...d.hidden].sort(), landing: d.landing });

/**
 * Disposition à enregistrer depuis le brouillon. Une rubrique que l'application ne connaît pas (extension retirée) reste dans
 * son groupe, après les autres (`layout.ts` : une clé inconnue est acceptée et conservée) ; un groupe retiré l'emporte avec lui.
 */
export function layoutFromDraft(menu: MenuLayout, d: Draft, available: AvailableEntry[]): MenuLayout {
  const keys = new Set(available.map((e) => e.key));
  const fixed = new Set<string>(FIXED_BOTTOM);
  const unknown = (key: string) => menu.groups.find((g) => g.key === key)?.entries.filter((k) => !keys.has(k) && !fixed.has(k)) ?? [];
  return {
    ...menu,
    groups: d.groups.filter((g) => g.entries.length > 0 || g.key !== OTHER_GROUP.key).map((g) => ({ ...g, entries: [...g.entries, ...unknown(g.key).filter((k) => !g.entries.includes(k))] })),
    hidden: [...d.hidden],
    landing: d.landing,
    known: available.map((e) => e.key),
  };
}

export function MenuCustomizer({ prefs, available, onClose }: { prefs: Preferences; available: AvailableEntry[]; onClose: () => void }) {
  const toast = useToast();
  const [draft, setDraft] = useState<Draft>(() => toDraft(prefs.menu, available));
  const [initial] = useState(() => signatureOf(draft));
  /** Demande « Quitter sans enregistrer ? » : ouverte quand on ferme avec une saisie que personne n'a enregistrée. */
  const [confirmExit, setConfirmExit] = useState(false);
  const [templates, setTemplates] = useState<UiTemplate[]>([]);
  const [canPublish, setCanPublish] = useState(false);
  const [teamName, setTeamName] = useState('');
  const [busy, setBusy] = useState(false);
  /** Groupe sans nom que la personne a tenté d'enregistrer : l'erreur reste à côté du champ jusqu'à ce qu'il soit nommé. */
  const [unnamed, setUnnamed] = useState<string | null>(null);
  // Fermeture de la fenêtre : la saisie non enregistrée est déclarée aux gardes communes (V2-6, D-9 d'AUD-8).
  useDirtyGuard(() => signatureOf(draft) !== initial);
  const label = (key: string) => available.find((e) => e.key === key)?.label ?? key;

  useEffect(() => {
    void callIfAllowed('ui.listTemplates', undefined).then((r) => setTemplates(r?.templates ?? []), () => setTemplates([]));
    void canPublishTeamTemplate().then(setCanPublish, () => setCanPublish(false));
  }, []);

  const layoutOf = (d: Draft): MenuLayout => layoutFromDraft(prefs.menu, d, available);

  const run = async (fn: () => Promise<void>, done: string) => {
    setBusy(true);
    try {
      await fn();
      toast.success(done);
      onClose();
    } catch (e) {
      toast.error('Impossible de modifier votre menu', [String((e as Error).message)]);
    } finally {
      setBusy(false);
    }
  };

  const moveEntry = (gi: number, ei: number, delta: number) => {
    const groups = draft.groups.map((g) => ({ ...g, entries: [...g.entries] }));
    const entries = groups[gi]!.entries;
    const [k] = entries.splice(ei, 1);
    entries.splice(ei + delta, 0, k!);
    setDraft({ ...draft, groups });
  };
  const moveToGroup = (key: string, toKey: string) => {
    const groups = draft.groups.map((g) => ({ ...g, entries: g.entries.filter((k) => k !== key) }));
    groups.find((g) => g.key === toKey)?.entries.push(key);
    setDraft({ ...draft, groups });
  };
  const toggleHidden = (key: string, hide: boolean) => {
    const hidden = new Set(draft.hidden);
    if (hide) hidden.add(key);
    else hidden.delete(key);
    setDraft({ ...draft, hidden });
  };
  const addGroup = () => {
    let n = 1;
    while (draft.groups.some((g) => g.key === `groupe-${n}`)) n++;
    setDraft({ ...draft, groups: [...draft.groups, { key: `groupe-${n}`, label: `Nouveau groupe ${n}`, entries: [] }] });
  };

  const disabled = busy || !prefs.canSave;
  const requestClose = () => (signatureOf(draft) === initial ? onClose() : setConfirmExit(true));
  /** Un groupe sans nom est refusé par le serveur (« Paramètres invalides. ») : il est dit ici, à côté du champ. */
  const saveMenu = () => {
    const blank = draft.groups.find((g) => g.label.trim() === '');
    if (blank) {
      setUnnamed(blank.key);
      focusField(`menu-group-${blank.key}-label`);
      return;
    }
    void run(() => prefs.save('menu', layoutOf(draft)), 'Menu enregistré');
  };
  return (
    <>
    <Modal
      title="Personnaliser le menu"
      onClose={requestClose}
      wide
      footer={
        <>
          <Button className="footer-left" disabled={disabled} onClick={() => void run(() => prefs.reset('menu'), 'Menu revenu au modèle')}>
            Revenir au modèle
          </Button>
          <Button onClick={requestClose}>Annuler</Button>
          <Button variant="primary" disabled={disabled} onClick={saveMenu}>
            Enregistrer le menu
          </Button>
        </>
      }
    >
      {!prefs.canSave && prefs.cannotSaveReason && <div className="banner banner-warning">{prefs.cannotSaveReason}</div>}
      {prefs.savedOn === 'station' && (
        <p className="muted small">Ce poste est synchronisé avec un autre compte : vos réglages d’affichage sont gardés sur ce poste seulement. Ceux de l’espace individuel n’y sont pas repris.</p>
      )}
      {/* UI-SOMBRE (D-253) : réglage du thème, gardé sur ce poste et appliqué tout de suite (hors « Enregistrer le menu »). */}
      <ThemeChoicePanel />
      <section aria-labelledby="menu-templates-h">
        <h3 id="menu-templates-h">Partir d’un modèle</h3>
        <p className="muted small">Un modèle remplace votre menu et votre page « Mon travail ». Vous pouvez ensuite tout modifier.</p>
        <div className="menu-templates">
          {(templates.length
            ? templates.filter((t) => !(prefs.team && t.ref === 'personne-seule'))
            : [...(prefs.team ? [] : [{ ref: 'personne-seule', name: 'Personne seule' }]), { ref: 'essentiel', name: 'Essentiel' }, { ref: 'complet', name: 'Complet' }]
          ).map((t) => (
            <Button key={t.ref} disabled={disabled} onClick={() => void run(() => prefs.adopt(t.ref), `Modèle « ${t.name} » appliqué`)}>
              {t.name}
              {'kind' in t && t.kind === 'team' ? ' (modèle d’équipe)' : ''}
            </Button>
          ))}
          {prefs.localAvailable && (
            <Button disabled={disabled} onClick={() => void run(() => prefs.adopt('local'), 'Réglages d’affichage repris')}>
              Reprendre les réglages d’affichage de l’espace individuel
            </Button>
          )}
        </div>
      </section>
      <section aria-labelledby="menu-groups-h">
        <h3 id="menu-groups-h">Groupes et rubriques</h3>
        {draft.groups.map((g, gi) => (
          <fieldset key={g.key} className="menu-group-edit" data-group={g.key}>
            <legend className="sr-only">Groupe {g.label}</legend>
            <FormField label="Nom du groupe" htmlFor={`menu-group-${g.key}-label`} error={unnamed === g.key && g.label.trim() === '' ? 'Donnez un nom à ce groupe.' : undefined}>
              <input
                id={`menu-group-${g.key}-label`}
                value={g.label}
                maxLength={80}
                onChange={(e) => setDraft({ ...draft, groups: draft.groups.map((x) => (x.key === g.key ? { ...x, label: e.target.value } : x)) })}
              />
            </FormField>
            {g.entries.length === 0 && <p className="muted small">Aucune rubrique dans ce groupe.</p>}
            <ul className="plain-list">
              {g.entries.map((k, ei) => (
                <li key={k} className="menu-entry-edit" data-entry={k}>
                  <span className="menu-entry-label">{label(k)}</span>
                  <label className="checkbox small">
                    <input type="checkbox" checked={draft.hidden.has(k)} onChange={(e) => toggleHidden(k, e.target.checked)} />
                    Retirer du menu
                  </label>
                  <label className="sr-only" htmlFor={`menu-move-${k}`}>
                    Groupe de « {label(k)} »
                  </label>
                  <select id={`menu-move-${k}`} value={g.key} onChange={(e) => moveToGroup(k, e.target.value)}>
                    {draft.groups.map((x) => (
                      <option key={x.key} value={x.key}>
                        {x.label}
                      </option>
                    ))}
                  </select>
                  <Button size="sm" variant="ghost" disabled={ei === 0} onClick={() => moveEntry(gi, ei, -1)} aria-label={`Monter « ${label(k)} »`}>
                    ↑
                  </Button>
                  <Button size="sm" variant="ghost" disabled={ei === g.entries.length - 1} onClick={() => moveEntry(gi, ei, 1)} aria-label={`Descendre « ${label(k)} »`}>
                    ↓
                  </Button>
                </li>
              ))}
            </ul>
          </fieldset>
        ))}
        <Button size="sm" onClick={addGroup}>
          Ajouter un groupe
        </Button>
      </section>
      <section aria-labelledby="menu-landing-h">
        <h3 id="menu-landing-h">Écran d’arrivée</h3>
        <label className="sr-only" htmlFor="menu-landing">
          Écran d’arrivée
        </label>
        <select id="menu-landing" value={draft.landing} onChange={(e) => setDraft({ ...draft, landing: e.target.value })}>
          {available
            .filter((e) => !(FIXED_BOTTOM as readonly string[]).includes(e.key))
            .map((e) => (
              <option key={e.key} value={e.key}>
                {e.label}
              </option>
            ))}
        </select>
      </section>
      {canPublish && prefs.team && (
        <section aria-labelledby="menu-team-h">
          <h3 id="menu-team-h">Proposer ce menu à l’équipe</h3>
          <p className="muted small">Le modèle d’équipe est proposé à chacun, jamais imposé : chacun l’adopte puis le modifie.</p>
          {/* Limites écrites (MC73-UA-6, UA-9) : pas encore de synchronisation des modèles ; espace individuel. */}
          <p className="muted small" data-testid="menu-team-limit">
            {prefs.team
              ? 'Pour l’instant, il n’est proposé que sur ce poste : les modèles d’équipe ne sont pas encore synchronisés entre les postes.'
              : 'Cet espace est individuel : le modèle est gardé dans l’espace et sera proposé si l’espace passe en équipe, sur ce poste.'}
          </p>
          <FormField label="Nom du modèle d’équipe" htmlFor="menu-team-name">
            <input id="menu-team-name" value={teamName} maxLength={80} onChange={(e) => setTeamName(e.target.value)} />
          </FormField>
          <Button
            disabled={busy || !teamName.trim()}
            onClick={() =>
              void run(async () => {
                await call('ui.publishTeamTemplate', { name: teamName.trim(), data: { menu: layoutOf(draft), home: prefs.home } });
              }, 'Modèle d’équipe publié')
            }
          >
            Publier le modèle d’équipe
          </Button>
        </section>
      )}
    </Modal>
    {confirmExit && (
      <ConfirmClose
        onContinue={() => setConfirmExit(false)}
        onDiscard={onClose}
        onSave={
          disabled
            ? undefined
            : () => {
                setConfirmExit(false);
                saveMenu();
              }
        }
        busy={busy}
      />
    )}
    </>
  );
}
