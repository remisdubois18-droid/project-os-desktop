/**
 * Bandeau de l'effacement à l'échéance (FDP-09, option B, D-469), en tête de tout écran de l'espace. Trois messages : effacement annoncé
 * (fermable jusqu'au prochain changement ou au prochain lancement), effacement empêché, compte rendu d'un effacement fait. Absent en
 * « annoncer seulement » : « Mon travail » porte alors une ligne.
 *
 * Le rappel des 7 derniers jours n'est noté (`retention.reminderShown`) que si la fenêtre est **visible** : une application réduite dans la
 * barre du système n'a prévenu personne, et rien ne part sans ce rappel. Tant qu'un projet attend ce rappel, le bandeau s'affiche même s'il a été
 * fermé plus tôt pour un autre projet : on ne note jamais un rappel qui n'est pas à l'écran.
 */
import { useContext, useEffect, useState } from 'react';
import type { RetentionReport } from '../../../core/contracts/api/retention';
import { formatDateFr } from '../../../core/domain/dates';
import { RETENTION_RULES } from '../../../core/retention';
import { call } from '../../api/client';
import { retentionSentence, RETENTION_SECTION_KEY, useRetentionState } from '../../components/RetentionReminder';
import { plural } from '../../components/text';
import { Button } from '../../components/ui';
import { NavigationContext } from '../../shell/navigation';
import './retention.css';

/** Annonces déjà fermées pendant ce lancement. */
const dismissed = new Set<string>();

export function reportSentence(r: RetentionReport): string {
  const parts = [plural(r.items, 'élément', 'éléments'), plural(r.files, 'fichier', 'fichiers'), ...(r.people > 0 ? [plural(r.people, 'fiche de personne', 'fiches de personnes')] : [])];
  const left = r.filesLeft > 0 ? ` ${plural(r.filesLeft, 'fichier retenu par un autre logiciel sera retiré', 'fichiers retenus par un autre logiciel seront retirés')} à la prochaine ouverture de l’Espace de travail.` : '';
  return `${plural(r.projects, 'projet clos effacé', 'projets clos effacés')} ${r.automatic ? 'à l’échéance' : 'à votre demande'} (${parts.join(', ')}).${left} Une copie de sécurité chiffrée reste dans le dossier de l’Espace de travail jusqu’au ${formatDateFr(r.copyUntil)}.`;
}

export function RetentionBanner() {
  const { data, reload } = useRetentionState();
  const nav = useContext(NavigationContext);
  const [, refresh] = useState(0);
  const reminder = data?.rule?.mode === 'erase' && data.projects.some((p) => p.reminder);

  useEffect(() => {
    if (!reminder) return;
    const shown = () => {
      if (document.visibilityState !== 'visible') return;
      // Le bandeau est à l'écran : il y reste après la relecture, jusqu'à ce que la personne le ferme.
      dismissed.clear();
      void call('retention.reminderShown')
        .then(reload)
        .catch(() => undefined);
    };
    shown();
    document.addEventListener('visibilitychange', shown);
    return () => document.removeEventListener('visibilitychange', shown);
  }, [reminder, reload]);

  if (!data) return null;
  const open = () => nav?.navigate({ kind: 'section', key: RETENTION_SECTION_KEY });
  const dates = data.projects.flatMap((p) => p.eraseOn ?? []).sort();
  const last = reminder || (dates[0] !== undefined && Date.parse(dates[0]) - Date.parse(data.today) <= RETENTION_RULES.reminderDays * 86_400_000);
  const key = `${dates.join()}|${last}`;
  const text = data.rule?.mode === 'erase' && (reminder || !dismissed.has(key)) ? retentionSentence(data) : null;

  return (
    <>
      {data.report && (
        <div className="banner banner-info retention-banner" role="status" data-testid="retention-report">
          <div>{reportSentence(data.report)}</div>
          <div className="input-row">
            <Button size="sm" onClick={() => void call('retention.reportSeen').then(reload)}>
              J’ai lu
            </Button>
            <Button size="sm" variant="ghost" onClick={open}>
              Et les sauvegardes ?
            </Button>
          </div>
        </div>
      )}
      {data.blocked && (
        <div className="banner banner-warning retention-banner" role="status" data-testid="retention-blocked">
          <div>
            <strong>L’effacement à l’échéance n’a pas eu lieu.</strong> {data.blocked.message}
          </div>
          <div className="input-row">
            <Button size="sm" onClick={open}>
              Voir
            </Button>
          </div>
        </div>
      )}
      {text !== null && (
        <div className={`banner ${last ? 'banner-warning' : 'banner-info'} retention-banner`} role="status" data-testid="retention-banner">
          <div>
            <strong>{last ? 'Dernier rappel.' : 'Effacement annoncé.'}</strong> {text} Vous pouvez encore les exporter ou les geler.
          </div>
          <div className="input-row">
            <Button size="sm" variant="primary" onClick={open}>
              Voir les projets
            </Button>
            <Button
              size="sm"
              onClick={() => {
                dismissed.add(key);
                refresh((n) => n + 1);
              }}
            >
              Fermer
            </Button>
          </div>
        </div>
      )}
    </>
  );
}
