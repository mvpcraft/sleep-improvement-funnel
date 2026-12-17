/** Intro prices charged today (cents). Match funnel paywall. */
const PLANS = {
  '1': {
    id: '1',
    label: '1-Week SleepClub Plan',
    amountCents: 499,
    interval: 'week',
    intervalCount: 1,
  },
  '4': {
    id: '4',
    label: '4-Week SleepClub Plan',
    amountCents: 1799,
    interval: 'week',
    intervalCount: 4,
  },
  '12': {
    id: '12',
    label: '12-Week SleepClub Plan',
    amountCents: 2999,
    interval: 'week',
    intervalCount: 12,
  },
}

function getPlan(planId) {
  return PLANS[planId] || PLANS['12']
}

module.exports = { PLANS, getPlan }
