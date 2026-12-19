import { useCallback, useEffect, useRef, useState } from "react";
import AwraButton from "../components/AwraButton.jsx";
import DiscussionPromptCard from "../features/voice-session/DiscussionPromptCard.jsx";
import PracticeScreen from "../features/voice-session/PracticeScreen.jsx";
import PracticeReminderBanner from "../components/PracticeReminderBanner.jsx";
import WelcomeOnboarding from "../features/onboarding/WelcomeOnboarding.jsx";
import { DISCUSSION_TOPICS, getTopicForRoom } from "../data/discussionPrompts.ts";
import {
  getActivityMinutesForLocalDate,
  getTotalActivityMinutes,
  logCompletedSessionMinutes,
} from "../lib/activity.ts";
import supabase from "../lib/supabase.js";
import { localScheduleToUtc } from "../lib/taskSchedule.js";
import { showBrowserNotification } from "../lib/browserNotifications.js";
import { useActivitySummary } from "../hooks/useActivitySummary.ts";
import { useNotifications } from "../hooks/useNotifications.ts";
import { useOnlineUsers } from "../hooks/useOnlineUsers.ts";
import { usePracticeReminders } from "../hooks/usePracticeReminders.js";
import { getWindowStatus } from "../utils/speakingWindows.ts";

/**
 * AWRA — this pass fixes (see chat for the full writeup):
 *
 *  - Auth state is no longer disconnected from call state: if `user` ever
 *    becomes null (explicit sign-out, a failed background token refresh,
 *    another tab signing out) while a call session is alive, it is now
 *    torn down instead of running on in the background behind the login
 *    screen.
 *  - ICE "disconnected" recovery now actually works: an `onnegotiationneeded`
 *    handler creates/sends a fresh offer, so `restartIce()` has something to
 *    trigger. Previously `restartIce()` was called but nothing ever acted on
 *    it, so the recovery path was a no-op.
 *  - A dropped/absent partner no longer gets silently treated as "connected."
 *    The call only flips to the connected state (and starts the 10-minute
 *    timer) once the partner is actually confirmed present in the room; a
 *    partner-join timeout ends the call with a clear message if nobody shows.
 *  - New "connecting" UI state between "searching" and "connected" so the
 *    person gets feedback while mic permission / room signaling is in
 *    flight, instead of "Searching…" silently continuing to mean two
 *    different things.
 *  - Session timeouts are now tracked generically (session.timeouts) instead
 *    of as four separately-named, easy-to-forget fields.
 *  - Shared AwraButton component replaces repeated Tailwind class strings.
 *  - Guest / Advisor / School / VIP entry is temporarily disabled in the UI.
 *    TODO: Re-enable guest flow when the standard auth flow is ready.
 *
 * Carried over from the previous pass, still true:
 *  - TURN support reads VITE_TURN_* env vars — set these to a real TURN
 *    provider before relying on this off of trusted networks.
 *  - Matchmaking uses a propose/accept handshake (lowest waiting id
 *    proposes; the target must accept) to avoid split-pairing races. It is
 *    still client-coordinated, not server-arbitrated — a fully bulletproof
 *    version needs a server-side authority (Postgres row locks or an Edge
 *    Function) owning the waiting queue.
 *  - Not fixed here (needs infra/backend): private/RLS-gated Realtime
 *    channels, a true server-authoritative matchmaking queue, safety
 *    tooling (report/block), level-aware matching.
 */

/* TODO: Re-enable guest flow: restore VIP ID validation via VITE_VIP_IDS.
const VALID_VIP_IDS = new Set(
  (import.meta.env.VITE_VIP_IDS || "")
    .split(",")
    .map((id) => id.trim().toUpperCase())
    .filter(Boolean),
);
*/

// TURN is optional at the env level but effectively required in production:
// STUN alone cannot traverse symmetric NAT / many campus firewalls, which is
// exactly the network environment your target users are on.
const turnUrl = import.meta.env.VITE_TURN_URL;
const turnTlsUrl = import.meta.env.VITE_TURN_TLS_URL;
const turnUsername = import.meta.env.VITE_TURN_USERNAME;
const turnCredential = import.meta.env.VITE_TURN_CREDENTIAL;

const iceServers = [
  { urls: "stun:stun.l.google.com:19302" },
  { urls: "stun:stun1.l.google.com:19302" },
];
const turnUrls = [turnUrl, turnTlsUrl]
  .filter(Boolean)
  .flatMap((url) => url.split(",").map((entry) => entry.trim()).filter(Boolean));
function getTcpFallbackUrl(url) {
  if (!/^turn:/i.test(url) || /^turns:/i.test(url)) return null;

  const queryIndex = url.indexOf("?");
  if (queryIndex === -1) return `${url}?transport=tcp`;

  const baseUrl = url.slice(0, queryIndex);
  const query = url.slice(queryIndex + 1);
  if (/(^|&)transport=/i.test(query)) {
    return `${baseUrl}?${query.replace(/(^|&)transport=[^&]*/i, "$1transport=tcp")}`;
  }
  return `${url}&transport=tcp`;
}
if (turnUsername && turnCredential) {
  if (turnUrl) {
    const udpAndTcpUrls = turnUrls
      .filter((url) => /^turn:/i.test(url))
      .flatMap((url) => [url, getTcpFallbackUrl(url)].filter(Boolean));
    if (udpAndTcpUrls.length) {
      iceServers.push({
        urls: [...new Set(udpAndTcpUrls)],
        username: turnUsername,
        credential: turnCredential,
      });
    }
  }
  if (turnTlsUrl) {
    const tlsUrls = turnUrls.filter((url) => /^turns:/i.test(url));
    if (tlsUrls.length) {
      iceServers.push({
        urls: [...new Set(tlsUrls)],
        username: turnUsername,
        credential: turnCredential,
      });
    }
  }
}

const rtcConfiguration = { iceServers, iceCandidatePoolSize: 4 };

const MATCH_PROPOSAL_TIMEOUT_MS = 4000;
const SEARCH_TIMEOUT_MS = 45000;
const ICE_DISCONNECT_GRACE_MS = 2500;
const PARTNER_DISCONNECT_GRACE_MS = 5000;
const ICE_CONNECT_TIMEOUT_MS = 20000;
const ICE_RESTART_TIMEOUT_MS = 12000;
const PARTNER_JOIN_TIMEOUT_MS = 10000;
const AUTH_SESSION_TIMEOUT_MS = 10000;

const EMPTY_ACTIVITY_DATA = { days: {} };

function getActivityStorageKey(userId) {
  return `awra_activity_${userId}`;
}

function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

function formatPracticeTime(minutes) {
  return `Session complete — you've practiced ${minutes} min${minutes === 1 ? "" : "s"} today.`;
}

function base64UrlToUint8Array(value) {
  const padding = "=".repeat((4 - (value.length % 4)) % 4);
  const base64 = (value + padding).replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(window.atob(base64), (character) => character.charCodeAt(0));
}

function readActivityData(userId) {
  try {
    const stored = window.localStorage.getItem(getActivityStorageKey(userId));
    if (!stored) return EMPTY_ACTIVITY_DATA;

    const data = JSON.parse(stored);
    if (
      !data ||
      !data.days ||
      typeof data.days !== "object" ||
      Array.isArray(data.days)
    ) {
      throw new Error("Stored practice activity has an invalid format.");
    }
    const days = Object.fromEntries(
      Object.entries(data.days).map(([dateKey, value]) => {
        const day = value && typeof value === "object" ? value : {};
        const storedSeconds = Number(day.seconds);
        const storedSessions = Number(day.sessions);
        return [
          dateKey,
          {
            ...day,
            seconds: Number.isFinite(storedSeconds) ? Math.max(0, storedSeconds) : 0,
            sessions: Number.isFinite(storedSessions)
              ? Math.max(0, Math.floor(storedSessions))
              : 0,
          },
        ];
      }),
    );
    return { days };
  } catch (error) {
    logError("activity-storage-read", error);
    return EMPTY_ACTIVITY_DATA;
  }
}

function writeActivityData(userId, data) {
  try {
    window.localStorage.setItem(getActivityStorageKey(userId), JSON.stringify(data));
  } catch (error) {
    logError("activity-storage-write", error);
  }
}

function addActivitySeconds(data, timestamp, durationSeconds) {
  if (
    !Number.isFinite(timestamp) ||
    !Number.isFinite(durationSeconds) ||
    durationSeconds <= 0
  ) {
    return data;
  }

  const days = { ...data.days };
  let cursor = timestamp;
  let remaining = durationSeconds;

  while (remaining > 0) {
    const date = new Date(cursor);
    const dateKey = getLocalDateKey(date);
    const nextMidnight = new Date(date);
    nextMidnight.setHours(24, 0, 0, 0);
    const secondsInDate = Math.max(1, Math.ceil((nextMidnight.getTime() - cursor) / 1000));
    const seconds = Math.min(remaining, secondsInDate);
    const day = days[dateKey] || { seconds: 0, sessions: 0 };
    const storedSeconds = Number(day.seconds);
    days[dateKey] = {
      ...day,
      seconds: (Number.isFinite(storedSeconds) ? Math.max(0, storedSeconds) : 0) + seconds,
    };
    cursor += seconds * 1000;
    remaining -= seconds;
  }

  return { ...data, days };
}

// Centralized seam for real telemetry later. Replace the console.error with
// Sentry.captureException / PostHog capture / etc. when you wire one up.
function logError(context, error) {
  console.error(`[AWRA:${context}]`, error);
}

/* TODO: Re-enable guest flow: restore anonymous guest ID generation.
function makeId() {
  return globalThis.crypto?.randomUUID?.() ?? `user-${Date.now()}-${Math.random()}`;
}

function getOrCreateGuestId() {
  try {
    const stored = window.localStorage.getItem("awra_guest_id");
    if (stored) return stored;
    const id = makeId();
    window.localStorage.setItem("awra_guest_id", id);
    return id;
  } catch (error) {
    logError("guest-id-storage", error);
    return makeId();
  }
}
*/

