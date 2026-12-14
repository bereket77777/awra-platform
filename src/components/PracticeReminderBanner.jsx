export default function PracticeReminderBanner({ reminder, onPractice, onDismiss, disabled = false }) {
  return (
    <aside className="awra-practice-reminder" role="status" aria-live="polite">
      <p>{reminder.message}</p>
      <div>
        <button type="button" onClick={() => onPractice(reminder.id)} disabled={disabled}>
          Practice Now
        </button>
        <button
          type="button"
          className="awra-practice-reminder__dismiss"
          aria-label="Dismiss practice reminder"
          onClick={() => onDismiss(reminder.id)}
        >
          Dismiss
        </button>
      </div>
    </aside>
  );
}
