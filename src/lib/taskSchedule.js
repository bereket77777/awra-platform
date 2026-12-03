function getLocalDateKey(date) {
  const year = date.getFullYear();
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${year}-${month}-${day}`;
}

export function localScheduleToUtc(localDate, localTime) {
  const [year, month, day] = localDate.split("-").map(Number);
  const [hours, minutes] = localTime.split(":").map(Number);
  const localDateTime = new Date(year, month - 1, day, hours, minutes, 0, 0);

  if (
    Number.isNaN(localDateTime.getTime()) ||
    getLocalDateKey(localDateTime) !== localDate ||
    localDateTime.getHours() !== hours ||
    localDateTime.getMinutes() !== minutes
  ) {
    throw new Error("That local time is not valid for the selected date.");
  }

  const utcDateTime = localDateTime.toISOString();
  return {
    task_date: utcDateTime.slice(0, 10),
    scheduled_time: utcDateTime.slice(11, 19),
  };
}

export function utcScheduleToLocal(taskDate, scheduledTime) {
  if (!taskDate || !scheduledTime) {
    return { date: getLocalDateKey(new Date()), time: "" };
  }

  const normalizedTime = scheduledTime.length === 5
    ? `${scheduledTime}:00`
    : scheduledTime;
  const utcDateTime = new Date(`${taskDate}T${normalizedTime}Z`);
  if (Number.isNaN(utcDateTime.getTime())) {
    return { date: getLocalDateKey(new Date()), time: "" };
  }

  return {
    date: getLocalDateKey(utcDateTime),
    time: `${String(utcDateTime.getHours()).padStart(2, "0")}:${String(
      utcDateTime.getMinutes(),
    ).padStart(2, "0")}`,
  };
}
