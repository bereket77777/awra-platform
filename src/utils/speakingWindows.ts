const TIME_ZONE = "Africa/Addis_Ababa";

export const DAILY_WINDOWS = [
  {
    label: "Daily Live Window",
    startHour: 17,
    startMinute: 0,
    endHour: 19,
    endMinute: 0,
  },
] as const;

export interface WindowStatus {
  isOpen: boolean;
  minutesUntilNext: number;
  countdown: string;
}

function formatCountdown(minutes: number) {
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return hours > 0 ? `${hours}h ${remainingMinutes}m` : `${remainingMinutes}m`;
}

export function getWindowStatus(now = new Date()): WindowStatus {
  const parts = new Intl.DateTimeFormat("en-US", {
    timeZone: TIME_ZONE,
    year: "numeric",
    month: "numeric",
    day: "numeric",
    hour: "numeric",
    minute: "numeric",
    second: "numeric",
    hourCycle: "h23",
  }).formatToParts(now);
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, Number(value)]));
  const { year, month, day, hour, minute, second } = values;
  const window = DAILY_WINDOWS[0];
  const currentMinute = hour * 60 + minute;
  const startMinute = window.startHour * 60 + window.startMinute;
  const endMinute = window.endHour * 60 + window.endMinute;
  const isOpen = currentMinute >= startMinute && currentMinute < endMinute;

  const localNow = Date.UTC(year, month - 1, day, hour, minute, second, now.getMilliseconds());
  const opensTomorrow = currentMinute >= startMinute;
  const nextOpenDay = Date.UTC(year, month - 1, day + (opensTomorrow ? 1 : 0));
  const nextOpen = nextOpenDay + startMinute * 60_000;
  const minutesUntilNext = Math.ceil((nextOpen - localNow) / 60_000);

  return {
    isOpen,
    minutesUntilNext,
    countdown: formatCountdown(minutesUntilNext),
  };
}