function removeChannel(channel) {
  if (!channel || !supabase) return;
  try {
    void supabase.removeChannel(channel)
      .then((status) => {
        if (status !== "ok") {
          logError("channel-remove", { channel: channel.topic, status });
        }
      })
      .catch((error) => logError("channel-remove", error));
  } catch (error) {
    logError("channel-remove", error);
  }
}

async function sendChannelEvent(channel, subscribed, event, payload) {
  if (!channel || !subscribed) return false;
  try {
    const result = await channel.send({ type: "broadcast", event, payload });
    if (result !== "ok") {
      logError("send-channel-event", { event, channel: channel.topic, status: result });
      return false;
    }
    return true;
  } catch (error) {
    logError(`send-${event}`, error);
    return false;
  }
}

async function sendRoomEvent(session, event, payload) {
  return sendChannelEvent(session.roomChannel, session.roomSubscribed, event, payload);
}

async function sendLobbyEvent(session, event, payload) {
  return sendChannelEvent(session.lobbyChannel, session.lobbySubscribed, event, payload);
}

function enqueueSignal(session, task) {
  const queued = session.signalQueue.then(() => {
    if (session.disposed) return;
    return task();
  });
  session.signalQueue = queued.catch((error) => {
    logError("signal-queue", error);
  });
  return session.signalQueue;
}

// --- Generic per-session timeout tracking --------------------------------
function createUniqueId() {
  return globalThis.crypto?.randomUUID?.() ??
    `${Date.now()}-${Math.random().toString(36).slice(2)}`;
}

function createCallSession(userId, initialTopic) {
  return {
    userId,
    matchSessionId: createUniqueId(),
    currentTopic: initialTopic,
    pendingLocalCandidates: [],
    pendingRemoteCandidates: [],
    signalQueue: Promise.resolve(),
    offerSent: false,
    roomSubscribed: false,
    lobbySubscribed: false,
    partnerSeen: false,
    matchState: "waiting", // "waiting" | "proposed" | "matched"
    proposedPartner: null,
    proposedPartnerSessionId: null,
    proposedRoomId: null,
    partnerUserId: null,
    partnerSessionId: null,
    roomId: null,
    activityLogAttempted: false,
    activityRecorded: false,
    activityRecordedSeconds: 0,
    finishStarted: false,
    speakingSessionInsertAttempted: false,
    speakingSessionFinalizationPromise: null,
    disposed: false,
    lobbyChannel: null,
    roomChannel: null,
    localStream: null,
    peerConnection: null,
    timeouts: {},
  };
}

function setSessionTimeout(session, key, callback, ms) {
  clearSessionTimeout(session, key);
  session.timeouts[key] = window.setTimeout(() => {
    session.timeouts[key] = null;
    callback();
  }, ms);
}

function clearSessionTimeout(session, key) {
  if (session.timeouts[key]) {
    window.clearTimeout(session.timeouts[key]);
    session.timeouts[key] = null;
  }
}

function clearAllSessionTimeouts(session) {
  Object.keys(session.timeouts).forEach((key) => clearSessionTimeout(session, key));
}

function disposeSession(session, audioRef) {
  if (!session || session.disposed) return;
  session.disposed = true;
  clearAllSessionTimeouts(session);

  if (session.peerConnection) {
    session.peerConnection.onicecandidate = null;
    session.peerConnection.onicecandidateerror = null;
    session.peerConnection.onicegatheringstatechange = null;
    session.peerConnection.ontrack = null;
    session.peerConnection.onconnectionstatechange = null;
    session.peerConnection.oniceconnectionstatechange = null;
    session.peerConnection.onsignalingstatechange = null;
    session.peerConnection.onnegotiationneeded = null;
    try {
      session.peerConnection.close();
    } catch (error) {
      logError("peer-connection-close", error);
    }
  }
  try {
    session.localStream?.getTracks().forEach((track) => {
      try {
        track.onended = null;
        track.stop();
      } catch (error) {
        logError("local-media-stop", error);
      }
    });
  } catch (error) {
    logError("local-media-stop", error);
  }
  try {
    if (audioRef.current) audioRef.current.srcObject = null;
  } catch (error) {
    logError("remote-audio-cleanup", error);
  }
  removeChannel(session.lobbyChannel);
  removeChannel(session.roomChannel);
}

