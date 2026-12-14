import { useState } from "react";

const WEEKDAYS = [
  ["Sun", 0],
  ["Mon", 1],
  ["Tue", 2],
  ["Wed", 3],
  ["Thu", 4],
  ["Fri", 5],
  ["Sat", 6],
];

function makeDefaultSlot() {
  return {
    days: [new Date().getDay()],
    time: "18:00",
    enabled: true,
  };
}

function SlotEditor({ initialSlot, submitLabel, onSave, onCancel }) {
  const [days, setDays] = useState(initialSlot.days);
  const [time, setTime] = useState(initialSlot.time);
  const [error, setError] = useState("");

  function toggleDay(day) {
    setDays((current) =>
      current.includes(day) ? current.filter((value) => value !== day) : [...current, day],
    );
  }

  function submit(event) {
    event.preventDefault();
    if (days.length === 0) {
      setError("Choose at least one day.");
      return;
    }

    try {
      onSave({ days: WEEKDAYS.map(([, day]) => day).filter((day) => days.includes(day)), time });
      setError("");
    } catch (saveError) {
      setError(saveError.message || "Your available time could not be saved.");
    }
  }

  return (
    <form className="awra-available-time__editor" onSubmit={submit}>
      <fieldset>
        <legend>Days</legend>
        <div className="awra-available-time__days">
          {WEEKDAYS.map(([label, day]) => (
            <label key={day}>
              <input
                type="checkbox"
                checked={days.includes(day)}
                onChange={() => toggleDay(day)}
              />
              <span>{label}</span>
            </label>
          ))}
        </div>
      </fieldset>
      <label className="awra-available-time__time">
        Time
        <input
          type="time"
          value={time}
          onChange={(event) => setTime(event.target.value)}
          required
        />
      </label>
      {error && <p className="awra-inline-error" role="alert">{error}</p>}
      <div className="awra-available-time__editor-actions">
        <button type="submit">{submitLabel}</button>
        {onCancel && (
          <button type="button" className="awra-available-time__secondary" onClick={onCancel}>
            Cancel
          </button>
        )}
      </div>
    </form>
  );
}

function getPermissionMessage(status) {
  if (status === "granted") return "Browser notifications are enabled.";
  if (status === "denied") {
    return "Notifications are blocked. Allow them in your browser's site settings.";
  }
  if (status === "unsupported") return "This browser does not support notifications.";
  return "Notifications are off. Enable them to receive reminders outside AWRA.";
}

export default function AvailableTimeView({
  slots,
  onAddSlot,
  onUpdateSlot,
  onDeleteSlot,
  permissionStatus,
  permissionError,
  storageError,
  requestingPermission,
  onEnableNotifications,
}) {
  const [adding, setAdding] = useState(false);
  const [editingSlotId, setEditingSlotId] = useState(null);

  function daySummary(days) {
    return WEEKDAYS.filter(([, day]) => days.includes(day))
      .map(([label]) => label)
      .join(", ");
  }

  return (
    <section className="awra-content-view awra-available-time" aria-labelledby="awra-available-time-title">
      <div className="awra-content-view__heading">
        <h2 id="awra-available-time-title">Available Time</h2>
        <p>Choose when to practice</p>
      </div>

      <section className="awra-available-time__notifications" aria-label="Notification settings">
        <div>
          <h3>Practice reminders</h3>
          <p role="status">{getPermissionMessage(permissionStatus)}</p>
        </div>
        <button
          type="button"
          onClick={onEnableNotifications}
          disabled={requestingPermission || permissionStatus === "granted" || permissionStatus === "unsupported"}
        >
          {requestingPermission ? "Enabling…" : "Enable Notifications"}
        </button>
        {permissionError && <p className="awra-inline-error" role="alert">{permissionError}</p>}
      </section>

      <div className="awra-available-time__heading">
        <h3>Your availability</h3>
        {!adding && (
          <button type="button" onClick={() => setAdding(true)}>
            Add time
          </button>
        )}
      </div>

      {adding && (
        <SlotEditor
          initialSlot={makeDefaultSlot()}
          submitLabel="Add availability"
          onSave={(slot) => {
            onAddSlot(slot);
            setAdding(false);
          }}
          onCancel={() => setAdding(false)}
        />
      )}

      {storageError && <p className="awra-inline-error" role="alert">{storageError}</p>}

      {slots.length === 0 && !adding ? (
        <p className="awra-empty-state">No available times yet. Add a day and time to get started.</p>
      ) : (
        <ul className="awra-available-time__list">
          {slots.map((slot) => (
            <li className="awra-available-time__item" key={slot.id}>
              <div className="awra-available-time__slot">
                <label className="awra-available-time__toggle">
                  <input
                    type="checkbox"
                    checked={slot.enabled}
                    onChange={(event) => onUpdateSlot(slot.id, { enabled: event.target.checked })}
                    aria-label={`${slot.enabled ? "Disable" : "Enable"} ${daySummary(slot.days)} at ${slot.time}`}
                  />
                  <span>{slot.time}</span>
                </label>
                <span className="awra-available-time__days-summary">{daySummary(slot.days)}</span>
                <div className="awra-available-time__slot-actions">
                  <button
                    type="button"
                    className="awra-text-button"
                    onClick={() => setEditingSlotId(editingSlotId === slot.id ? null : slot.id)}
                  >
                    {editingSlotId === slot.id ? "Close" : "Edit"}
                  </button>
                  <button
                    type="button"
                    className="awra-text-button"
                    onClick={() => {
                      onDeleteSlot(slot.id);
                      setEditingSlotId(null);
                    }}
                  >
                    Delete
                  </button>
                </div>
              </div>
              {editingSlotId === slot.id && (
                <SlotEditor
                  initialSlot={slot}
                  submitLabel="Save changes"
                  onSave={(updates) => {
                    onUpdateSlot(slot.id, updates);
                    setEditingSlotId(null);
                  }}
                  onCancel={() => setEditingSlotId(null)}
                />
              )}
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
