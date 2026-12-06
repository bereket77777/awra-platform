import { useRef, useState } from "react";
import "./WelcomeOnboarding.css";

const slides = [
  {
    eyebrow: "Real conversations, real progress",
    title: "Talk with real peers.",
    description:
      "Step into 10-minute 1-on-1 voice sessions that turn passive knowledge into real speaking confidence.",
    kind: "room",
  },
  {
    eyebrow: "A little structure goes a long way",
    title: "Learn without freezing.",
    description:
      "Thought-provoking daily prompts keep every conversation structured, natural, and focused on growth.",
    kind: "prompt",
  },
  {
    eyebrow: "Confidence grows together",
    title: "Find your voice to lead.",
    description:
      "Build the clarity and confidence to pitch ideas, lead teams, and step into global opportunities.",
    kind: "community",
  },
  {
    eyebrow: "See your own rhythm",
    title: "Track your progress visually.",
    description:
      "View a simple graph of your consistency over time—focused on your own growth, not competing with anyone else.",
    kind: "consistency",
  },
  {
    eyebrow: "Plan on your own terms",
    title: "Set the tasks that fit your day.",
    description:
      "Add whatever helps you stay consistent—whether that's a specific time to practice, listening to a podcast, or your next voice session.",
    kind: "plan",
  },
];

const waveform = [12, 21, 15, 29, 18, 35, 22, 14, 27, 17, 33, 20, 12, 25, 16, 30, 19, 11];
const practiceWeek = [
  { day: "Mon", minutes: 10 },
  { day: "Tue", minutes: 20 },
  { day: "Wed", minutes: 0 },
  { day: "Thu", minutes: 15 },
  { day: "Fri", minutes: 25 },
  { day: "Sat", minutes: 10 },
  { day: "Sun", minutes: 20 },
];

function Avatar({ initials, color = "sage" }) {
  return <span className={`onboarding-avatar onboarding-avatar--${color}`}>{initials}</span>;
}

function Preview({ kind }) {
  if (kind === "room") {
    return (
      <div className="preview-card preview-card--room">
        <div className="preview-topline">
          <span className="preview-label">YOUR VOICE ROOM</span>
          <span className="live-indicator"><i /> MATCHED</span>
        </div>
        <div className="room-people">
          <div className="room-person">
            <Avatar initials="SA" color="coral" />
            <strong>Samira</strong>
            <span>Intermediate</span>
          </div>
          <div className="room-link" aria-hidden="true"><span>↔</span></div>
          <div className="room-person">
            <Avatar initials="You" color="green" />
            <strong>You</strong>
            <span>Ready to talk</span>
          </div>
        </div>
        <div className="room-control">
          <div className="waveform" aria-hidden="true">
            {waveform.map((height, index) => <i key={index} style={{ height }} />)}
          </div>
          <div className="room-time"><span>1-on-1 session</span><strong>10:00</strong></div>
          <span className="room-mic" aria-hidden="true">⌁</span>
        </div>
      </div>
    );
  }

  if (kind === "prompt") {
    return (
      <div className="preview-card preview-card--prompt">
        <div className="preview-topline">
          <span className="preview-label">TODAY'S GUIDED PROMPT</span>
          <span className="prompt-day">✦ DAY 08</span>
        </div>
        <div className="prompt-content">
          <span className="prompt-icon" aria-hidden="true">✳</span>
          <span className="prompt-category">LIFE & GROWTH</span>
          <h3>What is a small habit that has made a meaningful difference in your life?</h3>
          <p>Take a moment to think, then share your story.</p>
        </div>
        <div className="prompt-bottom"><span>2–3 min per person</span><span className="prompt-arrow">↗</span></div>
      </div>
    );
  }

  if (kind === "community") {
    return (
      <div className="preview-card preview-card--community">
        <div className="preview-topline">
          <span className="preview-label">YOUR AWRA COMMUNITY</span>
          <span className="community-count">● 128 online</span>
        </div>
        <div className="community-hero">
          <div className="community-avatars">
            <Avatar initials="MK" color="coral" />
            <Avatar initials="AB" color="blue" />
            <Avatar initials="TN" color="gold" />
            <Avatar initials="+5" color="green" />
          </div>
          <strong>Better, together.</strong>
          <span>People showing up for their voice.</span>
        </div>
        <div className="streak-card">
          <span className="streak-flame" aria-hidden="true">✦</span>
          <div><strong>5 day streak</strong><span>You're building a great habit</span></div>
          <div className="streak-dots"><i /><i /><i /><i /><i className="is-today" /><i /><i /></div>
        </div>
      </div>
    );
  }

  if (kind === "consistency") {
    const totalPracticeMinutes = practiceWeek.reduce((total, { minutes }) => total + minutes, 0);
    const activePracticeDays = practiceWeek.filter(({ minutes }) => minutes > 0).length;

    return (
      <div className="preview-card preview-card--consistency">
        <div className="preview-topline">
          <span className="preview-label">YOUR CONSISTENCY</span>
          <span className="preview-badge">THIS WEEK</span>
        </div>
        <div className="consistency-chart">
          {practiceWeek.map(({ day, minutes }) => (
            <div className="consistency-day" key={day}>
              <span className={`consistency-bar${minutes === 0 ? " is-rest" : ""}`} style={{ height: `${Math.max((minutes / 25) * 58, 8)}%` }} />
              <span className="consistency-day-meta">
                <span className="consistency-day-label">{day}</span>
                <span className="consistency-minutes">{minutes}m</span>
              </span>
            </div>
          ))}
        </div>
        <div className="consistency-footer">
          Total: {totalPracticeMinutes} min <span>•</span> {activePracticeDays}/{practiceWeek.length} days active <span>•</span> Personal pace
        </div>
      </div>
    );
  }

  const practiceTasks = [
    { checked: true, text: "10-min peer voice call • 8:30 PM" },
    { checked: true, text: "Listen to 15 min English podcast" },
    { checked: false, text: "Review 5 phrases before sleep" },
  ];

  return (
    <div className="preview-card preview-card--plan">
      <div className="preview-topline">
        <span className="preview-label">MY PRACTICE PLAN</span>
        <span className="preview-badge">FLEXIBLE</span>
      </div>
      <div className="plan-checklist">
        {practiceTasks.map(({ checked, text }) => (
          <div className="plan-task" key={text}>
            <span className={`plan-check${checked ? " is-checked" : ""}`} aria-hidden="true">{checked ? "✓" : ""}</span>
            <span className="plan-task-text">{text}</span>
          </div>
        ))}
      </div>
    </div>
  );
}

