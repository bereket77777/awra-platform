import { useEffect, useRef, useState } from "react";
import { utcScheduleToLocal } from "../lib/taskSchedule.js";
import { showBrowserNotification } from "../lib/browserNotifications.js";

const LAST_NOTIFIED_STORAGE_KEY = "awra_task_practice_last_notified";

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function readLastNotifiedKeys() {
  try {
    const stored = window.localStorage.getItem(LAST_NOTIFIED_STORAGE_KEY);
    if (!stored) return {};
    const keys = JSON.parse(stored);
    if (!keys || typeof keys !== "object" || Array.isArray(keys)) {
      throw new Error("Stored task reminder history has an invalid format.");
    }
    return keys;
  } catch (error) {
    console.error("[AWRA:task-reminder-history-read]", error);
    return {};
  }
}

function getPermissionStatus() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

export function usePracticeReminders(tasks = []) {
  const [reminders, setReminders] = useState([]);
  const [permissionStatus, setPermissionStatus] = useState(getPermissionStatus);
  const [permissionError, setPermissionError] = useState("");
  const [requestingPermission, setRequestingPermission] = useState(false);
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  const lastNotifiedKeysRef = useRef(null);
  const lastCheckedAtRef = useRef(null);
  if (lastNotifiedKeysRef.current === null) {
    lastNotifiedKeysRef.current = readLastNotifiedKeys();
  }

  useEffect(() => {
    function syncPermissionStatus() {
      setPermissionStatus(getPermissionStatus());
    }

    window.addEventListener("focus", syncPermissionStatus);
    document.addEventListener("visibilitychange", syncPermissionStatus);
    return () => {
      window.removeEventListener("focus", syncPermissionStatus);
      document.removeEventListener("visibilitychange", syncPermissionStatus);
    };
  }, []);

  async function enableNotifications() {
    setPermissionError("");
    if (typeof Notification === "undefined") {
      setPermissionStatus("unsupported");
      return "unsupported";
    }

    setRequestingPermission(true);
    try {
      const permission = await Notification.requestPermission();
      setPermissionStatus(permission);
      return permission;
    } catch (error) {
      console.error("[AWRA:task-notification-permission]", error);
      setPermissionError("Notification permission could not be requested.");
      setPermissionStatus(getPermissionStatus());
      return getPermissionStatus();
    } finally {
      setRequestingPermission(false);
    }
  }

  function dismissReminder(reminderId) {
    setReminders((current) => current.filter((reminder) => reminder.id !== reminderId));
  }

  useEffect(() => {
    function checkScheduledTasks() {
      const now = new Date();
      const dateKey = getLocalDateKey(now);
      const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const previousCheckAt = lastCheckedAtRef.current;
      lastCheckedAtRef.current = now.getTime();
      const dueTasks = tasks.filter((task) => {
        if (
          task.id === undefined ||
          task.id === null ||
          !task.reminder_enabled ||
          task.is_completed ||
          typeof task.task_date !== "string" ||
          typeof task.scheduled_time !== "string"
        ) {
          return false;
        }

        const localSchedule = utcScheduleToLocal(task.task_date, task.scheduled_time);
        const lastNotifiedKey = `${task.id}-${dateKey}`;
        const scheduledAt = new Date(`${localSchedule.date}T${localSchedule.time}:00`).getTime();
        const scheduledThisMinute = localSchedule.date === dateKey && localSchedule.time === time;
        const becameDueSinceLastCheck =
          previousCheckAt !== null &&
          scheduledAt > previousCheckAt &&
          scheduledAt <= now.getTime();
        return (
          localSchedule.date === dateKey &&
          (scheduledThisMinute || becameDueSinceLastCheck) &&
          !lastNotifiedKeysRef.current[lastNotifiedKey]
        );
      });

      if (dueTasks.length > 0) {
        const nextKeys = { ...lastNotifiedKeysRef.current };
        const newReminders = dueTasks.map((task) => {
          const lastNotifiedKey = `${task.id}-${dateKey}`;
          nextKeys[lastNotifiedKey] = true;
          return {
            id: lastNotifiedKey,
            taskId: task.id,
            message: `It's time for: ${task.title || "your scheduled practice"}.`,
          };
        });
        lastNotifiedKeysRef.current = nextKeys;
        try {
          window.localStorage.setItem(LAST_NOTIFIED_STORAGE_KEY, JSON.stringify(nextKeys));
        } catch (error) {
          console.error("[AWRA:task-reminder-history-write]", error);
        }
        setReminders((current) => [...current, ...newReminders].slice(-5));

        dueTasks.forEach((task) => {
          void showBrowserNotification(
            "Time to practice",
            `It's time for: ${task.title || "your scheduled practice"}.`,
            `awra-task-practice-${task.id}-${dateKey}`,
          );
        });
      }

      setCheckedAt(now);
    }

    checkScheduledTasks();
    const intervalId = window.setInterval(checkScheduledTasks, 30_000);
    window.addEventListener("focus", checkScheduledTasks);
    document.addEventListener("visibilitychange", checkScheduledTasks);
    return () => {
      window.clearInterval(intervalId);
      window.removeEventListener("focus", checkScheduledTasks);
      document.removeEventListener("visibilitychange", checkScheduledTasks);
    };
  }, [tasks]);

  return {
    reminders,
    dismissReminder,
    permissionStatus,
    permissionError,
    requestingPermission,
    enableNotifications,
    checkedAt,
  };
}
