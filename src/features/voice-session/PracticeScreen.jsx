import { useEffect, useRef, useState } from "react";
import "./PracticeScreen.css";
import AvailableTimeView from "../../components/AvailableTimeView.jsx";
import ActivityView from "../../components/ActivityView.tsx";
import NotificationsPanel from "../../components/NotificationsPanel.tsx";
import PracticeReminderBanner from "../../components/PracticeReminderBanner.jsx";
import awra3dHero from "../../assets/awra-3d-hero.png";
import { utcScheduleToLocal } from "../../lib/taskSchedule.js";

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function ProfileIcon() {
  return (
    <svg viewBox="0 0 24 24" width="24" height="24" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="10.25" stroke="currentColor" strokeWidth="1.25" />
      <circle cx="12" cy="9.25" r="3.1" stroke="currentColor" strokeWidth="1.25" />
      <path
        d="M5.75 18.25c1.25-2.55 3.55-3.9 6.25-3.9s5 1.35 6.25 3.9"
        stroke="currentColor"
        strokeWidth="1.25"
        strokeLinecap="round"
      />
    </svg>
  );
}

function BellIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function PracticeIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path d="M8 5a4 4 0 0 1 8 0v6a4 4 0 0 1-8 0V5Z" stroke="currentColor" strokeWidth="1.25" />
      <path d="M5 10.5a7 7 0 0 0 14 0M12 17.5V21m-3 0h6" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

function ActivityIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path d="M4 19V5m0 14h16M7 15l4-4 3 2 5-6" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function ClockIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.25" />
      <path d="M12 7v5l3 2" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" />
    </svg>
  );
}

function TasksIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path d="m5 7 1.5 1.5L9 6m3 1h7M5 14l1.5 1.5L9 13m3 1h7" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function TrophyIcon() {
  return (
    <svg viewBox="0 0 24 24" width="22" height="22" fill="none" aria-hidden="true">
      <path d="M8 4h8v4.5a4 4 0 0 1-8 0V4Z" stroke="currentColor" strokeWidth="1.25" strokeLinejoin="round" />
      <path d="M8 6H5v2a3 3 0 0 0 3 3M16 6h3v2a3 3 0 0 1-3 3M12 12.5V17m-3 3h6m-5-3h4m-5 3v-3h6v3" stroke="currentColor" strokeWidth="1.25" strokeLinecap="round" strokeLinejoin="round" />
    </svg>
  );
}

function AwraBigLogo() {
  return <img className="awra-big-logo" src={awra3dHero} alt="AWRA" />;
}

function TaskReminderControls({ task, pending, onSave }) {
  const initialSchedule = utcScheduleToLocal(task.task_date, task.scheduled_time);
  const [localDate, setLocalDate] = useState(initialSchedule.date);
  const [localTime, setLocalTime] = useState(initialSchedule.time);
  const [reminderEnabled, setReminderEnabled] = useState(Boolean(task.reminder_enabled));
  const [now] = useState(() => new Date());
  const [expanded, setExpanded] = useState(false);
  const reminderDate = task.reminder_enabled && task.task_date && task.scheduled_time
    ? new Date(`${initialSchedule.date}T00:00:00`).toLocaleDateString(undefined, {
        month: "short",
        day: "numeric",
      })
    : "";
  const reminderLabel = task.reminder_enabled && reminderDate
    ? `${reminderDate} · ${initialSchedule.time}`
    : "Set reminder";
  const reminderDateTime = task.reminder_enabled && initialSchedule.time
    ? new Date(`${initialSchedule.date}T${initialSchedule.time}`).getTime()
    : null;
  const today = getLocalDateKey(now);
  const reminderState = task.is_completed
    ? "completed"
    : reminderDateTime !== null && reminderDateTime < now.getTime()
      ? "overdue"
      : reminderDateTime !== null && initialSchedule.date === today
        ? "due"
        : "active";

  function submitSchedule(event) {
    event.preventDefault();
    onSave(task.id, { localDate, localTime, reminderEnabled });
  }

  return (
    <div className="awra-task-reminder">
      <button
        type="button"
        className={`awra-task-reminder__pill awra-task-reminder__pill--${reminderState}`}
        onClick={() => setExpanded((open) => !open)}
        aria-expanded={expanded}
        aria-controls={`awra-task-reminder-${task.id}`}
      >
        {reminderLabel}
      </button>
      {expanded && (
        <form
          id={`awra-task-reminder-${task.id}`}
          className="awra-task-reminder__form"
          onSubmit={submitSchedule}
        >
          <label>
            <span>Date</span>
            <input
              type="date"
              value={localDate}
              onChange={(event) => setLocalDate(event.target.value)}
              disabled={pending}
              required={reminderEnabled}
            />
          </label>
          <label>
            <span>Time</span>
            <input
              type="time"
              value={localTime}
              onChange={(event) => setLocalTime(event.target.value)}
              disabled={pending}
              required={reminderEnabled}
            />
          </label>
          <label className="awra-task-reminder__toggle">
            <input
              type="checkbox"
              checked={reminderEnabled}
              onChange={(event) => setReminderEnabled(event.target.checked)}
              disabled={pending}
            />
            Remind me
          </label>
          <button type="submit" disabled={pending}>
            {pending ? "Saving…" : "Save reminder"}
          </button>
        </form>
      )}
    </div>
  );
}

