import type { AwraNotification } from "../lib/notifications";

interface NotificationsPanelProps {
  notifications: AwraNotification[];
  unreadCount: number;
  error?: string;
  pendingIds?: string[];
  onMarkRead?: (id: string) => void;
  onMarkAllRead?: () => void;
  onClose?: () => void;
}

function kindLabel(kind: AwraNotification["kind"]): string {
  switch (kind) {
    case "appreciation": return "Appreciation";
    case "milestone": return "Milestone";
    case "warning": return "Warning";
    case "goal_set": return "Goal set";
    case "goal_reached": return "Goal reached";
    default: return "Update";
  }
}

export default function NotificationsPanel({
  notifications,
  unreadCount,
  error = "",
  pendingIds = [],
  onMarkRead,
  onMarkAllRead,
  onClose,
}: NotificationsPanelProps) {
  return (
    <section className="awra-content-view awra-notification-view" aria-label="Notifications">
      <div className="awra-content-view__heading">
        <h2>Notifications</h2>
        <div className="awra-notification-actions">
          <button
            type="button"
            className="awra-text-button"
            onClick={onMarkAllRead}
            disabled={unreadCount === 0 || pendingIds.length > 0}
          >
            Mark all read
          </button>
          <button type="button" className="awra-text-button" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
      {error && <p className="awra-inline-error" role="alert">{error}</p>}
      {notifications.length === 0 ? (
        <p className="awra-empty-state">You’re all caught up.</p>
      ) : (
        <ul className="awra-notification-list">
          {notifications.map((notification) => {
            const unread = notification.is_read !== true && !notification.read_at;
            return (
              <li
                className={`awra-notification awra-notification--${notification.kind} ${unread ? "is-unread" : "is-read"}`}
                key={notification.id}
              >
                <button
                  type="button"
                  className="awra-notification__content"
                  onClick={() => unread && onMarkRead?.(notification.id)}
                  disabled={!unread || pendingIds.includes(notification.id)}
                  aria-label={unread ? `Mark ${notification.title} as read` : notification.title}
                >
                  <span className="awra-notification__kind">{kindLabel(notification.kind)}</span>
                  <h3>{notification.title}</h3>
                  <p>{notification.body}</p>
                </button>
                {unread && (
                  <button
                    type="button"
                    className="awra-text-button"
                    onClick={() => onMarkRead?.(notification.id)}
                    disabled={pendingIds.includes(notification.id)}
                    aria-label={`Mark ${notification.title} as read`}
                  >
                    Read
                  </button>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
