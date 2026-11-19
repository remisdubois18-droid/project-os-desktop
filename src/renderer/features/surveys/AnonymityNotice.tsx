/** Avertissement d'un sondage anonyme (chantier SONDAGES, D-258) : ce qui est garanti, et ce qui ne l'est pas, sans détour. */
import { ANONYMITY_GUARANTEES, ANONYMITY_GUARANTEES_TITLE, ANONYMITY_LIMITS, ANONYMITY_LIMITS_TITLE, ANONYMITY_TITLE } from './messages';

export function AnonymityNotice() {
  return (
    <section className="banner banner-warning survey-anonymity" role="note" aria-label={ANONYMITY_TITLE} data-survey="avertissement-anonymat">
      <strong>{ANONYMITY_TITLE}</strong>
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