export default function App() {
  // Auth state
  const [session, setSession] = useState(null);
  const [authLoading, setAuthLoading] = useState(Boolean(supabase));
  const [profile, setProfile] = useState(null);
  const [profileUserId, setProfileUserId] = useState(null);
  const [profileError, setProfileError] = useState("");
  const [tasks, setTasks] = useState([]);
  const [tasksLoading, setTasksLoading] = useState(false);
  const [taskTitle, setTaskTitle] = useState("");
  const [taskDate, setTaskDate] = useState(getLocalDateKey(new Date()));
  const [taskTime, setTaskTime] = useState("");
  const [taskReminderEnabled, setTaskReminderEnabled] = useState(false);
  const [taskSubmitting, setTaskSubmitting] = useState(false);
  const [taskError, setTaskError] = useState("");
  const [pendingTaskIds, setPendingTaskIds] = useState([]);
  const [sessionCompletionMessage, setSessionCompletionMessage] = useState("");
  const [pushPending, setPushPending] = useState(false);
  const [pushError, setPushError] = useState("");
  const [pushEnabled, setPushEnabled] = useState(false);
  const [authMode, setAuthMode] = useState("signin"); // "signin" | "signup"
  const [showAuthScreen, setShowAuthScreen] = useState(false);
  const [fullName, setFullName] = useState("");
  const [englishLevel, setEnglishLevel] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [authSubmitting, setAuthSubmitting] = useState(false);
  const activitySummaryUserIdRef = useRef(null);

  function resetUserScopedState(userId = null) {
    activitySummaryUserIdRef.current = userId;
    setTasks([]);
    setTasksLoading(Boolean(userId));
    setTaskError("");
    setTaskTitle("");
    setTaskDate(getLocalDateKey(new Date()));
    setTaskTime("");
    setTaskReminderEnabled(false);
    setTaskSubmitting(false);
    setPendingTaskIds([]);
    setSessionCompletionMessage("");
    setPushPending(false);
    setPushError("");
    setPushEnabled(false);

    if (!userId) {
      setProfile(null);
      setProfileUserId(null);
      setProfileError("");
    }
  }

  /* TODO: Re-enable guest flow: restore guest position and VIP form state.
  const [showGuestForm, setShowGuestForm] = useState(false);
  const [advisorPositionInput, setAdvisorPositionInput] = useState("");
  const [vipIdInput, setVipIdInput] = useState("");
  const [advisorPosition, setAdvisorPosition] = useState(null);
  */

  // Call & practice state
  const [callState, setCallState] = useState("idle"); // "idle" | "searching" | "connecting" | "connected"
  const [remainingSeconds, setRemainingSeconds] = useState(600);
  const [muted, setMuted] = useState(false);
  const [errorMessage, setErrorMessage] = useState("");
  const [connectionStatus, setConnectionStatus] = useState("");
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const audioRef = useRef(null);
  const sessionRef = useRef(null);

  const user = session?.user ?? null;
  const activeUserId = user?.id ?? null;
  const activeProfile = profileUserId === activeUserId ? profile : null;
  const activeProfileError = profileUserId === activeUserId ? profileError : "";
  const { activitySummary, refresh: refreshActivitySummary } = useActivitySummary(supabase, activeUserId);
  const { onlineCount, status: onlineUsersStatus } = useOnlineUsers(supabase, activeUserId);
  const practiceReminders = usePracticeReminders(tasks);
  const {
    notifications,
    unreadCount,
    error: notificationError,
    pendingIds: notificationPendingIds,
    markNotificationRead,
    markAllNotificationsRead,
  } = useNotifications(supabase, activeUserId);
  const activityDataByUserRef = useRef(new Map());
  const [activityDataState, setActivityDataState] = useState(() => ({
    userId: activeUserId,
    data: activeUserId ? readActivityData(activeUserId) : EMPTY_ACTIVITY_DATA,
  }));
  if (
    activityDataState.userId &&
    !activityDataByUserRef.current.has(activityDataState.userId)
  ) {
    activityDataByUserRef.current.set(activityDataState.userId, activityDataState.data);
  }
  const getActivityDataForUser = useCallback((userId) => {
    if (!userId) return EMPTY_ACTIVITY_DATA;
    const cachedData = activityDataByUserRef.current.get(userId);
    if (cachedData) return cachedData;
    const storedData = readActivityData(userId);
    activityDataByUserRef.current.set(userId, storedData);
    return storedData;
  }, []);
  const activityData = activityDataState.userId === activeUserId
    ? activityDataState.data
    : getActivityDataForUser(activeUserId);

  const updateActivityData = useCallback((
    nextData,
    userId = activeUserId,
    updateReactState = true,
  ) => {
    if (!userId) return;
    activityDataByUserRef.current.set(userId, nextData);
    if (updateReactState) setActivityDataState({ userId, data: nextData });
    writeActivityData(userId, nextData);
  }, [activeUserId]);
  const recordSessionActivity = useCallback((callSession, updateUi = true) => {
    if (
      !callSession?.practiceStartedAt ||
      callSession.activityRecorded
    ) return;
    callSession.activityRecorded = true;

    const finishedAt = new Date();
    const durationSeconds = Math.min(
      600,
      Math.max(0, Math.floor((finishedAt.getTime() - callSession.practiceStartedAt) / 1000)),
    );
    if (durationSeconds <= 0) return;

    let nextData = getActivityDataForUser(callSession.userId);
    const unrecordedSeconds = durationSeconds - (callSession.activityRecordedSeconds || 0);
    if (unrecordedSeconds > 0) {
      nextData = addActivitySeconds(
        nextData,
        callSession.practiceStartedAt + (callSession.activityRecordedSeconds || 0) * 1000,
        unrecordedSeconds,
      );
    }

    const startDateKey = getLocalDateKey(new Date(callSession.practiceStartedAt));
    const startDay = nextData.days[startDateKey] || { seconds: 0, sessions: 0 };
    const storedSessions = Number(startDay.sessions);
    const days = {
      ...nextData.days,
      [startDateKey]: {
        ...startDay,
        sessions: (Number.isFinite(storedSessions) ? Math.max(0, storedSessions) : 0) + 1,
      },
    };
    const nextActivityData = { ...nextData, days };
    const showCompletion = updateUi && activeUserId === callSession.userId;
    updateActivityData(nextActivityData, callSession.userId, showCompletion);

    if (!showCompletion) return;
    const practicedTodayMinutes = getActivityMinutesForLocalDate(
      nextActivityData,
      finishedAt,
    );
    setSessionCompletionMessage(formatPracticeTime(practicedTodayMinutes));
    void showBrowserNotification(
      "Session complete",
      `You've practiced ${practicedTodayMinutes} min${practicedTodayMinutes === 1 ? "" : "s"} today.`,
      `awra-session-complete-${getLocalDateKey(finishedAt)}`,
    );
  }, [activeUserId, getActivityDataForUser, updateActivityData]);

  // Keep the auth callback synchronous; load profile data in a separate effect.
  useEffect(() => {
    if (!supabase) {
      return undefined;
    }

    let active = true;
    let authEventReceived = false;
    let sessionTimeoutId = null;
    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((_event, nextSession) => {
      if (!active) return;
      authEventReceived = true;
      setSession(nextSession);
      const nextUserId = nextSession?.user?.id ?? null;
      if (activitySummaryUserIdRef.current !== nextUserId || !nextUserId) {
        resetUserScopedState(nextUserId);
      }
      setAuthError("");
    });

    async function loadSession() {
      try {
        const { data, error } = await Promise.race([
          supabase.auth.getSession(),
          new Promise((_, reject) => {
            sessionTimeoutId = window.setTimeout(() => {
              reject(new Error("Timed out while checking your session. Please try again."));
            }, AUTH_SESSION_TIMEOUT_MS);
          }),
        ]);
        if (error) throw error;
        if (active && !authEventReceived) {
          const nextUserId = data.session?.user?.id ?? null;
          activitySummaryUserIdRef.current = nextUserId;
          resetUserScopedState(nextUserId);
          setSession(data.session);
        }
      } catch (error) {
        if (active) logError("get-session", error);
        if (active && !authEventReceived) {
          activitySummaryUserIdRef.current = null;
          resetUserScopedState();
          setSession(null);
          setAuthError(error?.message || "Unable to load your session. Please try again.");
        }
      } finally {
        if (sessionTimeoutId !== null) {
          window.clearTimeout(sessionTimeoutId);
          sessionTimeoutId = null;
        }
        if (active) setAuthLoading(false);
      }
    }

    void loadSession();
    return () => {
      active = false;
      if (sessionTimeoutId !== null) window.clearTimeout(sessionTimeoutId);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let cancelled = false;

    if (!activeUserId || !supabase) {
      return undefined;
    }

    async function loadProfile() {
      try {
        const { data, error } = await supabase
          .from("profiles")
          .select("*")
          .eq("id", activeUserId)
          .maybeSingle();
        if (error) throw error;
        if (!cancelled) {
          if (!data) {
            logError("profile-fetch", new Error(`No profile row found for user ${activeUserId}.`));
            setProfile(null);
            setProfileUserId(activeUserId);
            setProfileError("");
            return;
          }
          setProfile(data);
          setProfileUserId(activeUserId);
          setProfileError("");
        }
      } catch (error) {
        if (!cancelled) {
          logError("profile-fetch", error);
          setProfile(null);
          setProfileUserId(activeUserId);
          setProfileError(error?.message || "Unable to load your profile.");
        }
      }
    }

    void loadProfile();
    return () => {
      cancelled = true;
    };
  }, [activeUserId]);

  useEffect(() => {
    let cancelled = false;
    if (!activeUserId || !supabase) return undefined;
    async function loadTasks() {
      try {
        const { data, error } = await supabase
          .from("tasks")
          .select("*")
          .order("is_completed", { ascending: true })
          .order("created_at", { ascending: false });
        if (error) throw error;
        if (!cancelled) {
          setTasks(data ?? []);
          setTaskError("");
        }
      } catch (error) {
        if (!cancelled) {
          logError("tasks-fetch", error);
          setTaskError("Unable to load tasks. Please try again.");
        }
      } finally {
        if (!cancelled) setTasksLoading(false);
      }
    }

    void loadTasks();
    return () => {
      cancelled = true;
    };
  }, [activeUserId]);

  useEffect(() => {
    let cancelled = false;
    if (
      !activeUserId ||
      !supabase ||
      !("serviceWorker" in navigator) ||
      !("PushManager" in window)
    ) {
      if (activeUserId && supabase) {
        console.warn("Push notification status is unavailable in this browser.");
      }
      return undefined;
    }

    async function checkPushSubscription() {
      try {
        const registration = await navigator.serviceWorker.ready;
        const subscription = await registration.pushManager.getSubscription();
        if (!subscription) {
          if (!cancelled) setPushEnabled(false);
          return;
        }

        const { data, error } = await supabase
          .from("push_subscriptions")
          .select("id")
          .eq("user_id", activeUserId)
          .eq("endpoint", subscription.endpoint)
          .maybeSingle();
        if (error) throw error;
        if (!cancelled) setPushEnabled(Boolean(data));
      } catch (error) {
        if (!cancelled) console.warn("Unable to check push notification status.", error);
      }
    }

    void checkPushSubscription();
    return () => {
      cancelled = true;
    };
  }, [activeUserId]);

  async function addTask(event) {
    event.preventDefault();
    const trimmedTitle = taskTitle.trim();
    if (!trimmedTitle || taskSubmitting) return;
    if (!activeUserId || !supabase) {
      setTaskError("Sign in to add a task.");
      return;
    }

    let utcSchedule = null;
    if (taskTime) {
      try {
        utcSchedule = localScheduleToUtc(taskDate, taskTime);
      } catch (error) {
        setTaskError(error.message);
        return;
      }
    } else if (taskReminderEnabled) {
      setTaskError("Choose a date and time to enable this reminder.");
      return;
    }

    setTaskSubmitting(true);
    setTaskError("");
    try {
      const newTask = {
        user_id: activeUserId,
        title: trimmedTitle,
        reminder_enabled: taskReminderEnabled,
        ...(utcSchedule ?? {}),
      };
      const { data, error } = await supabase
        .from("tasks")
        .insert(newTask)
        .select("*")
        .single();
      if (error) throw error;
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTasks((currentTasks) => [data, ...currentTasks]);
        setTaskTitle("");
        setTaskTime("");
        setTaskReminderEnabled(false);
      }
    } catch (error) {
      logError("task-add", error);
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTaskError("Unable to add this task. Please try again.");
      }
    } finally {
      if (activitySummaryUserIdRef.current === activeUserId) setTaskSubmitting(false);
    }
  }

  async function saveTaskReminder(taskId, schedule) {
    const task = tasks.find((item) => item.id === taskId);
    if (!activeUserId || !supabase || !task || pendingTaskIds.includes(taskId)) return;

    let utcSchedule = null;
    if (schedule.localTime) {
      try {
        utcSchedule = localScheduleToUtc(schedule.localDate, schedule.localTime);
      } catch (error) {
        setTaskError(error.message);
        return;
      }
    } else if (schedule.reminderEnabled) {
      setTaskError("Choose a date and time to enable this reminder.");
      return;
    }

    const updates = {
      reminder_enabled: schedule.reminderEnabled,
      reminded_for_date: null,
      ...(utcSchedule ?? { scheduled_time: null }),
    };
    setTaskPending(taskId, true);
    setTaskError("");
    try {
      const { data, error } = await supabase
        .from("tasks")
        .update(updates)
        .eq("id", taskId)
        .eq("user_id", activeUserId)
        .select("*")
        .single();
      if (error) throw error;
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTasks((currentTasks) => currentTasks.map((item) => (
          item.id === taskId ? data : item
        )));
      }
    } catch (error) {
      logError("task-reminder-update", error);
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTaskError("Unable to update this task reminder. Please try again.");
      }
    } finally {
      if (activitySummaryUserIdRef.current === activeUserId) setTaskPending(taskId, false);
    }
  }

  async function enablePushNotifications() {
    if (!activeUserId || !supabase || pushPending) return;
    setPushPending(true);
    setPushError("");

    try {
      if (
        !("serviceWorker" in navigator) ||
        !("PushManager" in window) ||
        !("Notification" in window)
      ) {
        throw new Error("Push notifications are not supported by this browser.");
      }
      const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
      if (!vapidPublicKey) {
        throw new Error("VITE_VAPID_PUBLIC_KEY is not configured for this build.");
      }

      if (Notification.permission !== "granted") {
        throw new Error("Browser notification permission has not been granted.");
      }

      const registration = await navigator.serviceWorker.ready;
      const subscription = await registration.pushManager.getSubscription()
        ?? await registration.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: base64UrlToUint8Array(vapidPublicKey),
        });
      const subscriptionKeys = subscription.toJSON().keys;
      const p_endpoint = subscription.endpoint;
      const p_p256dh = subscriptionKeys?.p256dh ?? null;
      const p_auth = subscriptionKeys?.auth ?? null;
      if (!p_endpoint) {
        throw new Error("The browser returned a push subscription without an endpoint.");
      }

      const { data: sessionData, error: sessionError } = await supabase.auth.getSession();
      if (sessionError) throw sessionError;
      if (sessionData.session?.user?.id !== activeUserId) {
        throw new Error("Sign in again before saving your notification settings.");
      }

      const { error } = await supabase.rpc("upsert_push_subscription", {
        p_endpoint,
        p_p256dh,
        p_auth,
      });
      if (error) {
        throw new Error(`Unable to save your push subscription: ${error.message}`);
      }
      setPushEnabled(true);

    } catch (error) {
      logError("push-subscription-enable", error);
      setPushError(error.message || "Unable to enable push notifications.");
    } finally {
      setPushPending(false);
    }
  }

  async function enableTaskNotifications() {
    const permission = await practiceReminders.enableNotifications();
    if (permission === "granted") await enablePushNotifications();
  }

  function setTaskPending(taskId, pending) {
    setPendingTaskIds((currentIds) => (
      pending
        ? currentIds.includes(taskId) ? currentIds : [...currentIds, taskId]
        : currentIds.filter((id) => id !== taskId)
    ));
  }

  async function toggleTaskCompletion(taskId) {
    const task = tasks.find((item) => item.id === taskId);
    if (!activeUserId || !supabase || !task || pendingTaskIds.includes(taskId)) return;

    const nextCompleted = !task.is_completed;
    const nextCompletedAt = nextCompleted ? new Date().toISOString() : null;
    setTaskPending(taskId, true);
    setTaskError("");
    setTasks((currentTasks) => currentTasks.map((item) => (
      item.id === taskId
        ? { ...item, is_completed: nextCompleted, completed_at: nextCompletedAt }
        : item
    )));

    try {
      const { error } = await supabase
        .from("tasks")
        .update({
          is_completed: nextCompleted,
          completed_at: nextCompletedAt,
        })
        .eq("id", taskId)
        .eq("user_id", activeUserId);
      if (error) throw error;
    } catch (error) {
      logError("task-toggle", error);
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTasks((currentTasks) => currentTasks.map((item) => (
          item.id === taskId
            ? {
                ...item,
                is_completed: task.is_completed,
                completed_at: task.completed_at,
              }
            : item
        )));
        setTaskError("Unable to update this task. Please try again.");
      }
    } finally {
      if (activitySummaryUserIdRef.current === activeUserId) setTaskPending(taskId, false);
    }
  }

  async function deleteTask(taskId) {
    if (!activeUserId || !supabase || pendingTaskIds.includes(taskId)) return;
    setTaskPending(taskId, true);
    setTaskError("");
    try {
      const { error } = await supabase
        .from("tasks")
        .delete()
        .eq("id", taskId)
        .eq("user_id", activeUserId);
      if (error) throw error;
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTasks((currentTasks) => currentTasks.filter((task) => task.id !== taskId));
      }
    } catch (error) {
      logError("task-delete", error);
      if (activitySummaryUserIdRef.current === activeUserId) {
        setTaskError("Unable to delete this task. Please try again.");
      }
    } finally {
      if (activitySummaryUserIdRef.current === activeUserId) setTaskPending(taskId, false);
    }
  }

  function startSpeakingSession(callSession) {
    if (
      !callSession ||
      callSession.speakingSessionInsertAttempted ||
      !callSession.userId ||
      !supabase
    ) {
      return callSession?.speakingSessionStartPromise ?? null;
    }

    callSession.speakingSessionInsertAttempted = true;
    callSession.speakingSessionStartedAt = Date.now();
    callSession.speakingSessionStartPromise = (async () => {
      try {
        const { data, error } = await supabase
          .from("speaking_sessions")
          .insert({
            user_id: callSession.userId,
            partner_id: callSession.partnerUserId ?? null,
            prompt_text: callSession.currentTopic ?? null,
            status: "active",
            target_seconds: 600,
            duration_seconds: 0,
          })
          .select("id")
          .single();
        if (error) throw error;

        callSession.speakingSessionId = data.id;
        return data.id;
      } catch (error) {
        logError("speaking-session-start", error);
        return null;
      }
    })();

    return callSession.speakingSessionStartPromise;
  }

  const finalizeSession = useCallback(async (endStatus, callSession = sessionRef.current) => {
    if (!callSession) return Promise.resolve(null);
    if (callSession.speakingSessionFinalizationPromise) {
      return callSession.speakingSessionFinalizationPromise;
    }
    if (
      !callSession.practiceStartedAt &&
      !callSession.speakingSessionInsertAttempted &&
      !callSession.speakingSessionId
    ) {
      return Promise.resolve(null);
    }

    callSession.speakingSessionFinalizationPromise = (async () => {
      let sessionId = null;
      try {
        const practiceStartedAt = callSession.practiceStartedAt;
        const activityElapsedSeconds = practiceStartedAt
          ? Math.min(600, Math.max(0, Math.floor((Date.now() - practiceStartedAt) / 1000)))
          : 0;

        if (
          practiceStartedAt &&
          activityElapsedSeconds > 0 &&
          !callSession.activityLogAttempted &&
          supabase
        ) {
          callSession.activityLogAttempted = true;
          try {
            await logCompletedSessionMinutes(supabase, callSession.userId, activityElapsedSeconds);
            void refreshActivitySummary();
          } catch (activityError) {
            logError("activity-log", activityError);
          }
        }

        sessionId =
          callSession.speakingSessionId ??
          (await callSession.speakingSessionStartPromise);
        if (!sessionId || !supabase) return null;

        const startedAt = callSession.speakingSessionStartedAt;
        const elapsedSeconds = startedAt
          ? Math.min(600, Math.max(0, Math.round((Date.now() - startedAt) / 1000)))
          : 0;
        const { data, error } = await supabase.rpc("finish_speaking_session", {
          p_session_id: sessionId,
          p_duration_seconds: elapsedSeconds,
          p_status: endStatus,
        });
        if (error) throw error;
        void refreshActivitySummary();
        return data;
      } catch (error) {
        logError("speaking-session-finish", error);
        return null;
      }
    })();

    return callSession.speakingSessionFinalizationPromise;
  }, [refreshActivitySummary]);

  const finishCall = useCallback((message = "", endStatusOverride = null) => {
    const session = sessionRef.current;
    if (!session || session.finishStarted) return;
    session.finishStarted = true;
    sessionRef.current = null;
    if (
      session?.practiceStartedAt ||
      session?.speakingSessionInsertAttempted ||
      session?.speakingSessionId
    ) {
      const elapsedSeconds = session.speakingSessionStartedAt
        ? Math.min(
            600,
            Math.max(0, Math.round((Date.now() - session.speakingSessionStartedAt) / 1000)),
          )
        : 0;
      const endStatus = endStatusOverride ?? (elapsedSeconds >= 600 ? "completed" : "cancelled");
      void finalizeSession(endStatus, session);
    }
    recordSessionActivity(session);
    disposeSession(session, audioRef);
    setCallState("idle");
    setRemainingSeconds(600);
    setMuted(false);
    setConnectionStatus("");
    setAudioPlaybackBlocked(false);
    setErrorMessage(message);
  }, [finalizeSession, recordSessionActivity]);

  function failSession(session, message, status = "disconnected") {
    if (!session || session.disposed || sessionRef.current !== session) return;
    finishCall(message, status);
  }

  const finishCallRef = useRef(finishCall);
  const finalizeSessionRef = useRef(finalizeSession);
  const recordSessionActivityRef = useRef(recordSessionActivity);
  useEffect(() => {
    finishCallRef.current = finishCall;
    finalizeSessionRef.current = finalizeSession;
    recordSessionActivityRef.current = recordSessionActivity;
  }, [finishCall, finalizeSession, recordSessionActivity]);

  useEffect(() => {
    const handlePageHide = () => {
      if (sessionRef.current) finishCallRef.current("", "disconnected");
    };
    window.addEventListener("pagehide", handlePageHide);
    return () => window.removeEventListener("pagehide", handlePageHide);
  }, []);

  useEffect(() => {
    const live = sessionRef.current;
    if (live && live.userId !== activeUserId) {
      finishCall("Your account changed, so your practice session ended.");
    }
  }, [activeUserId, finishCall]);

  async function handleAuthSubmit(event) {
    event.preventDefault();
    if (authSubmitting) return;
    setAuthError("");

    const trimmedEmail = email.trim();
    const trimmedFullName = fullName.trim();
    const isBlankPassword = password.trim().length === 0;

    if (!trimmedEmail || isBlankPassword) {
      setAuthError("Enter both your email and password.");
      return;
    }
    if (authMode === "signup") {
      if (!trimmedFullName) {
        setAuthError("Enter your name.");
        return;
      }
      if (!englishLevel) {
        setAuthError("Select your English speaking level.");
        return;
      }
      if (password.length < 6) {
        setAuthError("Password must be at least 6 characters.");
        return;
      }
    }
    if (!supabase) {
      setAuthError("Supabase is not configured. Please configure authentication to continue.");
      return;
    }

    setAuthSubmitting(true);
    try {
      if (authMode === "signup") {
        const { data, error } = await supabase.auth.signUp({
          email: trimmedEmail,
          password,
          options: {
            data: {
              display_name: trimmedFullName,
              full_name: trimmedFullName,
              english_level: englishLevel,
            },
          },
        });
        if (error) throw error;
        if (data.user && !data.session) {
          setAuthError("Account created. Check your email to confirm, then sign in.");
          setAuthMode("signin");
        }
      } else {
        const { error } = await supabase.auth.signInWithPassword({
          email: trimmedEmail,
          password,
        });
        if (error) throw error;
      }
    } catch (error) {
      logError("auth-submit", error);
      setAuthError(error?.message || "Authentication failed. Please try again.");
    } finally {
      setAuthSubmitting(false);
    }
  }

  /* TODO: Re-enable guest flow: restore guest entry and VIP form submission.
  function continueAsGuest() {
    setAuthError("");
    // Only clear the inputs the first time the form opens — the trigger
    // button stays visible while the form is open, and re-clicking it
    // (e.g. after dismissing a VIP ID error) shouldn't wipe whatever the
    // person already typed.
    if (!showGuestForm) {
      setAdvisorPositionInput("");
      setVipIdInput("");
    }
    setShowGuestForm(true);
  }

  function handleGuestFormSubmit(event) {
    event.preventDefault();
    const trimmedPosition = advisorPositionInput.trim();
    const normalizedVipId = vipIdInput.trim().toUpperCase();
    const isVip = normalizedVipId ? VALID_VIP_IDS.has(normalizedVipId) : false;

    if (normalizedVipId && !isVip) {
      setAuthError("Invalid VIP ID. Leave blank to continue as a standard guest.");
      return;
    }

    setAuthError("");
    setShowGuestForm(false);
    setAdvisorPosition(trimmedPosition || null);
    setActiveUser({
      id: `${guestId}-guest`,
      email: "guest@awra.local",
      isGuest: true,
      user_metadata: {
        full_name: trimmedPosition || "Guest Speaker",
        english_level: "All Levels",
        badge: isVip ? "VIP" : null,
      },
    });
  }
  */

  async function handleSignOut() {
    finishCall();
    if (supabase && user) {
      try {
        const { error } = await supabase.auth.signOut();
        if (error) throw error;
      } catch (error) {
        logError("sign-out", error);
        setAuthError(error?.message || "Unable to sign out. Please try again.");
        return;
      }
    }
    setSession(null);
    resetUserScopedState();
    setAuthMode("signin");
    setShowAuthScreen(false);
    setFullName("");
    setEnglishLevel("");
    setEmail("");
    setPassword("");
    setAuthError("");
  }

  useEffect(() => {
    if (callState !== "connected") return undefined;

    const syncCallTimer = () => {
      const session = sessionRef.current;
      if (!session?.practiceStartedAt) return;

      const elapsedSeconds = Math.min(
        600,
        Math.max(0, Math.floor((Date.now() - session.practiceStartedAt) / 1000)),
      );
      setRemainingSeconds(600 - elapsedSeconds);
      if (elapsedSeconds >= 600) {
        finishCall("Your 10-minute practice session has ended.", "completed");
        return;
      }

      const recordedSeconds = session.activityRecordedSeconds || 0;
      const unrecordedSeconds = elapsedSeconds - recordedSeconds;
      if (unrecordedSeconds >= 60) {
        updateActivityData(
          addActivitySeconds(
            getActivityDataForUser(session.userId),
            session.practiceStartedAt + recordedSeconds * 1000,
            unrecordedSeconds,
          ),
          session.userId,
        );
        session.activityRecordedSeconds = elapsedSeconds;
      }
    };
    const intervalId = window.setInterval(syncCallTimer, 1000);
    document.addEventListener("visibilitychange", syncCallTimer);
    window.addEventListener("focus", syncCallTimer);
    window.addEventListener("pageshow", syncCallTimer);
    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener("visibilitychange", syncCallTimer);
      window.removeEventListener("focus", syncCallTimer);
      window.removeEventListener("pageshow", syncCallTimer);
    };
  }, [callState, finishCall, getActivityDataForUser, updateActivityData]);

  useEffect(
    () => () => {
      const session = sessionRef.current;
      sessionRef.current = null;
      if (session && !session.finishStarted) {
        session.finishStarted = true;
        recordSessionActivityRef.current(session, false);
        void finalizeSessionRef.current("disconnected", session);
      }
      disposeSession(session, audioRef);
    },
    [],
  );

  const formattedTime = `${String(Math.floor(remainingSeconds / 60)).padStart(2, "0")}:${String(
    remainingSeconds % 60,
  ).padStart(2, "0")}`;

  async function startRoom(session, partnerUserId, partnerSessionId, roomId) {
    session.partnerUserId = partnerUserId;
    session.partnerSessionId = partnerSessionId;
    session.roomId = roomId;
    session.currentTopic = getTopicForRoom(roomId).title;
    let roomSubscribeFailure = "";

    try {
      session.localStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
        video: false,
      });
      if (sessionRef.current !== session || session.disposed) {
        session.localStream.getTracks().forEach((track) => track.stop());
        return;
      }

      const peerConnection = new RTCPeerConnection(rtcConfiguration);
      session.peerConnection = peerConnection;
      session.localStream.getTracks().forEach((track) => {
        track.onended = () => {
          if (!session.disposed) {
            failSession(session, "Your microphone disconnected. Reconnect it and try again.");
          }
        };
        peerConnection.addTrack(track, session.localStream);
      });

      function markPracticeConnected() {
        if (
          session.disposed ||
          session.practiceStartedAt ||
          !session.partnerSeen ||
          peerConnection.connectionState !== "connected"
        ) return;

        clearSessionTimeout(session, "iceConnect");
        clearSessionTimeout(session, "iceRestart");
        setRemainingSeconds(600);
        session.practiceStartedAt = Date.now();
        session.activityRecordedSeconds = 0;
        setConnectionStatus("Connected.");
        setCallState("connected");
        void startSpeakingSession(session);
      }

      peerConnection.ontrack = (event) => {
        if (session.disposed || sessionRef.current !== session || !audioRef.current) return;
        audioRef.current.srcObject = event.streams[0] ?? new MediaStream([event.track]);
        void audioRef.current.play()
          .then(() => {
            if (!session.disposed && sessionRef.current === session) {
              setAudioPlaybackBlocked(false);
            }
          })
          .catch((error) => {
            if (session.disposed || sessionRef.current !== session) return;
            logError("remote-audio-play", error);
            setAudioPlaybackBlocked(true);
          });
      };
      peerConnection.onicecandidate = (event) => {
        if (session.disposed) return;
        if (!event.candidate) {
          console.info("[AWRA:ice-candidate]", {
            event: "gathering-complete",
            iceGatheringState: peerConnection.iceGatheringState,
          });
          return;
        }
        const candidate = event.candidate.toJSON();
        const candidateLine = event.candidate.candidate;
        const candidateType = candidateLine.match(/\btyp\s+(host|srflx|relay)\b/i)?.[1]?.toLowerCase()
          ?? "unknown";
        const protocol = candidateLine.trim().split(/\s+/)[2]?.toLowerCase() ?? "unknown";
        console.info("[AWRA:ice-candidate]", {
          type: candidateType,
          protocol,
          iceGatheringState: peerConnection.iceGatheringState,
        });
        if (!session.roomSubscribed) {
          session.pendingLocalCandidates.push(candidate);
        } else {
          void sendRoomEvent(session, "webrtc_ice_candidate", {
            userId: session.userId,
            candidate,
          });
        }
      };

      const logPeerConnectionState = (event) => {
        console.info("[AWRA:webrtc-state]", {
          event,
          iceGatheringState: peerConnection.iceGatheringState,
          iceConnectionState: peerConnection.iceConnectionState,
          connectionState: peerConnection.connectionState,
          signalingState: peerConnection.signalingState,
        });
      };
      peerConnection.onicecandidateerror = (event) => {
        logError("ice-candidate-error", {
          url: event.url,
          errorCode: event.errorCode,
          errorText: event.errorText,
        });
      };
      function restartIceAfterFailure(immediate = false) {
        if (session.disposed || session.iceRestarting) return;
        session.iceRestarting = true;
        setConnectionStatus("Connection interrupted. Reconnecting…");

        const restart = () => {
          if (session.disposed) return;
          if (!["disconnected", "failed"].includes(peerConnection.iceConnectionState)) {
            session.iceRestarting = false;
            return;
          }

          try {
            peerConnection.restartIce();
            setSessionTimeout(session, "iceRestart", () => {
              if (session.disposed) return;
              if (peerConnection.iceConnectionState === "connected") {
                session.iceRestarting = false;
                return;
              }
              failSession(session, "The voice connection was lost. Please try again.");
            }, ICE_RESTART_TIMEOUT_MS);
          } catch (error) {
            session.iceRestarting = false;
            logError("ice-restart", error);
            failSession(session, "The voice connection was lost. Please try again.");
          }
        };

        if (immediate) {
          restart();
        } else {
          setSessionTimeout(session, "iceDisconnect", restart, ICE_DISCONNECT_GRACE_MS);
        }
      }

      peerConnection.onicegatheringstatechange = () => logPeerConnectionState("ice-gathering");
      peerConnection.oniceconnectionstatechange = () => {
        logPeerConnectionState("ice-connection");
        const state = peerConnection.iceConnectionState;
        if (session.disposed) return;

        if (state === "connected" || state === "completed") {
          clearSessionTimeout(session, "iceDisconnect");
          clearSessionTimeout(session, "iceRestart");
          session.iceRestarting = false;
          setConnectionStatus("Connected.");
          markPracticeConnected();
        } else if (state === "disconnected") {
          restartIceAfterFailure();
        } else if (state === "failed") {
          restartIceAfterFailure(true);
        } else if (state === "checking" || state === "new") {
          setConnectionStatus("Establishing a secure voice connection…");
        }
      };
      peerConnection.onsignalingstatechange = () => logPeerConnectionState("signaling");
      peerConnection.onconnectionstatechange = () => {
        logPeerConnectionState("connection");
        const state = peerConnection.connectionState;
        if (session.disposed) return;

        if (state === "connected") {
          setConnectionStatus("Connected.");
          markPracticeConnected();
        } else if (state === "connecting" || state === "new") {
          setConnectionStatus("Establishing a secure voice connection…");
        } else if (state === "disconnected" || state === "failed") {
          setConnectionStatus("Connection interrupted. Reconnecting…");
          if (peerConnection.iceConnectionState === "disconnected") {
            restartIceAfterFailure();
          } else if (peerConnection.iceConnectionState === "failed") {
            restartIceAfterFailure(true);
          } else if (state === "failed") {
            failSession(session, "The voice connection was lost. Please try again.");
          }
        }

        if (state === "closed") {
          failSession(session, "The voice connection failed. Please try again.");
        }
      };

      async function maybeNegotiate({ force = false } = {}) {
        if (session.disposed || sessionRef.current !== session) return;
        if (session.userId.localeCompare(partnerUserId) >= 0) return;
        if (!session.partnerSeen || !session.roomSubscribed) return;
        if (!force && session.offerSent) return;
        if (peerConnection.signalingState !== "stable") return;

        return enqueueSignal(session, async () => {
          if (session.disposed || sessionRef.current !== session) return;
          if (!session.partnerSeen || !session.roomSubscribed) return;
          if (!force && session.offerSent) return;
          if (peerConnection.signalingState !== "stable") return;

          session.offerSent = true;
          try {
            const offer = await peerConnection.createOffer();
            await peerConnection.setLocalDescription(offer);
            const offerSent = await sendRoomEvent(session, "webrtc_offer", {
              userId: session.userId,
              description: peerConnection.localDescription.toJSON(),
            });
            const topicSent = await sendRoomEvent(session, "speaking_topic", {
              userId: session.userId,
              topic: session.currentTopic,
            });
            if (!offerSent || !topicSent) throw new Error("Unable to send room updates.");
          } catch (error) {
            logError("negotiation", error);
            failSession(session, "Couldn't establish the voice connection. Please try again.");
          }
        });
      }
      peerConnection.onnegotiationneeded = () => {
        void maybeNegotiate({ force: true });
      };

      const roomChannel = supabase.channel(`awra-room-${roomId}`, {
        config: {
          broadcast: { self: false },
          presence: { key: session.matchSessionId },
        },
      });
      session.roomChannel = roomChannel;
      let hasJoinedRoom = false;

      function trackRoomPresence() {
        return roomChannel.track({
          userId: session.userId,
          sessionId: session.matchSessionId,
        }).then((status) => {
          if (status !== "ok") throw new Error("Unable to join the voice room.");
          hasJoinedRoom = true;
        });
      }

      async function applyRemoteDescription(description) {
        await peerConnection.setRemoteDescription(description);
        while (session.pendingRemoteCandidates.length) {
          const candidates = session.pendingRemoteCandidates.splice(0);
          await Promise.all(candidates.map(addRemoteCandidate));
        }
      }

      async function addRemoteCandidate(candidate) {
        try {
          await peerConnection.addIceCandidate(new RTCIceCandidate(candidate));
        } catch (error) {
          logError("ice-candidate-handling", error);
        }
      }

      roomChannel
        .on("broadcast", { event: "webrtc_offer" }, ({ payload }) => {
          if (payload?.userId === session.userId || !payload?.description || session.disposed) return;
          void enqueueSignal(session, async () => {
            if (peerConnection.signalingState !== "stable") return;
            try {
              await applyRemoteDescription(payload.description);
              const answer = await peerConnection.createAnswer();
              await peerConnection.setLocalDescription(answer);
              const sent = await sendRoomEvent(session, "webrtc_answer", {
                userId: session.userId,
                description: peerConnection.localDescription.toJSON(),
              });
              if (!sent) throw new Error("Unable to send the answer.");
            } catch (error) {
              logError("webrtc-offer-handling", error);
              failSession(session, "Couldn't establish the voice connection. Please try again.");
            }
          });
        })
        .on("broadcast", { event: "webrtc_answer" }, ({ payload }) => {
          if (payload?.userId === session.userId || !payload?.description || session.disposed) return;
          void enqueueSignal(session, async () => {
            if (peerConnection.signalingState !== "have-local-offer") return;
            try {
              await applyRemoteDescription(payload.description);
              session.offerSent = false;
            } catch (error) {
              logError("webrtc-answer-handling", error);
              failSession(session, "Couldn't establish the voice connection. Please try again.");
            }
          });
        })
        .on("broadcast", { event: "webrtc_ice_candidate" }, ({ payload }) => {
          if (payload?.userId === session.userId || !payload?.candidate || session.disposed) return;
          void enqueueSignal(session, async () => {
            if (peerConnection.remoteDescription) {
              await addRemoteCandidate(payload.candidate);
            } else {
              session.pendingRemoteCandidates.push(payload.candidate);
            }
          });
        })
        .on("broadcast", { event: "speaking_topic" }, ({ payload }) => {
          if (
            payload?.userId === session.userId ||
            !DISCUSSION_TOPICS.some((topic) => topic.title === payload?.topic)
          ) return;
          session.currentTopic = payload.topic;
        })
        .on("presence", { event: "sync" }, () => {
          const participants = Object.values(roomChannel.presenceState()).flat();
          const partnerIsPresent = participants.some(
            (participant) => (
              participant.userId === partnerUserId &&
              participant.sessionId === partnerSessionId
            ),
          );

          if (!partnerIsPresent) {
            if (session.partnerSeen) {
              setConnectionStatus("Connection interrupted. Reconnecting…");
              setSessionTimeout(session, "partnerDisconnect", () => {
                const currentParticipants = Object.values(roomChannel.presenceState()).flat();
                const partnerStillPresent = currentParticipants.some(
                  (participant) => (
                    participant.userId === partnerUserId &&
                    participant.sessionId === partnerSessionId
                  ),
                );
                if (!partnerStillPresent) {
                  failSession(session, "Your partner disconnected.");
                }
              }, PARTNER_DISCONNECT_GRACE_MS);
            }
            return;
          }

          clearSessionTimeout(session, "partnerDisconnect");
          if (!session.partnerSeen) {
            session.partnerSeen = true;
            clearSessionTimeout(session, "partnerJoin");
            if (peerConnection.connectionState === "connected") {
              markPracticeConnected();
            } else {
              setSessionTimeout(session, "iceConnect", () => {
                if (
                  !session.disposed &&
                  peerConnection.connectionState !== "connected"
                ) {
                  failSession(
                    session,
                    "Couldn't establish the voice connection. Check your network and try again.",
                  );
                }
              }, ICE_CONNECT_TIMEOUT_MS);
            }
          }

          void maybeNegotiate();
        });

      let initialSubscribeSettled = false;
      await new Promise((resolve, reject) => {
        roomChannel.subscribe((status, err) => {
          if (session.disposed) {
            if (!initialSubscribeSettled) {
              initialSubscribeSettled = true;
              reject(new Error("The call ended before the voice room connected."));
            }
            return;
          }

          if (status === "SUBSCRIBED") {
            session.roomSubscribed = true;
            if (hasJoinedRoom) {
              void trackRoomPresence().catch((error) => {
                logError("room-presence-track", error);
                failSession(session, "Lost connection to the voice room. Please try again.");
              });
            }
            const candidates = session.pendingLocalCandidates.splice(0);
            candidates.forEach((candidate) => {
              void sendRoomEvent(session, "webrtc_ice_candidate", {
                userId: session.userId,
                candidate,
              });
            });
            if (!initialSubscribeSettled) {
              initialSubscribeSettled = true;
              resolve();
            }
            return;
          }

          if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
            session.roomSubscribed = false;
            roomSubscribeFailure = `status=${status}; error=${err?.message ?? "none"}`;
            logError("room-channel-subscribe", { status, error: err });
            if (!initialSubscribeSettled) {
              initialSubscribeSettled = true;
              reject(new Error("Room channel unavailable."));
            } else {
              failSession(
                session,
                `Lost connection to the voice service (${roomSubscribeFailure}). Please try again.`,
              );
            }
          }
        });
      });
      if (sessionRef.current !== session || session.disposed) return;

      await trackRoomPresence();

      removeChannel(session.lobbyChannel);
      session.lobbyChannel = null;

      setSessionTimeout(session, "partnerJoin", () => {
        if (sessionRef.current === session && !session.disposed && !session.partnerSeen) {
          failSession(session, "Your partner never joined. Please try again.");
        }
      }, PARTNER_JOIN_TIMEOUT_MS);
    } catch (error) {
      if (session.disposed) return;
      logError("start-room", error);
      const message =
        roomSubscribeFailure
          ? `Couldn't connect to the voice room (${roomSubscribeFailure}).`
          : error?.name === "NotAllowedError" || error?.name === "SecurityError"
            ? "Microphone access was denied. Allow microphone access in your browser and try again."
            : error?.name === "NotFoundError"
              ? "No microphone was found. Connect a microphone and try again."
              : error?.name === "NotReadableError"
                ? "The microphone could not be started. Close other apps using it and try again."
              : "Couldn't connect to the voice room. Please try again.";
      failSession(session, message);
    }
  }

  async function enableRemoteAudio() {
    const session = sessionRef.current;
    if (!session || session.disposed || !audioRef.current?.srcObject) return;
    try {
      await audioRef.current.play();
      if (session.disposed || sessionRef.current !== session) return;
      setAudioPlaybackBlocked(false);
    } catch (error) {
      if (session.disposed || sessionRef.current !== session) return;
      logError("remote-audio-play", error);
      setAudioPlaybackBlocked(true);
    }
  }

  function evaluateMatch(session, lobbyChannel) {
    if (session.disposed || session.matchState !== "waiting") return;

    const waitingSessions = [
      ...new Map(
        Object.values(lobbyChannel.presenceState())
          .flat()
          .filter((presence) => (
            presence.status === "waiting" &&
            presence.userId &&
            presence.sessionId
          ))
          .map((presence) => [
            presence.sessionId,
            { userId: presence.userId, sessionId: presence.sessionId },
          ]),
      ).values(),
    ].sort((left, right) => left.sessionId.localeCompare(right.sessionId));

    if (waitingSessions.length < 2) return;
    if (waitingSessions[0].sessionId !== session.matchSessionId) return;

    const partner = waitingSessions.find((candidate) => candidate.userId !== session.userId);
    if (!partner) return;

    const roomId = `${[session.userId, partner.userId].sort().join("-")}-${createUniqueId()}`;
    session.matchState = "proposed";
    session.proposedPartner = partner.userId;
    session.proposedPartnerSessionId = partner.sessionId;
    session.proposedRoomId = roomId;

    void sendLobbyEvent(session, "match_offer", {
      from: session.userId,
      fromSessionId: session.matchSessionId,
      to: partner.userId,
      toSessionId: partner.sessionId,
      roomId,
    });

    setSessionTimeout(session, "propose", () => {
      if (session.disposed || session.matchState !== "proposed") return;
      session.matchState = "waiting";
      session.proposedPartner = null;
      session.proposedPartnerSessionId = null;
      session.proposedRoomId = null;
      evaluateMatch(session, lobbyChannel);
    }, MATCH_PROPOSAL_TIMEOUT_MS);
  }

  function startPractice() {
    setErrorMessage("");
    setSessionCompletionMessage("");
    if (!getWindowStatus().isOpen) {
      return;
    }
    if (!activeUserId) {
      setErrorMessage("Sign in to start a practice session.");
      return;
    }
    if (!supabase) {
      setErrorMessage("Voice calling is not configured. Set VITE_SUPABASE_URL and VITE_SUPABASE_ANON_KEY to continue.");
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !globalThis.RTCPeerConnection) {
      setErrorMessage("Voice calling requires a browser with microphone and WebRTC support.");
      return;
    }

    const initialTopic = getTopicForRoom(null).title;
    const session = createCallSession(activeUserId, initialTopic);
    sessionRef.current = session;
    setCallState("searching");
    setConnectionStatus("Searching for a partner.");

    setSessionTimeout(session, "search", () => {
      if (sessionRef.current === session && !session.disposed && session.matchState !== "matched") {
        finishCall("No one's available to practice with right now. Please try again in a bit.");
      }
    }, SEARCH_TIMEOUT_MS);

    const lobbyChannel = supabase.channel("awra-matchmaking", {
      config: { broadcast: { self: false }, presence: { key: session.matchSessionId } },
    });
    session.lobbyChannel = lobbyChannel;

    function commitMatch(partnerUserId, partnerSessionId, roomId) {
      if (session.disposed || session.matchState === "matched") return;
      clearSessionTimeout(session, "propose");
      session.matchState = "matched";
      session.partnerSessionId = partnerSessionId;
      void lobbyChannel.track({
        userId: activeUserId,
        sessionId: session.matchSessionId,
        status: "matched",
      }).then((status) => {
        if (session.disposed || status === "ok") return;
        logError("lobby-track-matched", { status });
        failSession(session, "Couldn't update your waiting-room status. Please try again.");
      }).catch((error) => {
        if (session.disposed) return;
        logError("lobby-track-matched", error);
        failSession(session, "Couldn't update your waiting-room status. Please try again.");
      });
      setCallState("connecting");
      setConnectionStatus("Setting up your call…");
      void startRoom(session, partnerUserId, partnerSessionId, roomId);
    }

    lobbyChannel
      .on("presence", { event: "sync" }, () => {
        evaluateMatch(session, lobbyChannel);
      })
      .on("broadcast", { event: "match_offer" }, ({ payload }) => {
        if (
          session.disposed ||
          payload?.to !== session.userId ||
          payload?.toSessionId !== session.matchSessionId ||
          !payload?.from ||
          !payload?.fromSessionId ||
          !payload?.roomId
        ) return;

        if (session.matchState !== "waiting") {
          void sendLobbyEvent(session, "match_busy", {
            from: session.userId,
            fromSessionId: session.matchSessionId,
            to: payload.from,
            toSessionId: payload.fromSessionId,
            roomId: payload.roomId,
          });
          return;
        }

        commitMatch(payload.from, payload.fromSessionId, payload.roomId);
        void sendLobbyEvent(session, "match_accept", {
          from: session.userId,
          fromSessionId: session.matchSessionId,
          to: payload.from,
          toSessionId: payload.fromSessionId,
          roomId: payload.roomId,
        });
      })
      .on("broadcast", { event: "match_accept" }, ({ payload }) => {
        if (
          session.disposed ||
          payload?.to !== session.userId ||
          payload?.toSessionId !== session.matchSessionId ||
          session.matchState !== "proposed" ||
          payload?.from !== session.proposedPartner ||
          payload?.fromSessionId !== session.proposedPartnerSessionId ||
          payload?.roomId !== session.proposedRoomId
        ) {
          return;
        }
        commitMatch(payload.from, payload.fromSessionId, session.proposedRoomId);
      })
      .on("broadcast", { event: "match_busy" }, ({ payload }) => {
        if (
          session.disposed ||
          payload?.to !== session.userId ||
          payload?.toSessionId !== session.matchSessionId ||
          session.matchState !== "proposed" ||
          payload?.from !== session.proposedPartner ||
          payload?.fromSessionId !== session.proposedPartnerSessionId ||
          payload?.roomId !== session.proposedRoomId
        ) {
          return;
        }
        clearSessionTimeout(session, "propose");
        session.matchState = "waiting";
        session.proposedPartner = null;
        session.proposedPartnerSessionId = null;
        session.proposedRoomId = null;
        evaluateMatch(session, lobbyChannel);
      });

    lobbyChannel.subscribe((status, err) => {
      if (session.disposed) return;
      if (status === "SUBSCRIBED") {
        session.lobbySubscribed = true;
        void lobbyChannel
          .track({
            userId: activeUserId,
            sessionId: session.matchSessionId,
            status: session.matchState === "matched" ? "matched" : "waiting",
          })
          .then((result) => {
            if (result !== "ok") {
              failSession(session, "Couldn't join the waiting room. Please try again.");
            } else if (session.matchState === "waiting") {
              evaluateMatch(session, lobbyChannel);
            }
          })
          .catch((error) => {
            logError("lobby-track", error);
            failSession(session, "Couldn't join the waiting room. Please try again.");
          });
      } else if (["CHANNEL_ERROR", "TIMED_OUT", "CLOSED"].includes(status)) {
        session.lobbySubscribed = false;
        if (session.matchState !== "matched") {
          logError("lobby-channel-subscribe", { status, error: err });
          failSession(
            session,
            `Couldn't connect to the voice service (status=${status}; error=${err?.message ?? "none"}). Please try again.`,
          );
        }
      }
    });
  }

  function toggleMute() {
    const nextMuted = !muted;
    const session = sessionRef.current;
    session?.localStream?.getAudioTracks().forEach((track) => {
      track.enabled = !nextMuted;
    });
    setMuted(nextMuted);
  }

  const displayName =
    activeProfile?.display_name ||
    user?.user_metadata?.display_name ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Speaker";
  const userEnglishLevel = user?.user_metadata?.english_level;
  const todayPracticedMinutes = getActivityMinutesForLocalDate(
    activityData,
    new Date(),
  );
  const totalPracticedMinutes = getTotalActivityMinutes(
    activityData,
    activitySummary?.total_minutes,
  );
  const isIdleDashboard = Boolean(user) && callState === "idle";
  const isWelcomeScreen = !authLoading && !user && !showAuthScreen;
  return (
    <div className={isWelcomeScreen ? "" : `mx-auto flex min-h-dvh max-w-md flex-col bg-black px-5 text-white ${isIdleDashboard ? "pt-6" : "py-6"}`}>
      {!isIdleDashboard && !isWelcomeScreen && (
        <header className="flex items-center justify-between border-b border-white/15 pb-4">
          <h1 className="flex items-center">
            <span className="text-lg font-extrabold tracking-[0.14em]">AWRA</span>
          </h1>
          {!user && showAuthScreen && (
            <button
              type="button"
              onClick={() => setShowAuthScreen(false)}
              className="text-sm text-white/70 transition-colors hover:text-white"
            >
              Back
            </button>
          )}
          {user && callState !== "idle" && (
            <div className="flex items-center gap-2.5">
              {/* TODO: Re-enable guest flow: restore VIP and advisor-position badges in the call header.
              {vipBadge && (
                <span className="rounded border border-white bg-white px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-black">
                  VIP
                </span>
              )}
              {advisorPosition && (
                <span className="max-w-[160px] truncate rounded border border-white/50 bg-white/10 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                  {advisorPosition}
                </span>
              )}
              */}
              <span className="max-w-[140px] truncate text-xs text-white/60">{displayName}</span>
              <button
                type="button"
                onClick={handleSignOut}
                className="rounded border border-white/25 px-2.5 py-1 text-xs text-white/80 transition-colors hover:border-white hover:text-white"
              >
                Sign Out
              </button>
            </div>
          )}
        </header>
      )}
      {user && callState !== "idle" && practiceReminders.reminders.map((reminder) => (
        <PracticeReminderBanner
          key={reminder.id}
          reminder={reminder}
          disabled
          onPractice={startPractice}
          onDismiss={practiceReminders.dismissReminder}
        />
      ))}
      <main className={isWelcomeScreen ? "" : isIdleDashboard ? "flex min-h-0 flex-1 flex-col py-0" : "my-auto py-10"}>
        {authLoading ? (
          <p role="status" aria-live="polite" className="text-sm text-white/60">Loading...</p>
        ) : !user && !showAuthScreen ? (
          <WelcomeOnboarding
            onSignIn={() => {
              setAuthMode("signin");
              setAuthError("");
              setShowAuthScreen(true);
            }}
            onCreateAccount={() => {
              setAuthMode("signup");
              setAuthError("");
              setShowAuthScreen(true);
            }}
          />
        ) : !user ? (
          <section
            className={callState === "idle" ? "flex min-h-0 flex-1 flex-col" : "space-y-6"}
            aria-live="polite"
          >
            <div className="space-y-2">
              <h2 className="text-2xl font-semibold">
                {authMode === "signin" ? "Sign in to AWRA" : "Create your account"}
              </h2>
              <p className="text-sm text-white/70">
                {authMode === "signin"
                  ? "Practice spoken English in focused 10-minute sessions."
                  : "Join the peer-to-peer speaking community."}
              </p>
            </div>

            <form onSubmit={handleAuthSubmit} className="space-y-4">
              {authMode === "signup" && (
                <>
                  <div className="space-y-1.5">
                    <label htmlFor="fullName" className="block text-xs uppercase tracking-wider text-white/60">
                      Name
                    </label>
                    <input
                      id="fullName"
                      type="text"
                      value={fullName}
                      onChange={(e) => setFullName(e.target.value)}
                      placeholder="Bereket"
                      className="w-full rounded-md border border-white/25 bg-black px-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-white focus:outline-none"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label htmlFor="englishLevel" className="block text-xs uppercase tracking-wider text-white/60">
                      English speaking level
                    </label>
                    <select
                      id="englishLevel"
                      value={englishLevel}
                      onChange={(e) => setEnglishLevel(e.target.value)}
                      className="w-full rounded-md border border-white/25 bg-black px-3.5 py-2.5 text-sm text-white focus:border-white focus:outline-none"
                    >
                      <option value="" disabled>
                        Select a level
                      </option>
                      <option value="Beginner">Beginner</option>
                      <option value="Intermediate">Intermediate</option>
                      <option value="Advanced">Advanced</option>
                    </select>
                  </div>
                </>
              )}

              <div className="space-y-1.5">
                <label htmlFor="email" className="block text-xs uppercase tracking-wider text-white/60">
                  Email
                </label>
                <input
                  id="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full rounded-md border border-white/25 bg-black px-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-white focus:outline-none"
                />
              </div>

              <div className="space-y-1.5">
                <label htmlFor="password" className="block text-xs uppercase tracking-wider text-white/60">
                  Password
                </label>
                <input
                  id="password"
                  type="password"
                  autoComplete={authMode === "signin" ? "current-password" : "new-password"}
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="w-full rounded-md border border-white/25 bg-black px-3.5 py-2.5 text-sm text-white placeholder-white/35 focus:border-white focus:outline-none"
                />
              </div>

              {authError && (
                <p className="text-sm text-white/85" role="alert">
                  {authError}
                </p>
              )}

              <AwraButton type="submit" variant="primary" disabled={authSubmitting}>
                {authSubmitting
                  ? "Please wait..."
                  : authMode === "signin"
                    ? "Sign In"
                    : "Create Account"}
              </AwraButton>
            </form>

            <div className="space-y-3 border-t border-white/15 pt-4">
              <button
                type="button"
                disabled={authSubmitting}
                onClick={() => {
                  setAuthError("");
                  setPassword("");
                  setAuthMode(authMode === "signin" ? "signup" : "signin");
                }}
                className="w-full text-center text-sm text-white/70 underline-offset-4 hover:text-white hover:underline disabled:opacity-50"
              >
                {authMode === "signin"
                  ? "Need an account? Create one"
                  : "Already have an account? Sign in"}
              </button>

              {/* TODO: Re-enable guest flow: restore guest entry, position fields, VIP ID validation, and form.
              <button
                type="button"
                disabled={authSubmitting}
                onClick={continueAsGuest}
                className="w-full rounded-md border border-white/30 px-5 py-2.5 text-sm font-medium text-white/80 transition-colors hover:border-white hover:text-white disabled:opacity-50"
              >
                Continue as Guest
              </button>

              {showGuestForm && (
                <form onSubmit={handleGuestFormSubmit} className="space-y-3 pt-1">
                  <div className="space-y-1.5">
                    <label
                      htmlFor="advisorPosition"
                      className="block text-xs uppercase tracking-wider text-white/60"
                    >
                      Position or school / company name
                    </label>
                    <input
                      id="advisorPosition"
                      type="text"
                      value={advisorPositionInput}
                      onChange={(e) => setAdvisorPositionInput(e.target.value)}
                      placeholder="e.g. Mentor, Instructor, or School Name"
                      autoComplete="off"
                      className="w-full rounded-md border border-white/25 bg-black px-3 py-2.5 text-sm text-white placeholder-white/35 focus:border-white focus:outline-none"
                    />
                  </div>

                  <div className="space-y-1.5">
                    <label
                      htmlFor="vipId"
                      className="block text-xs uppercase tracking-wider text-white/60"
                    >
                      VIP ID (optional)
                    </label>
                    <input
                      id="vipId"
                      type="text"
                      value={vipIdInput}
                      onChange={(e) => setVipIdInput(e.target.value)}
                      placeholder="e.g. AWRA-VIP-01"
                      autoComplete="off"
                      className="w-full rounded-md border border-white/25 bg-black px-3 py-2.5 text-sm uppercase tracking-wider text-white placeholder-white/35 focus:border-white focus:outline-none"
                    />
                  </div>

                  {authError && (
                    <p className="text-sm text-white/85" role="alert">
                      {authError}
                    </p>
                  )}
                  <div className="flex gap-2">
                    <button
                      type="submit"
                      disabled={authSubmitting}
                      className="flex-1 rounded-md border border-white bg-white px-4 py-2.5 text-sm font-semibold text-black transition-colors hover:bg-white/85 disabled:opacity-50"
                    >
                      Continue
                    </button>
                    <button
                      type="button"
                      disabled={authSubmitting}
                      onClick={() => {
                        setShowGuestForm(false);
                        setAdvisorPositionInput("");
                        setVipIdInput("");
                        setAuthError("");
                      }}
                      className="rounded-md border border-white/30 px-4 py-2.5 text-sm text-white/80 transition-colors hover:border-white hover:text-white disabled:opacity-50"
                    >
                      Cancel
                    </button>
                  </div>
                </form>
              )}
              */}
            </div>
          </section>
        ) : (
          <section className={callState === "idle" ? "flex min-h-0 flex-1 flex-col" : "space-y-6"} aria-live="polite">
            {callState === "idle" && (
              <>
                {authError && <p className="mb-3 text-sm text-white/80" role="alert">{authError}</p>}
                {activeProfileError && <p className="mb-3 text-sm text-white/80" role="alert">Profile unavailable: {activeProfileError}</p>}
                {errorMessage && <p className="mb-3 text-sm text-white/80" role="alert">{errorMessage}</p>}
                {/* TODO: Re-enable guest flow: restore the guest-specific subtitle:
                    "Bring what you know as an expert—shape the conversation, and learn alongside the room."
                */}
                <PracticeScreen
                  user={user}
                  onlineCount={onlineCount}
                  onlineUsersStatus={onlineUsersStatus}
                  profile={activeProfile}
                  displayName={displayName}
                  initialLevel={userEnglishLevel}
                  onSignOut={handleSignOut}
                  onPractice={startPractice}
                  activitySummary={activitySummary}
                  todayPracticedMinutes={todayPracticedMinutes}
                  totalPracticedMinutes={totalPracticedMinutes}
                  reminders={practiceReminders.reminders}
                  onPracticeReminder={startPractice}
                  onDismissPracticeReminder={practiceReminders.dismissReminder}
                  sessionCompletionMessage={sessionCompletionMessage}
                  onDismissSessionCompletion={() => setSessionCompletionMessage("")}
                  notificationPermissionStatus={practiceReminders.permissionStatus}
                  notificationPermissionError={practiceReminders.permissionError}
                  requestingPracticePermission={practiceReminders.requestingPermission}
                  onEnablePracticeNotifications={enableTaskNotifications}
                  pushEnabled={pushEnabled}
                  notifications={notifications}
                  unreadCount={unreadCount}
                  notificationError={notificationError}
                  notificationPendingIds={notificationPendingIds}
                  onMarkNotificationRead={markNotificationRead}
                  onMarkAllNotificationsRead={markAllNotificationsRead}
                  tasks={tasks}
                  tasksLoading={tasksLoading}
                  taskTitle={taskTitle}
                  taskDate={taskDate}
                  taskTime={taskTime}
                  taskReminderEnabled={taskReminderEnabled}
                  onTaskTitleChange={setTaskTitle}
                  onTaskDateChange={setTaskDate}
                  onTaskTimeChange={setTaskTime}
                  onTaskReminderEnabledChange={setTaskReminderEnabled}
                  onAddTask={addTask}
                  taskSubmitting={taskSubmitting}
                  taskError={taskError}
                  pendingTaskIds={pendingTaskIds}
                  onToggleTask={toggleTaskCompletion}
                  onDeleteTask={deleteTask}
                  onSaveTaskReminder={saveTaskReminder}
                  pushPending={pushPending}
                  pushError={pushError}
                />
              </>
            )}

            {callState === "searching" && (
              <>
                <div className="space-y-3">
                  <h2 className="text-2xl font-semibold">Searching for a partner</h2>
                  <p className="text-sm text-white/70">Keep this page open while we find someone to practice with.</p>
                </div>
                <AwraButton onClick={() => finishCall()}>Cancel</AwraButton>
              </>
            )}

            {callState === "connecting" && (
              <>
                <div className="space-y-3">
                  <h2 className="text-2xl font-semibold">Connecting…</h2>
                  <p className="text-sm text-white/70" role="status">
                    {connectionStatus || "Found a partner — setting up your call."}
                  </p>
                </div>
                <AwraButton onClick={() => finishCall()}>Cancel</AwraButton>
              </>
            )}

            {callState === "connected" && (
              <>
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-2xl font-semibold">Practice in progress</h2>
                    {/* TODO: Re-enable guest flow: restore the advisor-position label in the active call view.
                    {advisorPosition && (
                      <span className="rounded-full border border-white/50 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                        {advisorPosition} · {muted ? "Muted" : "Speaking"}
                      </span>
                    )}
                    */}
                    <span className="rounded-full border border-white/50 bg-white/10 px-2.5 py-0.5 text-[10px] font-semibold uppercase tracking-widest text-white">
                      {muted ? "Muted" : "Speaking"}
                    </span>
                  </div>
                  <p className="text-sm text-white/70" role="status">
                    {connectionStatus || "You are connected with a speaking partner."}
                  </p>
                  <p className="text-4xl font-semibold tabular-nums" role="timer">{formattedTime}</p>
                </div>
                {audioPlaybackBlocked && (
                  <div className="space-y-2" role="status">
                    <p>Your browser blocked partner audio. Tap below to enable sound.</p>
                    <AwraButton onClick={enableRemoteAudio}>Enable audio</AwraButton>
                  </div>
                )}
                <DiscussionPromptCard
                  topic={getTopicForRoom(sessionRef.current?.roomId)}
                  remainingSeconds={remainingSeconds}
                />
                <AwraButton onClick={toggleMute}>{muted ? "Unmute" : "Mute"}</AwraButton>
                <AwraButton onClick={() => finishCall()}>End Call</AwraButton>
              </>
            )}
          </section>
        )}
      </main>

      <audio ref={audioRef} autoPlay playsInline className="hidden" />
      {!isIdleDashboard && <footer className="border-t border-white/15 pt-4 text-xs text-white/40" />}
    </div>
  );
}