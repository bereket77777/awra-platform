function getPhase(remainingSeconds, topic) {
  if (remainingSeconds > 480) {
    return { label: "Warm-up", prompt: topic.stages.warmup, followUps: [] };
  }
  if (remainingSeconds > 180) {
    return {
      label: "Core question",
      prompt: topic.stages.core,
      followUps: topic.stages.followUps,
    };
  }
  return { label: "Wrap-up", prompt: topic.stages.wrapup, followUps: [] };
}

export default function DiscussionPromptCard({ topic, remainingSeconds }) {
  const phase = getPhase(remainingSeconds, topic);

  return (
    <section
      aria-labelledby={`discussion-topic-${topic.id}`}
      className="space-y-4 rounded-2xl border border-white/15 bg-white/10 p-4 sm:p-5"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="rounded-full bg-white/10 px-3 py-1 text-xs font-medium text-white/75">
          {topic.category}
        </span>
        <span className="rounded-full border border-white/25 px-3 py-1 text-xs font-semibold text-white">
          {phase.label}
        </span>
      </div>

      <div className="space-y-2">
        <h3 id={`discussion-topic-${topic.id}`} className="text-xl font-semibold leading-snug">
          {topic.title}
        </h3>
        <p className="text-base leading-relaxed text-white/85">{phase.prompt}</p>
        {phase.followUps.length > 0 && (
          <ul className="space-y-2 border-l border-white/25 pl-4 text-sm leading-relaxed text-white/70">
            {phase.followUps.map((followUp) => <li key={followUp}>{followUp}</li>)}
          </ul>
        )}
      </div>

      <details className="rounded-xl border border-white/15 bg-black/15 p-3">
        <summary className="cursor-pointer text-sm font-medium text-white/85">
          Try a random curveball
        </summary>
        <p className="pt-3 text-sm leading-relaxed text-white/75">{topic.randomCurveball}</p>
      </details>

      <div className="space-y-2">
        <p className="text-xs font-semibold uppercase tracking-wider text-white/55">
          Useful phrases
        </p>
        <div className="flex flex-wrap gap-2">
          {topic.usefulPhrases.map((phrase) => (
            <span
              key={phrase}
              className="rounded-full bg-white/10 px-3 py-1.5 text-xs leading-relaxed text-white/75"
            >
              {phrase}
            </span>
          ))}
        </div>
      </div>
    </section>
  );
}