function TasksView({
  tasks,
  tasksLoading,
  taskTitle,
  taskDate,
  taskTime,
  taskReminderEnabled,
  onTaskTitleChange,
  onTaskDateChange,
  onTaskTimeChange,
  onTaskReminderEnabledChange,
  onAddTask,
  taskSubmitting,
  taskError,
  pendingTaskIds,
  onToggleTask,
  onDeleteTask,
  onSaveTaskReminder,
  user,
  profile,
}) {
  const displayName = profile?.display_name || user?.user_metadata?.display_name || "student";
  const isSignedIn = Boolean(user?.id);
  const completedCount = tasks.filter((task) => task.is_completed).length;

  return (
    <section
      className="awra-content-view awra-tasks-view"
      aria-label={isSignedIn ? `Speaking tasks for ${displayName}` : "Speaking tasks"}
    >
      <div className="awra-content-view__heading">
        <div>
          <h2>Tasks</h2>
          <p>{completedCount} / {tasks.length} completed</p>
        </div>
      </div>
      <form className="awra-task-form" onSubmit={onAddTask}>
        <label className="sr-only" htmlFor="awra-task-title">New task</label>
        <input
          id="awra-task-title"
          type="text"
          value={taskTitle}
          maxLength={160}
          placeholder="Add a speaking goal"
          onChange={(event) => onTaskTitleChange(event.target.value)}
          disabled={!isSignedIn || taskSubmitting}
        />
        <label>
          <span className="sr-only">Reminder date</span>
          <input
            type="date"
            value={taskDate}
            onChange={(event) => onTaskDateChange(event.target.value)}
            disabled={!isSignedIn || taskSubmitting}
          />
        </label>
        <label>
          <span className="sr-only">Reminder time</span>
          <input
            type="time"
            value={taskTime}
            onChange={(event) => onTaskTimeChange(event.target.value)}
            disabled={!isSignedIn || taskSubmitting}
            required={taskReminderEnabled}
          />
        </label>
        <label className="awra-task-form__reminder">
          <input
            type="checkbox"
            checked={taskReminderEnabled}
            onChange={(event) => onTaskReminderEnabledChange(event.target.checked)}
            disabled={!isSignedIn || taskSubmitting}
          />
          Remind me
        </label>
        <button type="submit" disabled={!isSignedIn || taskSubmitting || !taskTitle.trim()}>
          {taskSubmitting ? "Adding…" : "Add"}
        </button>
      </form>
      {taskError && <p className="awra-inline-error" role="alert">{taskError}</p>}
      {tasksLoading ? (
        <p className="awra-empty-state" role="status">Loading tasks…</p>
      ) : tasks.length === 0 ? (
        <p className="awra-empty-state">No tasks yet. Add a speaking goal to get started.</p>
      ) : (
      <ul className="awra-task-list">
        {tasks.map((task) => (
          <li className="awra-task-list__item" key={task.id}>
            <div className="awra-task-list__main">
              <button
                type="button"
                className={`awra-task ${task.is_completed ? "is-complete" : ""}`}
                onClick={() => onToggleTask?.(task.id)}
                aria-pressed={task.is_completed}
                disabled={pendingTaskIds.includes(task.id)}
              >
                <span className="awra-task__check" aria-hidden="true">
                  {task.is_completed ? "✓" : ""}
                </span>
                <span className="awra-task__copy">
                  <span>{task.title}</span>
                  {task.notes && <small>{task.notes}</small>}
                </span>
              </button>
              <button
                type="button"
                className="awra-task__delete"
                onClick={() => onDeleteTask?.(task.id)}
                disabled={pendingTaskIds.includes(task.id)}
                aria-label={`Delete ${task.title}`}
              >
                Delete
              </button>
            </div>
            <TaskReminderControls
              key={`${task.id}:${task.task_date}:${task.scheduled_time}:${task.reminder_enabled}`}
              task={task}
              pending={pendingTaskIds.includes(task.id)}
              onSave={onSaveTaskReminder}
            />
          </li>
        ))}
      </ul>
      )}
    </section>
  );
}

