/** Avertissement d'un sondage anonyme (chantier SONDAGES, D-258) : ce qui est garanti, et ce qui ne l'est pas, sans détour. */
import { ANONYMITY_GUARANTEES, ANONYMITY_GUARANTEES_TITLE, ANONYMITY_LIMITS, ANONYMITY_LIMITS_TITLE, ANONYMITY_TITLE, SHARED_ANONYMOUS_NOTE } from './messages';

/** `shared` : projet partagé avec une équipe, avant l'ouverture ; dit d'abord qui pourra voter, et où. */
export function AnonymityNotice({ shared = false }: { shared?: boolean }) {
  return (
    <section className="banner banner-warning survey-anonymity" role="note" aria-label={ANONYMITY_TITLE} data-survey="avertissement-anonymat">
      <strong>{ANONYMITY_TITLE}</strong>
      {shared && (
        <p data-survey="anonyme-partage">
          <strong>{SHARED_ANONYMOUS_NOTE}</strong>
        </p>
      )}
      <p>{ANONYMITY_GUARANTEES_TITLE} :</p>
      <ul data-survey="garanties">
        {ANONYMITY_GUARANTEES.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
      <p>{ANONYMITY_LIMITS_TITLE} :</p>
      <ul data-survey="limites">
        {ANONYMITY_LIMITS.map((t) => (
          <li key={t}>{t}</li>
        ))}
      </ul>
    </section>
  );
}
