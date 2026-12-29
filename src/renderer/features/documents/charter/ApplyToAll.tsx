/** « Vos modèles déjà écrits » (D-1085) : la charte pour tous d'un coup, l'avancement, puis ce qui a changé et ce qui reste à publier. */
import { useRef, useState } from 'react';
import { plural } from '../../../../core/domain/text';
import { call } from '../../../api/client';
import { askConfirm } from '../../../components/confirm-dialog';
import { ProgressBar } from '../../../components/progress-bar';
import { Button, ErrorBanner } from '../../../components/ui';
import { useRunner } from '../../../components/use-runner';
import { dressAll, publishDressed, type DressReport } from './apply-to-all';

const Names = ({ title, list }: { title: string; list: readonly { id: string; name: string; why?: string }[] }) =>
  list.length === 0 ? null : (
    <details>
      <summary>{title}</summary>
      <ul>{list.map((t) => <li key={t.id}>{t.name}{t.why ? ` : ${t.why}` : ''}</li>)}</ul>
    </details>
  );

export function ApplyToAll({ ready }: { /** La charte affichée est enregistrée. */ ready: boolean }) {
  const { run, error, busy } = useRunner({ once: true });
  const [step, setStep] = useState<{ done: number; total: number } | null>(null);
  const [report, setReport] = useState<DressReport | null>(null);
  const stop = useRef(false);

  const dress = async () => {
    const yes = await askConfirm({
      title: 'Appliquer la charte à tous vos modèles ?',
      message: 'Couleurs, polices, logo, en-tête et pied de page seront remplacés dans chaque modèle écrit dans Project OS ; un classeur Excel ne prend que les couleurs et les polices. Les textes ne changent pas. Un modèle publié reste tel quel : un brouillon à la charte l’attend.',
      confirmLabel: 'Appliquer à tous',
      cancelLabel: 'Ne rien changer',
      danger: false,
    });
    if (!yes) return;
    stop.current = false;
    setReport(null);
    const done = await run(() => dressAll(call, (d, total) => {
      setStep({ done: d, total });
      return !stop.current;
    }));
    setStep(null);
    if (done) setReport(done);
  };
  const publish = async (r: DressReport) => {
    const refused = await run(() => publishDressed(call, r.toPublish), (left) => (left.length ? '' : 'Modèles publiés : les projets les utilisent'));
    if (refused) setReport({ ...r, toPublish: [], refused: [...r.refused, ...refused] });
  };

  return (
    <section className="charter-all-templates" aria-labelledby="charter-templates">
      <h2 id="charter-templates">Vos modèles déjà écrits</h2>
      <p className="muted small">Ils gardent leur aspect tant que vous ne le demandez pas. {ready ? '' : 'Enregistrez d’abord la charte.'}</p>
      {step ? (
        <div className="charter-step">
          <p role="status">Modèle {Math.min(step.done + 1, step.total)} sur {step.total}…</p>
          <ProgressBar done={step.done} counted={step.total} />
          <Button size="sm" onClick={() => (stop.current = true)}>Arrêter</Button>
        </div>
      ) : (
        <Button disabled={!ready || busy} onClick={() => void dress()} data-testid="charter-apply-all">Appliquer à tous vos modèles…</Button>
      )}
      <ErrorBanner error={error} />
      {report && (
        <div className="charter-report" role="status" data-testid="charter-report">
          <p>
            {report.dressed.length === 0 ? 'Aucun modèle n’a changé.' : `${plural(report.dressed.length, 'modèle a pris', 'modèles ont pris')} la charte.`}
            {report.already > 0 && ` ${plural(report.already, 'modèle la portait', 'modèles la portaient')} déjà.`}
            {report.stopped && ' Vous avez arrêté avant la fin.'}
          </p>
          {report.toPublish.length > 0 && (
            <p>
              {plural(report.toPublish.length, 'modèle publié attend', 'modèles publiés attendent')} : les projets utilisent encore l’ancien aspect.{' '}
              <Button size="sm" disabled={busy} onClick={() => void publish(report)} data-testid="charter-publish-all">Publier avec la charte</Button>
            </p>
          )}
          <Names title={`${plural(report.drafts.length, 'modèle a un brouillon', 'modèles ont un brouillon')} à relire et à publier`} list={report.drafts} />
          <Names title={plural(report.dressed.length, 'modèle changé', 'modèles changés')} list={report.dressed} />
          <Names title={`${plural(report.foreign.length, 'modèle', 'modèles')} d’un autre logiciel, sans changement`} list={report.foreign} />
          <Names title={plural(report.refused.length, 'modèle à revoir', 'modèles à revoir')} list={report.refused} />
        </div>
      )}
    </section>
  );
}
