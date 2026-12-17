export const MOTIVATIONS: Record<
  string,
  { label: string; icon: string; micro: string; boostTitle: string; boostBody: string }
> = {
  plan: {
    label: 'A clear sleep plan',
    icon: '📋',
    micro: 'A clear plan keeps you consistent.',
    boostTitle: 'A simple nightly plan makes your goal easier to follow',
    boostBody:
      'A simple plan sets bedtime targets, wind-down cues, and weekly check-ins so you can follow your goal night by night.',
  },
  rewards: {
    label: 'Earning gift cards',
    icon: '🎁',
    micro: 'Hitting your goal can earn gift cards.',
    boostTitle: 'A simple nightly plan makes your goal easier to follow',
    boostBody:
      'On SleepClub, hitting your nightly sleep goal unlocks gift card rewards. A clear goal plus a reward helps you stick with the habit.',
  },
  coaching: {
    label: 'Personalized coaching',
    icon: '🧭',
    micro: 'Guidance that fits your nights.',
    boostTitle: 'A simple nightly plan makes your goal easier to follow',
    boostBody:
      'Coaching that matches your bedtime, evening schedule, and sleep goal helps you adjust week by week so the habit sticks.',
  },
  social: {
    label: 'Social support',
    icon: '🤝',
    micro: 'Support makes habits stick.',
    boostTitle: 'A simple nightly plan makes your goal easier to follow',
    boostBody:
      'Members who check in with others stay accountable. Shared goals and encouragement help you protect bedtime when evenings get busy.',
  },
  all: {
    label: 'All of the above',
    icon: '✨',
    micro: 'You are covering every angle.',
    boostTitle: 'A simple nightly plan makes your goal easier to follow',
    boostBody:
      'SleepClub combines a clear plan, gift card rewards, coaching, and support so you can build a nightly habit and earn for hitting your goals.',
  },
}

export const REVIEWS = [
  {
    name: 'Rachel M.',
    initials: 'RM',
    quote:
      'Having a clear nightly goal made bedtime easier to stick to. The gift card rewards gave me a reason to stay consistent.',
  },
  {
    name: 'Denise K.',
    initials: 'DK',
    quote:
      'The daily sleep challenge kept me honest. Fewer late phone checks, and tracking my goal made the routine feel doable.',
  },
  {
    name: 'Andrea P.',
    initials: 'AP',
    quote:
      'I wanted a better bedtime routine. Earning points for nights I hit my goal made me more serious about sticking with it.',
  },
  {
    name: 'Laura D.',
    initials: 'LD',
    quote:
      'Clear sleep goals, gift card rewards, and a plan I could follow. I finally get to bed on time more often.',
  },
  {
    name: 'Vanessa V.',
    initials: 'VV',
    quote:
      'Gift cards are a nice bonus. Better evenings plus a small reward keeps me coming back to the habit.',
  },
  {
    name: 'Monica A.',
    initials: 'MA',
    quote:
      'Clear nightly goals and real rewards. The plan is simple enough that I can stick with it.',
  },
]

export const PLAN_STAGES = [
  {
    id: 1,
    title: 'Set your sleep goal',
    body: 'Pick a realistic bedtime and sleep target. Track nights you hit it. Each win builds points toward gift cards.',
    image: '/images/stage-1.jpg',
  },
  {
    id: 2,
    title: 'Build your wind-down',
    body: 'Follow a short evening routine so bedtime feels easier. Consistency is what earns rewards.',
    image: '/images/stage-2.jpg',
  },
  {
    id: 3,
    title: 'Earn for good nights',
    body: 'Hit your goal, bank points, redeem gift cards. Rewards keep you showing up when motivation dips.',
    image: '/images/stage-3.jpg',
  },
  {
    id: 4,
    title: 'Lock in the habit',
    body: 'By weeks 9 to 12, your nightly routine feels more natural. You keep earning while the habit sticks.',
    image: '/images/stage-4.jpg',
  },
]

export const WEEK_PLAN = [
  {
    label: 'Weeks 1 to 3',
    text: 'Set bedtime and a sleep-hour goal. Track 4+ goal nights a week. Start earning small rewards early.',
  },
  {
    label: 'Weeks 4 to 6',
    text: 'Tighten wind-down timing. Stay consistent most nights. Unlock bigger weekly gift card challenges.',
  },
  {
    label: 'Weeks 7 to 9',
    text: 'Hold a steady schedule most nights. Stack streak bonuses when you stay on target.',
  },
  {
    label: 'Weeks 10 to 12',
    text: 'Protect your best sleep window. Cash in points and keep the habit going.',
  },
]

export const FAQS = [
  {
    q: 'How do I earn gift cards?',
    a: 'Set a nightly sleep goal in the app. When you hit it, you earn points. Points redeem for gift cards from brands you choose. Daily and weekly challenges add more chances to earn. Reward caps are shown in the app.',
  },
  {
    q: 'How does the paid membership work?',
    a: 'SleepClub is a paid membership. You get a personal sleep habit plan, nightly goals, tracking, and gift card rewards when you hit your goals. Cancel anytime from your account.',
  },
  {
    q: 'How is my sleep tracked?',
    a: 'You set a nightly goal in the app and log whether you hit it. Tracking details and connected devices, if available, are shown in the app after you join.',
  },
  {
    q: 'How much time does this take?',
    a: 'A few minutes to set your goal and log your night. The plan guides bedtime, wind-down, and weekly targets.',
  },
  {
    q: 'Is this medical advice?',
    a: "No. SleepClub is a habit and rewards program. It doesn't diagnose or treat any medical condition. Talk to a doctor about ongoing sleep problems.",
  },
  {
    q: 'Can I cancel?',
    a: 'Yes. Cancel anytime from your account settings. Plans include a 30-day money-back guarantee for eligible members who followed the program.',
  },
]