export default function PracticeScreen({
  user = null,
  onlineCount = null,
  onlineUsersStatus = "loading",
  profile = null,
  displayName = "Speaker",
  onSignOut,
  onPractice,
  subtitle = "Find a partner for a ten-minute speaking session.",
  activitySummary = null,
  todayPracticedMinutes = 0,
  reminders = [],
  onPracticeReminder,
  onDismissPracticeReminder,
  sessionCompletionMessage = "",
  onDismissSessionCompletion,
  availableTimeSlots = [],
  onAddAvailableTime,
  onUpdateAvailableTime,
  onDeleteAvailableTime,
  notificationPermissionStatus = "unsupported",
  notificationPermissionError = "",
  availabilityStorageError = "",
  requestingPracticePermission = false,
  onEnablePracticeNotifications,
  notifications = [],
  unreadCount = 0,
  notificationError = "",
  notificationPendingIds = [],
  onMarkNotificationRead,
  onMarkAllNotificationsRead,
  tasks = [],
  tasksLoading = false,
  taskTitle = "",
  taskDate = "",
  taskTime = "",
  taskReminderEnabled = false,
  onTaskTitleChange,
  onTaskDateChange,
  onTaskTimeChange,
  onTaskReminderEnabledChange,
  onAddTask,
  taskSubmitting = false,
  taskError = "",
  pendingTaskIds = [],
  onToggleTask,
  onDeleteTask,
  onSaveTaskReminder,
  pushPending = false,
  pushError = "",
  onEnablePush,
  notificationPromptOpen = false,
  onDismissNotificationPrompt,
  onNotificationPermissionError,
}) {
  const [profileOpen, setProfileOpen] = useState(false);
  const [activeTab, setActiveTab] = useState("practice");
  const [notificationsOpen, setNotificationsOpen] = useState(false);
  const profileRef = useRef(null);
  const accountName = profile?.display_name || displayName;
  const rankTier = activitySummary?.rank_tier ?? profile?.rank_tier ?? "Starter";

  async function handleAllowNotifications() {
    try {
      const permission = await Notification.requestPermission();
      if (permission === "granted") await onEnablePush?.();
    } catch (error) {
      onNotificationPermissionError?.(error);
    } finally {
      onDismissNotificationPrompt?.();
    }
  }

  useEffect(() => {
    function handlePointerDown(event) {
      if (profileRef.current && !profileRef.current.contains(event.target)) {
        setProfileOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === "Escape") {
        setProfileOpen(false);
        setNotificationsOpen(false);
      }
    }

    document.addEventListener("pointerdown", handlePointerDown);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("pointerdown", handlePointerDown);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  return (
    <div className="awra-screen">
      <header className="awra-topbar">
        <h1 className="awra-brand">
          AWRA
        </h1>
        <div className="awra-topbar__utilities">
          <div
            className={`awra-online awra-online--header${onlineUsersStatus === "connected" ? "" : " awra-online--unavailable"}`}
            role="status"
            aria-live="polite"
            aria-label={onlineUsersStatus === "connected" && onlineCount !== null
              ? `${onlineCount} users online`
              : onlineUsersStatus === "loading"
                ? "Checking online users"
                : "Online count unavailable"}
          >
            <span className="awra-online__dot" aria-hidden="true" />
            <span>{onlineUsersStatus === "connected" && onlineCount !== null
              ? `${onlineCount} online`
              : onlineUsersStatus === "loading"
                ? "Syncing…"
                : "Offline"}</span>
          </div>
          {/* TODO: Re-enable guest flow: restore VIP and position badges in the dashboard header.
          <div className="awra-topbar__badges">
            {vip && <span className="awra-badge awra-badge--vip">VIP</span>}
            {badge && <span className="awra-badge awra-badge--position">{badge}</span>}
          </div>
          */}
          <button
            type="button"
            className="awra-notifications"
            onClick={() => setNotificationsOpen((open) => !open)}
            aria-label={`Notifications, ${unreadCount} unread`}
            aria-expanded={notificationsOpen}
          >
            <BellIcon />
            {unreadCount > 0 && (
              <span className="awra-notifications__count" aria-hidden="true">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>
          <div className="awra-status-pill" role="group" aria-label={`Practice rank ${rankTier}`}>
            <TrophyIcon />
            <span>{rankTier}</span>
          </div>
        </div>
      </header>

      <main className="awra-practice">
        {notificationPromptOpen && (
          <section className="awra-notification-welcome" aria-labelledby="awra-notification-welcome-title">
            <div className="awra-notification-welcome__copy">
              <h2 id="awra-notification-welcome-title">Stay on track with AWRA</h2>
              <p>
                Allow notifications for a reminder at your scheduled daily practice goal time.
              </p>
            </div>
            <div className="awra-notification-welcome__actions">
              <button
                type="button"
                className="awra-notification-welcome__allow"
                onClick={handleAllowNotifications}
                disabled={pushPending}
              >
                {pushPending ? "Setting up…" : "Allow notifications"}
              </button>
              <button
                type="button"
                className="awra-notification-welcome__dismiss"
                onClick={onDismissNotificationPrompt}
              >
                Not now
              </button>
            </div>
          </section>
        )}
        {pushError && <p className="awra-inline-error" role="alert">{pushError}</p>}
        {sessionCompletionMessage && (
          <aside className="awra-session-complete" role="status" aria-live="polite">
            <p>{sessionCompletionMessage}</p>
            <button type="button" onClick={onDismissSessionCompletion} aria-label="Dismiss session summary">
              Dismiss
            </button>
          </aside>
        )}
        {reminders.map((reminder) => (
          <PracticeReminderBanner
            key={reminder.id}
            reminder={reminder}
            onPractice={(reminderId) => {
              onDismissPracticeReminder?.(reminderId);
              onPracticeReminder?.();
            }}
            onDismiss={onDismissPracticeReminder}
          />
        ))}
        {notificationsOpen ? (
          <NotificationsPanel
            notifications={notifications}
            unreadCount={unreadCount}
            error={notificationError}
            pendingIds={notificationPendingIds}
            onMarkRead={onMarkNotificationRead}
            onMarkAllRead={onMarkAllNotificationsRead}
            onClose={() => setNotificationsOpen(false)}
          />
        ) : activeTab === "activity" ? (
          <ActivityView
            activitySummary={activitySummary}
            todayPracticedMinutes={todayPracticedMinutes}
            user={user}
            profile={profile}
          />
        ) : activeTab === "available" ? (
          <AvailableTimeView
            slots={availableTimeSlots}
            onAddSlot={onAddAvailableTime}
            onUpdateSlot={onUpdateAvailableTime}
            onDeleteSlot={onDeleteAvailableTime}
            permissionStatus={notificationPermissionStatus}
            permissionError={notificationPermissionError}
            storageError={availabilityStorageError}
            requestingPermission={requestingPracticePermission}
            onEnableNotifications={onEnablePracticeNotifications}
          />
        ) : activeTab === "tasks" ? (
          <TasksView
            tasks={tasks}
            tasksLoading={tasksLoading}
            taskTitle={taskTitle}
            taskDate={taskDate}
            taskTime={taskTime}
            taskReminderEnabled={taskReminderEnabled}
            onTaskTitleChange={onTaskTitleChange}
            onTaskDateChange={onTaskDateChange}
            onTaskTimeChange={onTaskTimeChange}
            onTaskReminderEnabledChange={onTaskReminderEnabledChange}
            onAddTask={onAddTask}
            taskSubmitting={taskSubmitting}
            taskError={taskError}
            pendingTaskIds={pendingTaskIds}
            onToggleTask={onToggleTask}
            onDeleteTask={onDeleteTask}
            onSaveTaskReminder={onSaveTaskReminder}
            user={user}
            profile={profile}
          />
        ) : (
          <div className="awra-practice__content">
            <p className="awra-practice__today" role="status" aria-live="polite">
              Today: <strong>{todayPracticedMinutes} min{todayPracticedMinutes === 1 ? "" : "s"} practiced</strong>
            </p>
            <section className="awra-practice__hero">
              <AwraBigLogo />
              <h2 className="awra-practice__heading">Ready to practice?</h2>
              <p className="awra-practice__subtitle">{subtitle}</p>
            </section>

            <div className="awra-practice__action">
              <button type="button" className="awra-practice-button" onClick={onPractice}>
                Practice
              </button>
              <p className="awra-practice__guideline">
                Mistakes are welcome; disrespect is not.
              </p>
            </div>
          </div>
        )}
      </main>

      <nav className="awra-bottom-nav" aria-label="Main navigation">
        <button
          type="button"
          className={`awra-bottom-nav__item ${activeTab === "practice" && !notificationsOpen ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("practice");
            setNotificationsOpen(false);
          }}
          aria-current={activeTab === "practice" && !notificationsOpen ? "page" : undefined}
        >
          <span className="awra-bottom-nav__indicator" />
          <PracticeIcon />
          <span>Practice</span>
        </button>
        <div className="awra-bottom-nav__anchor">
          <button
            type="button"
            className={`awra-bottom-nav__item ${activeTab === "activity" && !notificationsOpen ? "is-active" : ""}`}
            onClick={() => {
              setActiveTab("activity");
              setNotificationsOpen(false);
              setProfileOpen(false);
            }}
            aria-current={activeTab === "activity" && !notificationsOpen ? "page" : undefined}
          >
            <span className="awra-bottom-nav__indicator" />
            <ActivityIcon />
            <span>Activity</span>
          </button>
        </div>
        <button
          type="button"
          className={`awra-bottom-nav__item ${activeTab === "available" && !notificationsOpen ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("available");
            setNotificationsOpen(false);
            setProfileOpen(false);
          }}
          aria-current={activeTab === "available" && !notificationsOpen ? "page" : undefined}
        >
          <span className="awra-bottom-nav__indicator" />
          <ClockIcon />
          <span>Available</span>
        </button>
        <button
          type="button"
          className={`awra-bottom-nav__item ${activeTab === "tasks" && !notificationsOpen ? "is-active" : ""}`}
          onClick={() => {
            setActiveTab("tasks");
            setNotificationsOpen(false);
            setProfileOpen(false);
          }}
          aria-current={activeTab === "tasks" && !notificationsOpen ? "page" : undefined}
        >
          <span className="awra-bottom-nav__indicator" />
          <TasksIcon />
          <span>Tasks</span>
        </button>
        <div className="awra-profile awra-bottom-nav__anchor" ref={profileRef}>
          <button
            type="button"
            className="awra-bottom-nav__item"
            onClick={() => {
              setProfileOpen((open) => !open);
            }}
            aria-haspopup="dialog"
            aria-expanded={profileOpen}
          >
            <ProfileIcon />
            <span>Profile</span>
          </button>

          {profileOpen && (
            <section className="awra-popover awra-popover--profile" role="dialog" aria-label="Account">
              <div className="awra-popover__identity">
                <span className="awra-profile__icon awra-profile__icon--large"><ProfileIcon /></span>
                <span className="awra-popover__name">{accountName}</span>
              </div>
              {/* TODO: Re-enable guest flow: restore VIP and position badges in the profile popover.
              {(badge || vip) && (
                <p className="awra-popover__badge">{vip ? "VIP" : badge}</p>
              )}
              */}
              <button
                type="button"
                className="awra-popover__signout"
                onClick={onSignOut}
              >
                Sign Out
              </button>
            </section>
          )}
        </div>
      </nav>
    </div>
  );
}