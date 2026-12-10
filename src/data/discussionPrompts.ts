export type DiscussionCategory =
  | "Deep Philosophy"
  | "Gibbi Survival"
  | "Campus Comedy"
  | "Exam & Study Lies";

export type DiscussionTopic = {
  id: string;
  category: DiscussionCategory;
  title: string;
  stages: {
    warmup: string;
    core: string;
    followUps: [string, string];
    wrapup: string;
  };
  randomCurveball: string;
  usefulPhrases: [string, string];
};

export const DISCUSSION_TOPICS: DiscussionTopic[] = [
  {
    id: "deep-identity",
    category: "Deep Philosophy",
    title: "Who are you when nobody is watching?",
    stages: {
      warmup: "What is one small thing you do differently when you are by yourself?",
      core: "How much of your identity comes from your choices, and how much comes from other people's expectations?",
      followUps: [
        "Would you still feel like yourself if you forgot most of your memories?",
        "Can the people around us know us better than we know ourselves?",
      ],
      wrapup: "Name one part of yourself you hope stays the same as you grow.",
    },
    randomCurveball: "If your reflection could give you one piece of advice, what would it say?",
    usefulPhrases: ["I have never thought about it that way.", "A part of me feels that…"],
  },
  {
    id: "deep-time",
    category: "Deep Philosophy",
    title: "Does time pass, or do we pass through it?",
    stages: {
      warmup: "What makes an hour feel fast or slow for you?",
      core: "If two people experience the same day very differently, is time really the same for both?",
      followUps: [
        "Would you want to know the exact date of a major change in your life?",
        "Is remembering the past a way of visiting it, or rebuilding it?",
      ],
      wrapup: "What is one moment you would gladly make last a little longer?",
    },
    randomCurveball: "If you could borrow one extra hour each day, where would you hide it?",
    usefulPhrases: ["It depends on what you mean by…", "From my experience…"],
  },
  {
    id: "deep-truth",
    category: "Deep Philosophy",
    title: "Can a kind lie tell the truth?",
    stages: {
      warmup: "When is it easiest to be honest with someone?",
      core: "Is honesty always the right choice, even when it causes harm?",
      followUps: [
        "Can silence be more truthful than an answer?",
        "Who gets to decide whether a lie is kind?",
      ],
      wrapup: "What makes you trust that someone is being honest?",
    },
    randomCurveball: "Would you rather hear a gentle truth or a useful lie before an important exam?",
    usefulPhrases: ["I see both sides, but…", "The way I understand it…"],
  },
  {
    id: "deep-reality",
    category: "Deep Philosophy",
    title: "What makes a place feel real?",
    stages: {
      warmup: "Which place on campus feels most like yours?",
      core: "Is a place defined more by its buildings, its memories, or the people in it?",
      followUps: [
        "If everyone forgot a place existed, would it still feel meaningful?",
        "Can a virtual room become as real as a dorm common room?",
      ],
      wrapup: "What small detail would you miss if you left your campus?",
    },
    randomCurveball: "If your dorm room appeared in a museum, what object would get its own label?",
    usefulPhrases: ["For me, it is less about… and more about…", "That reminds me of…"],
  },
  {
    id: "gibbi-food",
    category: "Gibbi Survival",
    title: "The last bite in a hungry dorm",
    stages: {
      warmup: "What snack disappears fastest in your dorm?",
      core: "You have one plate of food and three hungry dormmates suddenly appear. What is the fair way to share it?",
      followUps: [
        "Does the person who bought the food get first choice?",
        "What is the funniest excuse someone has used to ask for a bite?",
      ],
      wrapup: "What food would you happily share with your whole floor?",
    },
    randomCurveball: "A roommate says, “I only want one bite,” while holding a very large spoon. What do you say?",
    usefulPhrases: ["I would probably offer…", "In our dorm, the rule is…"],
  },
  {
    id: "gibbi-borrowing",
    category: "Gibbi Survival",
    title: "The permanent borrowing system",
    stages: {
      warmup: "What item do people borrow most often where you live?",
      core: "When does borrowing a charger, jacket, or mug quietly become keeping it?",
      followUps: [
        "Should dorms have a shared shelf for commonly borrowed things?",
        "How do you ask for something back without starting a campus investigation?",
      ],
      wrapup: "What one item would you label with your name in giant letters?",
    },
    randomCurveball: "Your missing mug returns with a new name and a long travel story. Do you accept it back?",
    usefulPhrases: ["Could I borrow that for a moment?", "I think that one might be mine…"],
  },
  {
    id: "gibbi-fridge",
    category: "Gibbi Survival",
    title: "The fridge parliament",
    stages: {
      warmup: "What is the most surprising thing you have found in a shared fridge?",
      core: "How should roommates decide who gets space when the fridge is already full?",
      followUps: [
        "Should unlabelled food be protected, shared, or treated as a mystery?",
        "Would a weekly fridge meeting solve anything or make it funnier?",
      ],
      wrapup: "What simple rule would make a shared kitchen more peaceful?",
    },
    randomCurveball: "A container marked “Do not open” has been in the fridge for a month. What is the next move?",
    usefulPhrases: ["Maybe we could agree to…", "The fair thing would be…"],
  },
  {
    id: "gibbi-quiet-hours",
    category: "Gibbi Survival",
    title: "The quiet-hour Olympics",
    stages: {
      warmup: "What sound in a dorm is impossible to ignore?",
      core: "How can a room full of different schedules agree on quiet hours?",
      followUps: [
        "Are headphones a courtesy or a basic survival tool?",
        "What is the most creative way you have seen someone ask for quiet?",
      ],
      wrapup: "What is one considerate habit every roommate could try?",
    },
    randomCurveball: "Your roommate practices a speech at 2 a.m. and says it is “just a warm-up.” How do you respond?",
    usefulPhrases: ["Would you mind if we…?", "I understand your schedule, and…"],
  },
  {
    id: "campus-group-chat",
    category: "Campus Comedy",
    title: "The group chat that never sleeps",
    stages: {
      warmup: "Which kind of message gets the quickest reply in a campus group chat?",
      core: "Why can a group chat plan a whole weekend but not decide where to meet?",
      followUps: [
        "Who is the unofficial chat moderator, and how did they get the job?",
        "Would campus life improve with one fewer group chat?",
      ],
      wrapup: "What message would you pin at the top of every student group?",
    },
    randomCurveball: "Someone replies “Noted” to a 47-message debate. What happens next?",
    usefulPhrases: ["The chat usually turns into…", "I am the person who…"],
  },
  {
    id: "campus-alarm",
    category: "Campus Comedy",
    title: "The alarm-clock orchestra",
    stages: {
      warmup: "How many alarms do you set on a busy morning?",
      core: "If one roommate's alarm wakes everyone except its owner, what is a fair solution?",
      followUps: [
        "Should the first person awake have the right to switch it off?",
        "What is the most unbelievable reason someone has given for being late?",
      ],
      wrapup: "What would make your next early morning easier?",
    },
    randomCurveball: "Your alarm is now the official dorm anthem. What is its theme song?",
    usefulPhrases: ["I am definitely guilty of…", "The funniest part was…"],
  },
  {
    id: "campus-queue",
    category: "Campus Comedy",
    title: "The queue with a plot twist",
    stages: {
      warmup: "Where is the longest queue on your campus?",
      core: "What is the unwritten etiquette when a queue suddenly becomes three queues?",
      followUps: [
        "Can someone save a place for a friend, or is that queue diplomacy?",
        "What small talk makes waiting feel shorter?",
      ],
      wrapup: "What would you bring to make a long campus wait better?",
    },
    randomCurveball: "A person says, “I was here before the line existed.” Do you let them in?",
    usefulPhrases: ["As far as I can tell…", "I would probably ask…"],
  },
  {
    id: "campus-cafeteria",
    category: "Campus Comedy",
    title: "Guess the cafeteria special",
    stages: {
      warmup: "What cafeteria meal do you look forward to most?",
      core: "If the menu description were always mysterious, what clues would help you choose?",
      followUps: [
        "Would you rather try a surprise meal or eat the same favorite every day?",
        "What name would you give your own campus café?",
      ],
      wrapup: "Describe your ideal meal after a long day of classes.",
    },
    randomCurveball: "Today's special is described only as “something warm.” Are you ordering it?",
    usefulPhrases: ["I would give it a chance if…", "My ideal version would include…"],
  },
  {
    id: "exam-pressure",
    category: "Exam & Study Lies",
    title: "“I study better under pressure”",
    stages: {
      warmup: "Where do you get your best studying done?",
      core: "Is last-minute studying a real strategy or a story students tell themselves?",
      followUps: [
        "What is one study habit you wish you had started earlier?",
        "Does studying with friends help you focus or create a snack meeting?",
      ],
      wrapup: "What is one small study goal you can keep this week?",
    },
    randomCurveball: "You have one hour before an exam and your notes are in someone else's handwriting. What now?",
    usefulPhrases: ["What works best for me is…", "I am still trying to improve…"],
  },
  {
    id: "exam-one-more",
    category: "Exam & Study Lies",
    title: "One more video, then the chapter",
    stages: {
      warmup: "What most often distracts you when you sit down to study?",
      core: "Should students study in short focused sessions or push through one long session?",
      followUps: [
        "What is a realistic way to take a break without losing the whole evening?",
        "Would you let a friend control your phone during exam week?",
      ],
      wrapup: "What distraction could you make a little harder to reach?",
    },
    randomCurveball: "Your study playlist starts recommending songs that describe your exam confidence. What is playing?",
    usefulPhrases: ["I get distracted when…", "One thing that helps me is…"],
  },
  {
    id: "exam-group-study",
    category: "Exam & Study Lies",
    title: "The study group becomes a meeting",
    stages: {
      warmup: "Do you prefer studying alone or with other people?",
      core: "What makes a group study session useful instead of just a gathering with open notebooks?",
      followUps: [
        "Should every study group have a timekeeper?",
        "What role do you naturally take in a group project?",
      ],
      wrapup: "What would you contribute to a genuinely helpful study group?",
    },
    randomCurveball: "The group appoints you as chairperson because you brought a pen. What is your first rule?",
    usefulPhrases: ["I work well with a group when…", "One thing we could try is…"],
  },
];

export function getTopicForRoom(roomId?: string | null): DiscussionTopic {
  const roomKey = roomId ?? "";
  let hash = 2166136261;

  for (let index = 0; index < roomKey.length; index += 1) {
    hash = Math.imul(hash ^ roomKey.charCodeAt(index), 16777619) >>> 0;
  }

  return DISCUSSION_TOPICS[hash % DISCUSSION_TOPICS.length];
}
