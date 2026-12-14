import { useEffect, useRef, useState } from "react";
import { showBrowserNotification } from "../lib/browserNotifications.js";

const AVAILABILITY_STORAGE_KEY = "awra_available_time_slots";
const LAST_NOTIFIED_STORAGE_KEY = "awra_practice_last_notified";

function isValidSlot(slot) {
  return Boolean(
    slot &&
      typeof slot.id === "string" &&
      Array.isArray(slot.days) &&
      slot.days.length > 0 &&
      slot.days.every((day) => Number.isInteger(day) && day >= 0 && day <= 6) &&
      typeof slot.time === "string" &&
      /^([01]\d|2[0-3]):[0-5]\d$/.test(slot.time) &&
      typeof slot.enabled === "boolean",
  );
}

function readAvailabilitySlots() {
  if (typeof window === "undefined") return [];
  try {
    const stored = window.localStorage.getItem(AVAILABILITY_STORAGE_KEY);
    if (!stored) return [];
    const slots = JSON.parse(stored);
    if (!Array.isArray(slots) || !slots.every(isValidSlot)) {
      throw new Error("Stored available time settings have an invalid format.");
    }
    return slots;
  } catch (error) {
    console.error("[AWRA:available-time-storage-read]", error);
    return [];
  }
}

function readLastNotifiedKeys() {
  if (typeof window === "undefined") return {};
  try {
    const stored = window.localStorage.getItem(LAST_NOTIFIED_STORAGE_KEY);
    if (!stored) return {};
    const keys = JSON.parse(stored);
    if (!keys || typeof keys !== "object" || Array.isArray(keys)) {
      throw new Error("Stored practice reminder history has an invalid format.");
    }
    return keys;
  } catch (error) {
    console.error("[AWRA:practice-reminder-history-read]", error);
    return {};
  }
}

function getPermissionStatus() {
  if (typeof Notification === "undefined") return "unsupported";
  return Notification.permission;
}

function makeSlotId() {
  return globalThis.crypto?.randomUUID?.() ?? `slot-${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

export function usePracticeReminders() {
  const [slots, setSlots] = useState(readAvailabilitySlots);
  const [reminders, setReminders] = useState([]);
  const [permissionStatus, setPermissionStatus] = useState(getPermissionStatus);
  const [permissionError, setPermissionError] = useState("");
  const [storageError, setStorageError] = useState("");
  const [checkedAt, setCheckedAt] = useState(() => new Date());
  const [requestingPermission, setRequestingPermission] = useState(false);
  const lastNotifiedKeysRef = useRef(null);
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

  function saveSlots(nextSlots) {
    setSlots(nextSlots);
    setStorageError("");
    try {
      window.localStorage.setItem(AVAILABILITY_STORAGE_KEY, JSON.stringify(nextSlots));
    } catch (error) {
      console.error("[AWRA:available-time-storage-write]", error);
      setStorageError("Your availability could not be saved in this browser.");
    }
  }

  function addSlot(slot) {
    const nextSlot = { ...slot, id: makeSlotId() };
    if (!isValidSlot(nextSlot)) {
      throw new Error("Available time must include at least one day and a valid time.");
    }
    saveSlots([...slots, nextSlot]);
  }

  function updateSlot(slotId, updates) {
    const nextSlots = slots.map((slot) => {
      if (slot.id !== slotId) return slot;
      const nextSlot = { ...slot, ...updates };
      if (!isValidSlot(nextSlot)) {
        throw new Error("Available time must include at least one day and a valid time.");
      }
      return nextSlot;
    });
    saveSlots(nextSlots);
  }

  function deleteSlot(slotId) {
    saveSlots(slots.filter((slot) => slot.id !== slotId));
  }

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
      console.error("[AWRA:practice-notification-permission]", error);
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
    function checkAvailability() {
      const now = new Date();
      const dateKey = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
      const time = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
      const dueSlots = slots.filter((slot) => {
        const lastNotifiedKey = `${slot.id}-${dateKey}`;
        return (
          slot.enabled &&
          slot.days.includes(now.getDay()) &&
          slot.time === time &&
          !lastNotifiedKeysRef.current[lastNotifiedKey]
        );
      });

      if (dueSlots.length > 0) {
        const nextKeys = { ...lastNotifiedKeysRef.current };
        const remindersToShow = dueSlots.map((slot) => {
          const lastNotifiedKey = `${slot.id}-${dateKey}`;
          nextKeys[lastNotifiedKey] = true;
          return {
            id: lastNotifiedKey,
            slotId: slot.id,
            message: "It's your available practice time.",
          };
        });
        lastNotifiedKeysRef.current = nextKeys;
        try {
          window.localStorage.setItem(LAST_NOTIFIED_STORAGE_KEY, JSON.stringify(nextKeys));
        } catch (error) {
          console.error("[AWRA:practice-reminder-history-write]", error);
          setStorageError("Your reminder history could not be saved in this browser.");
        }
        setReminders((current) => [...current, ...remindersToShow].slice(-5));

        dueSlots.forEach((slot) => {
          void showBrowserNotification(
            "Time to practice",
            "It's your available practice time.",
            `awra-practice-${slot.id}-${dateKey}`,
          );
        });
      }

      setCheckedAt(now);
    }

    checkAvailability();
    const intervalId = window.setInterval(checkAvailability, 30_000);
    return () => window.clearInterval(intervalId);
  }, [slots]);

  return {
    slots,
    addSlot,
    updateSlot,
    deleteSlot,
    reminders,
    dismissReminder,
    permissionStatus,
    permissionError,
    storageError,
    requestingPermission,
    enableNotifications,
    checkedAt,
  };
}
