import type { ActivitySummary, Last7DayItem } from "../lib/activity";

interface ActivityViewProps {
  activitySummary: ActivitySummary | null;
  todayPracticedMinutes?: number;
  user?: { user_metadata?: { display_name?: string } } | null;
  profile?: {
    display_name?: string;
    current_streak_days?: number;
    longest_streak_days?: number;
    rank_tier?: string;
  } | null;
}

function makeEmptyWeek(): Last7DayItem[] {
  return Array.from({ length: 7 }, (_, index) => {
    const date = new Date();
    date.setHours(0, 0, 0, 0);
    date.setDate(date.getDate() - (6 - index));
    const logDate = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
    return {
      log_date: logDate,
      day_label: date.toLocaleDateString(undefined, { weekday: "short" }),
      minutes: 0,
    };
  });
}

function ActivityGraph({ data }: { data: Last7DayItem[] }) {
  const max = Math.max(...data.map((day) => Number(day.minutes) || 0), 1);
  return (
    <div className="awra-activity__graph" aria-label="Practice time over the last seven days">
      {data.map((day) => {
        const minutes = Number(day.minutes) || 0;
        return (
          <div className="awra-activity__column" key={day.log_date}>
            <span className="awra-activity__value">{minutes}</span>
            <span
              className="awra-activity__bar"
              style={{ height: `${minutes === 0 ? 2 : Math.max((minutes / max) * 100, 8)}%` }}
            />
            <span className="awra-activity__day">{day.day_label}</span>
          </div>
        );
      })}
    </div>
  );
}

export default function ActivityView({
  activitySummary,
  todayPracticedMinutes,
  user,
  profile,
}: ActivityViewProps) {
  const displayName = profile?.display_name || user?.user_metadata?.display_name || "student";
  const currentStreak = activitySummary?.current_streak_days ?? profile?.current_streak_days ?? 0;
  const longestStreak = activitySummary?.longest_streak_days ?? profile?.longest_streak_days ?? 0;
  const rankTier = activitySummary?.rank_tier ?? profile?.rank_tier ?? "—";
  const graphData = activitySummary?.last_7_days?.length
    ? activitySummary.last_7_days
    : makeEmptyWeek();
  const summaryCards = [
    ["Today", todayPracticedMinutes ?? activitySummary?.today_minutes ?? 0, "min"],
    ["This Week", activitySummary?.week_minutes ?? 0, "min"],
    ["This Month", activitySummary?.month_minutes ?? 0, "min"],
    ["Current streak", currentStreak, "days"],
    ["Longest streak", longestStreak, "days"],
    ["Rank", rankTier, ""],
    ["Daily goal", activitySummary?.daily_goal_minutes ?? 0, "min"],
  ] as const;

  return (
    <section
      className="awra-content-view awra-activity-view"
      aria-label={`Practice activity for ${displayName}, current streak ${currentStreak} days, longest streak ${longestStreak} days, rank ${rankTier}`}
    >
      <div className="awra-content-view__heading">
        <h2>Activity</h2>
        <p>Speaking time</p>
      </div>
      <div className="awra-activity__summary">
        {summaryCards.map(([label, value, unit]) => (
          <article className="awra-activity__summary-card" key={label}>
            <span>{label}</span>
            <strong>{value} {unit && <small>{unit}</small>}</strong>
          </article>
        ))}
      </div>
      <section className="awra-activity__chart-card" aria-label="Last seven days">
        <div className="awra-activity__chart-heading">
          <h3>Last 7 days</h3>
          <span>Minutes</span>
        </div>
        <ActivityGraph data={graphData} />
      </section>
    </section>
  );
}
