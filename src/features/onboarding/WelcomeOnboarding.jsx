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
    eyebrow: "A smarter way to keep growing",
    title: "Feedback after every call.",
    description:
      "Next up: smart level matching and post-session AI pronunciation insights so you improve faster.",
    kind: "feedback",
  },
  {
    eyebrow: "Your next chapter starts here",
    title: "Built for where you're going.",
    description:
      "Join early as a founding member as AWRA grows into a complete speaking and career-readiness platform.",
    kind: "roadmap",
  },
];

const waveform = [12, 21, 15, 29, 18, 35, 22, 14, 27, 17, 33, 20, 12, 25, 16, 30, 19, 11];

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

  if (kind === "feedback") {
    return (
      <div className="preview-card preview-card--feedback">
        <div className="preview-topline">
          <span className="preview-label">YOUR SESSION RECAP</span>
          <span className="soon-pill">COMING SOON</span>
        </div>
        <div className="feedback-title"><span className="feedback-spark">✳</span><div><strong>AI Fluency &amp; Pronunciation Feedback</strong><span>Powered by theday.io</span></div></div>
        <div className="feedback-score">
          <div className="score-ring"><strong>86</strong><span>/100</span></div>
          <div className="score-copy"><strong>Clear & confident</strong><span>Your fluency is growing with every conversation.</span></div>
        </div>
        <div className="feedback-tags"><span>Pronunciation <b>↗</b></span><span>Speaking pace <b>↗</b></span></div>
      </div>
    );
  }

  return (
    <div className="preview-card preview-card--roadmap">
      <div className="preview-topline">
        <span className="preview-label">THE AWRA ROADMAP</span>
        <span className="roadmap-mark">01 — 03</span>
      </div>
      <div className="roadmap-list">
        <div className="roadmap-item is-now"><span className="roadmap-number">01</span><div><span>NOW</span><strong>1-on-1 Voice Rooms</strong></div><i>✓</i></div>
        <div className="roadmap-connector" />
        <div className="roadmap-item"><span className="roadmap-number">02</span><div><span>NEXT</span><strong>AI Pronunciation Coach</strong></div><i>✳</i></div>
        <div className="roadmap-connector" />
        <div className="roadmap-item"><span className="roadmap-number">03</span><div><span>FUTURE</span><strong>24/7 AI Partner & Mock Interviews</strong></div><i>↗</i></div>
      </div>
      <div className="roadmap-footer">A bigger voice for a bigger future.</div>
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
        <a className="onboarding-wordmark" href="/" aria-label="AWRA home">AWRA<span>.</span></a>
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
        <main className="onboarding-main">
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