function ArrowIcon({ direction }) {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d={direction === "back" ? "M19 12H5m0 0 7 7m-7-7 7-7" : "M5 12h14m0 0-7-7m7 7-7 7"} /></svg>;
}

export default function WelcomeOnboarding({ onSignIn, onCreateAccount }) {
  const [activeSlide, setActiveSlide] = useState(0);
  const touchStartX = useRef(null);
  const isFinalSlide = activeSlide === slides.length;
  const slide = slides[activeSlide];

  function goToSlide(nextSlide) {
    setActiveSlide(Math.max(0, Math.min(slides.length, nextSlide)));
  }

  function handleTouchStart(event) {
    if (event.target instanceof Element && event.target.closest("button")) return;
    touchStartX.current = event.touches[0]?.clientX ?? null;
  }

  function handleTouchEnd(event) {
    if (touchStartX.current === null) return;
    const distance = event.changedTouches[0].clientX - touchStartX.current;
    if (Math.abs(distance) > 48) goToSlide(activeSlide + (distance < 0 ? 1 : -1));
    touchStartX.current = null;
  }

  return (
    <div className="awra-onboarding" onTouchStart={handleTouchStart} onTouchEnd={handleTouchEnd}>
      <header className="onboarding-nav">
        <a className="onboarding-wordmark" href="/" aria-label="AWRA home">
          <img src="/logo.png" alt="" />
        </a>
        {!isFinalSlide && <button type="button" className="onboarding-signin" onClick={onSignIn}>Sign in <ArrowIcon direction="next" /></button>}
      </header>

      {isFinalSlide ? (
        <main className="onboarding-final">
          <div className="final-card">
            <div className="final-brand">
              <img src="/logo.png" alt="" />
            </div>
            <span className="final-kicker">YOUR VOICE, YOUR FUTURE</span>
            <h1>Talk. Learn. Lead.</h1>
            <p>Create a free account to start practicing, or sign in to pick up where you left off.</p>
            <div className="final-actions">
              <button type="button" className="final-signin" onClick={onSignIn}>Sign in</button>
              <button type="button" className="final-create" onClick={onCreateAccount}>Create account <ArrowIcon direction="next" /></button>
            </div>
          </div>
          <button type="button" className="final-back" onClick={() => goToSlide(slides.length - 1)}><ArrowIcon direction="back" /> Back to overview</button>
        </main>
      ) : (
        <main className={`onboarding-main${activeSlide >= 3 ? " onboarding-main--personal-growth" : ""}`}>
          <div className="onboarding-preview" aria-hidden="true"><Preview kind={slide.kind} /></div>
          <section className="onboarding-copy" aria-live="polite">
            <div className="onboarding-eyebrow"><span />{slide.eyebrow}</div>
            <h1>{slide.title}</h1>
            <p>{slide.description}</p>
          </section>
          <footer className="onboarding-controls">
            {activeSlide > 0 ? (
              <button type="button" className="onboarding-back" aria-label="Previous slide" onClick={() => goToSlide(activeSlide - 1)}><ArrowIcon direction="back" /></button>
            ) : <span className="onboarding-back-spacer" />}
            <div className="onboarding-progress" role="group" aria-label="Choose an onboarding slide">
              {Array.from({ length: slides.length + 1 }, (_, index) => (
                <button
                  type="button"
                  key={index}
                  className={`progress-segment${index === activeSlide ? " is-active" : ""}${index < activeSlide ? " is-complete" : ""}`}
                  aria-label={`Go to slide ${index + 1}`}
                  aria-current={index === activeSlide ? "step" : undefined}
                  onClick={() => goToSlide(index)}
                />
              ))}
            </div>
            <button type="button" className="onboarding-continue" onClick={() => goToSlide(activeSlide + 1)}>
              Continue <ArrowIcon direction="next" />
            </button>
          </footer>
        </main>
      )}
    </div>
  );
}
