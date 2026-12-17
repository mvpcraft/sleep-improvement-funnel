import { useEffect, useMemo, useRef, useState } from 'react'
import type { Answers, Section } from './types'
import { FAQS, MOTIVATIONS, PLAN_STAGES, REVIEWS, WEEK_PLAN } from './content'
import {
  getExternalId,
  initAttribution,
  isMetaTestMode,
  planPrice,
  trackInitiateCheckout,
  trackLead,
  trackPurchase,
  trackViewContent,
} from './analytics'
import {
  clearCheckoutContext,
  clearCheckoutQuery,
  createCheckoutSession,
  fetchCheckoutSession,
  hasTrackedPurchase,
  loadCheckoutContext,
  markPurchaseTracked,
  readCheckoutQuery,
  saveCheckoutContext,
} from './stripeCheckout'
import { META_CURRENCY } from './config'
import './index.css'

type StepId =
  | 'motivation'
  | 'boost'
  | 'social'
  | 'value'
  | 'age'
  | 'sleepQuality'
  | 'issues'
  | 'wakeFeeling'
  | 'stress'
  | 'scienceSleep'
  | 'sleepHours'
  | 'bedtime'
  | 'sleepGoal'
  | 'rewardPref'
  | 'commitment'
  | 'loader'
  | 'results'
  | 'journey'
  | 'twelveWeek'
  | 'transformation'
  | 'email'
  | 'paywall'
  | 'checkout'
  | 'success'

const STEPS: StepId[] = [
  'motivation',
  'boost',
  'social',
  'value',
  'age',
  'sleepQuality',
  'issues',
  'wakeFeeling',
  'stress',
  'scienceSleep',
  'sleepHours',
  'bedtime',
  'sleepGoal',
  'rewardPref',
  'commitment',
  'loader',
  'results',
  'journey',
  'twelveWeek',
  'transformation',
  'email',
  'paywall',
  'checkout',
  'success',
]

function sectionFor(step: StepId): Section {
  if (['age', 'sleepQuality', 'issues', 'wakeFeeling', 'stress', 'scienceSleep'].includes(step)) return 'about'
  if (['sleepHours', 'bedtime', 'sleepGoal', 'rewardPref', 'commitment'].includes(step)) return 'sleep'
  if (
    ['loader', 'results', 'journey', 'twelveWeek', 'transformation', 'email', 'paywall', 'checkout', 'success'].includes(
      step,
    )
  )
    return 'plan'
  return null
}

function progressFor(step: StepId): { about: number; sleep: number; plan: number } {
  const aboutSteps: StepId[] = ['age', 'sleepQuality', 'issues', 'wakeFeeling', 'stress', 'scienceSleep']
  const sleepSteps: StepId[] = ['sleepHours', 'bedtime', 'sleepGoal', 'rewardPref', 'commitment']
  const planSteps: StepId[] = [
    'loader',
    'results',
    'journey',
    'twelveWeek',
    'transformation',
    'email',
    'paywall',
    'checkout',
    'success',
  ]
  const order = [...aboutSteps, ...sleepSteps, ...planSteps]
  const idx = order.indexOf(step)
  if (idx < 0) return { about: 0, sleep: 0, plan: 0 }

  const aboutDone = idx >= aboutSteps.length
  const sleepDone = idx >= aboutSteps.length + sleepSteps.length
  const aboutIdx = aboutSteps.indexOf(step)
  const sleepIdx = sleepSteps.indexOf(step)
  const planIdx = planSteps.indexOf(step)

  return {
    about: aboutDone ? 100 : Math.round(((aboutIdx + 1) / aboutSteps.length) * 100),
    sleep: sleepDone ? 100 : sleepIdx >= 0 ? Math.round(((sleepIdx + 1) / sleepSteps.length) * 100) : 0,
    plan: planIdx >= 0 ? Math.round(((planIdx + 1) / planSteps.length) * 100) : 0,
  }
}

function sleepScore(a: Answers): number {
  let score = 70
  if (a.sleepQuality === 'barely') score -= 20
  if (a.sleepQuality === 'wake') score -= 14
  if (a.sleepQuality === 'struggle') score -= 10
  if (a.issues.length >= 3) score -= 8
  if (a.stress === 'high') score -= 6
  if (a.wakeFeeling === 'exhausted') score -= 6
  if (a.sleepHours === 'under5' || a.sleepHours === '5to6') score -= 8
  if (a.commitment === 'yes') score += 4
  return Math.max(24, Math.min(88, score))
}

function rewardPotential(a: Answers): string {
  if (a.commitment === 'yes' && a.sleepGoal === '8') return '$40 to $80'
  if (a.commitment === 'yes') return '$30 to $60'
  if (a.commitment === 'think') return '$20 to $45'
  return '$15 to $35'
}

export default function App() {
  const [index, setIndex] = useState(0)
  const [answers, setAnswers] = useState<Answers>({ issues: [], plan: '12' })
  const [micro, setMicro] = useState('')
  const [reviewIdx, setReviewIdx] = useState(0)
  const [stage, setStage] = useState(0)
  const [loaderChecks, setLoaderChecks] = useState(0)
  const [orderId, setOrderId] = useState('')
  const [checkoutBusy, setCheckoutBusy] = useState(false)
  const [checkoutError, setCheckoutError] = useState('')
  const [successSummary, setSuccessSummary] = useState<{
    amount: string
    currency: string
    plan?: string | null
  } | null>(null)
  const viewContentSent = useRef(false)
  const purchaseConfirmStarted = useRef(false)

  const step = STEPS[index]
  const section = sectionFor(step)
  const bars = progressFor(step)
  const score = useMemo(() => sleepScore(answers), [answers])
  const motivation = answers.motivation ? MOTIVATIONS[answers.motivation] : null

  useEffect(() => {
    initAttribution()
  }, [])

  useEffect(() => {
    const { checkout, sessionId } = readCheckoutQuery()
    if (checkout === 'cancel') {
      clearCheckoutQuery()
      setCheckoutError('Checkout canceled. You can try again when ready.')
      setIndex(STEPS.indexOf('checkout'))
      return
    }
    if (checkout !== 'success' || !sessionId || purchaseConfirmStarted.current) return
    purchaseConfirmStarted.current = true

    const saved = loadCheckoutContext()
    if (saved?.email || saved?.plan) {
      setAnswers((a) => ({
        ...a,
        email: saved.email || a.email,
        plan: (saved.plan as Answers['plan']) || a.plan,
      }))
    }

    setIndex(STEPS.indexOf('success'))
    setCheckoutBusy(true)
    setCheckoutError('')

    ;(async () => {
      try {
        const session = await fetchCheckoutSession(sessionId)
        const value = (session.amount_total || 0) / 100
        const currency = session.currency || META_CURRENCY
        const email = session.customer_email || saved?.email

        if (!hasTrackedPurchase(session.payment_intent_id)) {
          trackPurchase({
            value,
            currency,
            order_id: session.payment_intent_id,
            event_id: `purchase_${session.payment_intent_id}`,
            email,
          })
          markPurchaseTracked(session.payment_intent_id)
        }

        setOrderId(session.payment_intent_id)
        setSuccessSummary({
          amount: value.toFixed(2),
          currency,
          plan: session.plan || saved?.plan,
        })
        clearCheckoutContext()
        clearCheckoutQuery()
      } catch (err) {
        setCheckoutError(err instanceof Error ? err.message : 'Could not confirm payment')
      } finally {
        setCheckoutBusy(false)
      }
    })()
  }, [])

  useEffect(() => {
    if (step !== 'paywall' || viewContentSent.current) return
    viewContentSent.current = true
    trackViewContent({
      value: planPrice(answers.plan),
      currency: META_CURRENCY,
      email: answers.email,
    })
  }, [step, answers.plan, answers.email])

  useEffect(() => {
    if (step !== 'social') return
    const t = window.setInterval(() => setReviewIdx((i) => (i + 1) % REVIEWS.length), 4200)
    return () => window.clearInterval(t)
  }, [step])

  useEffect(() => {
    if (step !== 'loader') return
    setLoaderChecks(0)
    const a = window.setTimeout(() => setLoaderChecks(1), 900)
    const b = window.setTimeout(() => setLoaderChecks(2), 1800)
    const c = window.setTimeout(() => setLoaderChecks(3), 2700)
    const d = window.setTimeout(() => go(1), 3400)
    return () => {
      window.clearTimeout(a)
      window.clearTimeout(b)
      window.clearTimeout(c)
      window.clearTimeout(d)
    }
  }, [step])

  function go(delta: number) {
    setMicro('')
    setIndex((i) => Math.max(0, Math.min(STEPS.length - 1, i + delta)))
  }

  function selectAndAdvance(patch: Partial<Answers>, note?: string, delay = 700) {
    setAnswers((a) => ({ ...a, ...patch }))
    if (note) setMicro(note)
    window.setTimeout(() => go(1), delay)
  }

  function toggleIssue(id: string) {
    setAnswers((a) => {
      const has = a.issues.includes(id)
      return { ...a, issues: has ? a.issues.filter((x) => x !== id) : [...a.issues, id] }
    })
  }

  function submitEmail() {
    if (!answers.email || !answers.email.includes('@')) return
    trackLead(answers.email)
    go(1)
  }

  function startCheckout() {
    const nextOrderId =
      orderId ||
      `sleep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    setOrderId(nextOrderId)
    setCheckoutError('')
    trackInitiateCheckout({
      value: planPrice(answers.plan),
      currency: META_CURRENCY,
      order_id: nextOrderId,
      email: answers.email,
    })
    go(1)
  }

  async function startStripeCheckout() {
    setCheckoutBusy(true)
    setCheckoutError('')
    try {
      saveCheckoutContext({
        email: answers.email,
        plan: answers.plan,
        external_id: getExternalId(),
      })
      const session = await createCheckoutSession({
        plan: answers.plan || '12',
        email: answers.email,
      })
      window.location.assign(session.url)
    } catch (err) {
      setCheckoutBusy(false)
      setCheckoutError(err instanceof Error ? err.message : 'Could not start Stripe Checkout')
    }
  }

  function completeDemoPurchase() {
    if (!isMetaTestMode()) {
      setCheckoutError('Use Stripe Checkout for real payments. Demo Purchase only works with ?meta_test=1.')
      return
    }
    const finalOrderId =
      orderId ||
      `sleep_${Date.now()}_${Math.random().toString(36).slice(2, 8)}`
    trackPurchase({
      value: planPrice(answers.plan),
      currency: META_CURRENCY,
      order_id: finalOrderId,
      event_id: `purchase_${finalOrderId}`,
      email: answers.email,
    })
    setOrderId(finalOrderId)
    setSuccessSummary({
      amount: planPrice(answers.plan).toFixed(2),
      currency: META_CURRENCY,
      plan: answers.plan,
    })
    setIndex(STEPS.indexOf('success'))
  }

  const review = REVIEWS[reviewIdx]

  return (
    <div className="app-shell">
      <div className="phone">
        {section && (
          <div className="step progress-wrap">
            <div className="progress">
              <button className="back-btn" type="button" aria-label="Go back" onClick={() => go(-1)}>
                ‹
              </button>
              {(
                [
                  ['about', 'About you', bars.about],
                  ['sleep', 'Your sleep', bars.sleep],
                  ['plan', 'Your plan', bars.plan],
                ] as const
              ).map(([key, label, value]) => (
                <div
                  key={key}
                  className={`progress-seg ${section === key ? 'active' : value >= 100 ? 'done' : ''}`}
                >
                  <label>{label}</label>
                  <div className="bar">
                    <i style={{ width: `${section === key || value > 0 ? value : 0}%` }} />
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {step === 'motivation' && (
          <div className="step">
            <div className="brand-pill">
              Sleep better <span>· Earn rewards</span>
            </div>
            <h1 style={{ marginTop: 18 }}>What will motivate you to sleep better?</h1>
            <div className="options">
              {(
                [
                  ['plan', MOTIVATIONS.plan.label, MOTIVATIONS.plan.icon],
                  ['rewards', MOTIVATIONS.rewards.label, MOTIVATIONS.rewards.icon],
                  ['coaching', MOTIVATIONS.coaching.label, MOTIVATIONS.coaching.icon],
                  ['social', MOTIVATIONS.social.label, MOTIVATIONS.social.icon],
                  ['all', MOTIVATIONS.all.label, MOTIVATIONS.all.icon],
                ] as const
              ).map(([id, label, icon]) => (
                <button
                  key={id}
                  className={`option ${answers.motivation === id ? 'selected' : ''}`}
                  type="button"
                  onClick={() => selectAndAdvance({ motivation: id }, MOTIVATIONS[id].micro)}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.motivation === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'boost' && (
          <div className="step">
            <div className="brand-pill soft">✓ {(motivation ?? MOTIVATIONS.all).label}</div>
            <div className="stat-block boost">
              <h1>{(motivation ?? MOTIVATIONS.all).boostTitle}</h1>
              <p>{(motivation ?? MOTIVATIONS.all).boostBody}</p>
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'social' && (
          <div className="step">
            <div className="brand-pill soft">✓ {motivation?.label ?? 'Your pick'}</div>
            <h1 style={{ marginTop: 16 }}>Sleep better & earn rewards</h1>
            <p className="lede">A habit and rewards program for hitting your nightly sleep goal.</p>
            <div className="review-card">
              <div className="who">
                <div className="avatar">{review.initials}</div>
                <div>
                  <strong>{review.name}</strong>
                  <div className="stars-row">★★★★★</div>
                </div>
              </div>
              <p>“{review.quote}”</p>
            </div>
            <div className="dots">
              {REVIEWS.map((_, i) => (
                <span key={i} className={i === reviewIdx ? 'on' : ''} />
              ))}
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Let's do this
              </button>
            </div>
        </div>
        )}

        {step === 'value' && (
          <div className="step">
            <h1>Get paid to sleep better. Hit your nightly goal, earn gift cards.</h1>
            <p className="lede">
              SleepClub is a paid membership. We build a personal sleep habit plan with nightly goals. You track your
              nights in the app and earn gift cards when you hit your goal. Reward caps are shown after you join.
            </p>
            <div className="hero-card">
              <div className="hero-visual reward-visual">
                <div className="stars" />
                <div className="moon" />
                <div className="reward-stack">
                  <div className="goal-chip">7.5 hrs · Goal reached</div>
                  <div className="reward-pill">
                    <span>🎁</span>
                    <div>
                      <strong>+$5.00</strong>
                      <small>Gift card reward</small>
                    </div>
                  </div>
                </div>
                <strong>SleepClub plan</strong>
                <p>Nightly goals · points · gift cards</p>
              </div>
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Build my plan
              </button>
              <p className="hint">Takes about 2 minutes · See membership options after your plan</p>
            </div>
          </div>
        )}

        {step === 'age' && (
          <div className="step">
            <div className="brand-pill">
              Sleep better <span>· Earn rewards</span>
            </div>
            <h1 style={{ marginTop: 16 }}>What's your age range?</h1>
            <p className="lede">One quick question so we can match your plan and reward pace.</p>
            <div className="grid-2">
              {[
                ['30-39', '30-39', '/images/age-30-39.jpg'],
                ['40-49', '40-49', '/images/age-40-49.jpg'],
                ['50-59', '50-59', '/images/age-50-59.jpg'],
                ['60+', '60+', '/images/age-60-plus.jpg'],
              ].map(([id, label, src]) => (
                <button
                  key={id}
                  type="button"
                  className={`age-card ${answers.ageRange === id ? 'selected' : ''}`}
                  onClick={() =>
                    selectAndAdvance(
                      { ageRange: id },
                      id === '30-39'
                        ? 'Good age to lock in a sleep habit that pays.'
                        : 'Your plan and recovery pace will match your age group.',
                    )
                  }
                >
                  <div className="photo">
                    <img src={src} alt={`${label} age group`} />
                    <span>{label}</span>
                  </div>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'sleepQuality' && (
          <div className="step">
            <h1>What does your bedtime look like?</h1>
            <div className="options">
              {[
                ['barely', 'Same time every night', '🌙'],
                ['wake', 'Changes a lot', '📅'],
                ['struggle', "Later than I'd like", '🕐'],
                ['ok', 'No routine yet', '🌱'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.sleepQuality === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ sleepQuality: id }, 'We will plan rewards around that.')}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.sleepQuality === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 'issues' && (
          <div className="step">
            <h1>What usually pushes your bedtime later?</h1>
            <p className="lede">Select all that apply.</p>
            <div className="options">
              {[
                ['racing', 'Phone or TV', '📱'],
                ['wake3', 'Work', '💼'],
                ['stress', 'Family', '🏠'],
                ['screens', 'Social plans', '🎉'],
                ['tired', 'I lose track of time', '⏰'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.issues.includes(id) ? 'selected' : ''}`}
                  onClick={() => toggleIssue(id)}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.issues.includes(id) ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" disabled={!answers.issues.length} onClick={() => go(1)}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'wakeFeeling' && (
          <div className="step">
            <h1>What would you like your mornings to look like?</h1>
            <div className="options">
              {[
                ['exhausted', 'Up on time', '⏰'],
                ['foggy', 'No rush', '☕'],
                ['okay', 'Time to exercise', '🏃'],
                ['ready', 'A calm start', '🌿'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.wakeFeeling === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ wakeFeeling: id })}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.wakeFeeling === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
          </div>
        )}

        {step === 'stress' && (
          <div className="step">
            <h1>How busy are your evenings?</h1>
            <div className="options">
              {[
                ['high', 'Very busy', '🔥'],
                ['medium', 'Some days', '🌊'],
                ['low', 'Mostly free', '🌿'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.stress === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ stress: id }, 'We will keep the plan realistic for your evenings.')}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.stress === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'scienceSleep' && (
          <div className="step">
            <p className="eyebrow">Based on your answers</p>
            <h1 style={{ marginTop: 8 }}>A clear goal plus gift cards helps the habit stick.</h1>
            <div className="loop">
              <span>Set a bedtime goal</span>
              <span>Track your night</span>
              <span>Hit the goal</span>
              <span>Earn points</span>
              <span>Redeem gift cards</span>
            </div>
            <div className="insight">
              <p>
                SleepClub is a paid habit and rewards membership. You set a nightly sleep goal, track it in the app,
                and earn gift cards when you hit it. A simple plan keeps the routine easy to follow.
              </p>
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'sleepHours' && (
          <div className="step">
            <h1>How many hours do you usually sleep?</h1>
            <div className="options">
              {[
                ['under5', 'Under 5 hours', '😮'],
                ['5to6', '5 to 6 hours', '😕'],
                ['6to7', '6 to 7 hours', '😐'],
                ['7plus', '7+ hours', '😌'],
              ].map(([id, label, icon]) => (
        <button
                  key={id}
          type="button"
                  className={`option ${answers.sleepHours === id ? 'selected' : ''}`}
                  onClick={() =>
                    selectAndAdvance(
                      { sleepHours: id },
                      id === '7plus'
                        ? 'We will help you protect that streak and earn gift cards for it.'
                        : 'We will set a goal you can hit and earn gift cards for.',
                    )
                  }
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.sleepHours === id ? '✓' : ''}</span>
        </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'bedtime' && (
          <div className="step">
            <h1>When do you usually try to sleep?</h1>
            <div className="options">
              {[
                ['before10', 'Before 10 p.m.', '🕘'],
                ['10to11', '10 to 11 p.m.', '🕙'],
                ['11to12', '11 p.m. to midnight', '🕚'],
                ['after12', 'After midnight', '🌙'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.bedtime === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ bedtime: id }, 'Your reward window will match this schedule.')}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.bedtime === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
        </div>
        )}

        {step === 'sleepGoal' && (
          <div className="step">
            <h1>Your sleep goal to earn rewards?</h1>
            <p className="lede">Pick a target you can hit most nights. Consistency pays more than perfection.</p>
            <div className="options">
              {[
                ['6.5', '6.5 hours', '🎯'],
                ['7', '7 hours', '🎯'],
                ['7.5', '7.5 hours', '🎯'],
                ['8', '8 hours', '🎯'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.sleepGoal === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ sleepGoal: id }, 'Hit this goal to earn points toward gift cards.')}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.sleepGoal === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'rewardPref' && (
          <div className="step">
            <h1>Which rewards motivate you most?</h1>
            <div className="options">
              {[
                ['amazon', 'Online store gift cards', '📦'],
                ['coffee', 'Coffee / food cards', '☕'],
                ['retail', 'Retail gift cards', '🛍️'],
                ['any', 'Any gift card is fine', '🎁'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.rewardPref === id ? 'selected' : ''}`}
                  onClick={() => selectAndAdvance({ rewardPref: id }, 'We will prioritize those redemptions.')}
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.rewardPref === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'commitment' && (
          <div className="step">
            <h1>Can you track your sleep most nights for 12 weeks?</h1>
            <p className="lede">Tracking is how you earn. A few taps to log a good night is enough.</p>
            <div className="options">
              {[
                ['yes', 'Yes, I can do that', '💪'],
                ['think', 'I think so', '🙌'],
                ['unsure', 'Not sure yet', '🤔'],
              ].map(([id, label, icon]) => (
                <button
                  key={id}
                  type="button"
                  className={`option ${answers.commitment === id ? 'selected' : ''}`}
                  onClick={() =>
                    selectAndAdvance(
                      { commitment: id },
                      id === 'yes' ? 'Showing up most nights is what earns rewards.' : 'We will keep logging simple.',
                    )
                  }
                >
                  <span className="icon">{icon}</span>
                  <span className="copy">
                    <strong>{label}</strong>
                  </span>
                  <span className="radio">{answers.commitment === id ? '✓' : ''}</span>
                </button>
              ))}
            </div>
            {micro && <p className="micro">{micro}</p>}
          </div>
        )}

        {step === 'loader' && (
          <div className="loader-wrap">
            <div className="loader-hero">
              <img
                src="/images/loader-hero.jpg"
                alt="Peaceful sleep with gift card rewards"
              />
              <div className="loader-hero-fade" />
            </div>
            <h1>Building your plan</h1>
            <p className="lede">Matching your sleep goals with gift card rewards...</p>
            <div className="loader-bar">
              <i />
            </div>
            <div className="check-list">
              {(
                [
                  [1, 'Sleep pattern', '/images/icon-sleep.jpg', 'Analyzing your nights'],
                  [2, 'Goal & reward path', '/images/icon-rewards.jpg', 'Linking goals to gift cards'],
                  [3, '12-week progression', '/images/icon-plan.jpg', 'Scheduling your plan'],
                ] as const
              ).map(([need, label, src, detail]) => {
                const done = loaderChecks >= need
                const active = loaderChecks === need - 1 || (need === 1 && loaderChecks === 0)
                return (
                  <div key={label} className={`check-row ${done ? 'done' : ''} ${active && !done ? 'active' : ''}`}>
                    <img className="check-icon" src={src} alt="" />
                    <div className="check-copy">
                      <strong>{label}</strong>
                      <small>{detail}</small>
                    </div>
                    <span className={`ok ${done ? 'checked' : ''}`}>{done ? '✓' : '…'}</span>
                  </div>
                )
              })}
            </div>
          </div>
        )}

        {step === 'results' && (
          <div className="step">
            <h1>Your sleep score</h1>
            <p className="lede">Based on your answers. A starting point for your habit plan, not medical advice.</p>
            <div className="score-ring" style={{ ['--score' as string]: `${score}%` }}>
              <div>
                <strong>{score}</strong>
                <div style={{ fontSize: 12, color: 'var(--muted)' }}>/ 100</div>
              </div>
            </div>
            <div className="metric-grid">
              <div className="metric">
                <small>Bedtime</small>
                <strong>{answers.sleepQuality === 'barely' ? 'Steady' : answers.sleepQuality === 'ok' ? 'Building' : 'Variable'}</strong>
              </div>
              <div className="metric">
                <small>Evenings</small>
                <strong>{answers.stress === 'high' ? 'Busy' : answers.stress === 'low' ? 'Open' : 'Mixed'}</strong>
              </div>
              <div className="metric">
                <small>Earn range</small>
                <strong>{rewardPotential(answers)}</strong>
              </div>
            </div>
            <div className="insight">
              <p>
                Based on your answers, a {answers.sleepGoal ?? '7.5'}-hour nightly goal with gift card rewards is a
                realistic start. Members who hit most goals can aim for about {rewardPotential(answers)} in gift cards
                over 12 weeks, depending on challenges and reward caps. Not a guarantee.
              </p>
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                See the 12-week plan
              </button>
            </div>
          </div>
        )}

        {step === 'journey' && (
          <div className="step">
            <h1>Your 4 reward stages</h1>
            <div className="stages">
              {PLAN_STAGES.map((s, i) => (
                <button key={s.id} type="button" className={stage === i ? 'on' : ''} onClick={() => setStage(i)}>
                  Stage {s.id}
                </button>
              ))}
            </div>
            <div className="plan-card" key={PLAN_STAGES[stage].id}>
              <div className="visual">
                <img src={PLAN_STAGES[stage].image} alt={PLAN_STAGES[stage].title} />
                <span>{PLAN_STAGES[stage].title}</span>
              </div>
              <div className="body">
                <p>{PLAN_STAGES[stage].body}</p>
              </div>
            </div>
            <div className="footer-cta">
              <button
                className="btn btn-primary"
                type="button"
                onClick={() => {
                  if (stage < PLAN_STAGES.length - 1) setStage(stage + 1)
                  else go(1)
                }}
              >
                {stage < PLAN_STAGES.length - 1 ? 'Next stage' : 'Get started'}
              </button>
            </div>
          </div>
        )}

        {step === 'twelveWeek' && (
          <div className="step">
            <h1>Your 12-week get-paid-to-sleep plan</h1>
            <p className="lede">
              Nightly goals, simple tracking in the app, and gift cards when you hit them. SleepClub is a paid habit and
              rewards membership you follow week by week.
            </p>
            <div className="week-grid">
              {WEEK_PLAN.map((w) => (
                <div className="week" key={w.label}>
                  <strong>{w.label}</strong>
                  <span>{w.text}</span>
                </div>
              ))}
            </div>
            <div className="warn">
              SleepClub is a habit and rewards program. It doesn't diagnose or treat any medical condition. Talk to a
              doctor about ongoing sleep problems.
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Preview my results
              </button>
            </div>
          </div>
        )}

        {step === 'transformation' && (
          <div className="step">
            <h1>What members typically aim for</h1>
            <p className="lede">Example targets for people who hit most sleep goals for about 12 weeks. Not a guarantee.</p>
            <div className="compare">
              <div className="compare-top">
                <div className="now">
                  <img src="/images/compare-now.jpg" alt="Rough nights now" />
                  <small>NOW</small>
                  <strong>Rough nights</strong>
                </div>
                <div className="goal">
                  <img src="/images/compare-goal.jpg" alt="Paid good nights goal" />
                  <small>GOAL</small>
                  <strong>Paid good nights</strong>
                </div>
              </div>
              <table>
                <tbody>
                  <tr>
                    <td>Sleep goal</td>
                    <td>Hit most nights</td>
                  </tr>
                  <tr>
                    <td>Gift cards</td>
                    <td>Earn & redeem</td>
                  </tr>
                  <tr>
                    <td>Bedtime</td>
                    <td>More consistent</td>
                  </tr>
                  <tr>
                    <td>Wind-down</td>
                    <td>Less late scrolling</td>
                  </tr>
                  <tr>
                    <td>Morning start</td>
                    <td>Closer to your goal</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={() => go(1)}>
                Continue
              </button>
            </div>
          </div>
        )}

        {step === 'email' && (
          <div className="step">
            <div className="success-badge">✓</div>
            <p className="eyebrow success">Your plan is ready</p>
            <h1>Enter your email to see your SleepClub plan</h1>
            <div className="email-box">
              <label htmlFor="email">Email address</label>
              <input
                id="email"
                type="email"
                placeholder="you@example.com"
                value={answers.email ?? ''}
                onChange={(e) => setAnswers((a) => ({ ...a, email: e.target.value }))}
              />
            </div>
            <div className="footer-cta">
              <button
                className="btn btn-primary"
                type="button"
                disabled={!answers.email || !answers.email.includes('@')}
                onClick={submitEmail}
              >
                See my results
              </button>
              <p className="hint">No spam. Unsubscribe anytime.</p>
            </div>
          </div>
        )}

        {step === 'paywall' && (
          <div className="step">
            <h1>Get paid to sleep better. Hit your nightly goal, earn gift cards.</h1>
            <p className="lede">
              SleepClub is a paid membership. Track your nightly sleep goal in the app, follow your plan, and earn gift
              cards when you hit it. Reward caps and tracking details are shown in the app after you join.
            </p>
            <div className="pricing">
              {(
                [
                  ['1', '1-Week', '$9.99', '$4.99', '50% OFF', '$0.71/day'],
                  ['4', '4-Week', '$29.99', '$17.99', '40% OFF', '$0.64/day'],
                  ['12', '12-Week', '$59.99', '$29.99', '50% OFF', '$0.36/day', true],
                ] as const
              ).map(([id, label, old, price, tag, day, popular]) => (
                <button
                  key={id}
                  type="button"
                  className={`plan-option ${answers.plan === id ? 'selected' : ''}`}
                  onClick={() => setAnswers((a) => ({ ...a, plan: id }))}
                >
                  {popular && <span className="badge">Most popular</span>}
                  <strong>{label}</strong>
                  <div className="price">
                    <span className="old">{old}</span>
                    {price}
                  </div>
                  <span className="save">{tag}</span>
                  <span className="day">{day}</span>
                </button>
              ))}
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={startCheckout}>
                GET MY PLAN
              </button>
              <p className="fine">
                Intro discount applies to your first term. Subscriptions renew at standard plan pricing unless canceled
                at least 1 day before renewal. Cancel in Profile → Subscription.
              </p>
            </div>
            <div className="stat-block" style={{ marginTop: 18 }}>
              <p>
                A simple nightly plan plus gift card rewards makes your sleep goal easier to follow for 12 weeks.
              </p>
            </div>
            <h2 style={{ marginTop: 22 }}>Everything in your plan</h2>
            <div className="week-grid">
              {[
                ['Nightly sleep goals', 'A target you can hit and earn gift cards for'],
                ['Gift card rewards', 'Points for goal nights, redeem for brands you like'],
                ['12-week progression', 'Clear weekly targets that build the habit'],
                ['App tracking', 'Log your nights and see progress toward rewards'],
              ].map(([t, d]) => (
                <div className="week" key={t}>
                  <strong>{t}</strong>
                  <span>{d}</span>
                </div>
              ))}
            </div>
            <h2 style={{ marginTop: 22 }}>Common questions</h2>
            <div className="faq">
              {FAQS.map((f) => (
                <details key={f.q}>
                  <summary>{f.q}</summary>
                  <p>{f.a}</p>
                </details>
              ))}
            </div>
            <div className="footer-cta">
              <button className="btn btn-primary" type="button" onClick={startCheckout}>
                GET MY PLAN
              </button>
              <p className="hint">30-day money-back guarantee · Cancel anytime</p>
            </div>
        </div>
        )}

        {step === 'checkout' && (
          <div className="step">
            <button className="back-btn" type="button" aria-label="Go back" onClick={() => go(-1)} style={{ marginBottom: 12 }}>
              ‹
            </button>
            <h1>Complete your checkout</h1>
            <div className="review-card" style={{ marginTop: 16 }}>
              <div className="row-between">
                <span>{answers.plan === '1' ? '1-Week' : answers.plan === '4' ? '4-Week' : '12-Week'} Plan</span>
                <strong>{answers.plan === '1' ? '$9.99' : answers.plan === '4' ? '$29.99' : '$59.99'}</strong>
              </div>
              <div className="row-between discount">
                <span>Intro discount</span>
                <span>{answers.plan === '1' ? '−$5.00' : answers.plan === '4' ? '−$12.00' : '−$30.00'}</span>
              </div>
              <div className="row-between total">
                <span>Total today</span>
                <span>{answers.plan === '1' ? '$4.99' : answers.plan === '4' ? '$17.99' : '$29.99'}</span>
              </div>
              <p className="fine" style={{ marginTop: 10 }}>
                SleepClub paid membership · Secure Stripe Checkout · Cancel anytime
              </p>
            </div>
            {checkoutError && (
              <p className="hint" style={{ color: '#b42318', marginTop: 12 }}>
                {checkoutError}
              </p>
            )}
            <div className="footer-cta">
              <button
                className="btn btn-accent"
                type="button"
                disabled={checkoutBusy}
                onClick={startStripeCheckout}
              >
                {checkoutBusy ? 'Redirecting…' : 'Pay with Stripe'}
              </button>
              {isMetaTestMode() && (
                <button
                  className="btn btn-primary"
                  type="button"
                  style={{ marginTop: 10 }}
                  onClick={completeDemoPurchase}
                >
                  Send Meta test Purchase (?meta_test=1)
                </button>
              )}
              <p className="hint">Secure checkout · 30-day money-back · Cancel anytime</p>
            </div>
          </div>
        )}

        {step === 'success' && (
          <div className="step">
            <h1>You are in</h1>
            {checkoutBusy && <p className="lede">Confirming your payment…</p>}
            {!checkoutBusy && checkoutError && (
              <p className="lede" style={{ color: '#b42318' }}>
                {checkoutError}
              </p>
            )}
            {!checkoutBusy && !checkoutError && (
              <>
                <p className="lede">
                  Welcome to SleepClub. Your habit plan and gift card rewards are ready in the app.
                </p>
                {successSummary && (
                  <div className="review-card" style={{ marginTop: 16 }}>
                    <div className="row-between">
                      <span>Paid today</span>
                      <strong>
                        {successSummary.currency} {successSummary.amount}
                      </strong>
                    </div>
                    {successSummary.plan && (
                      <div className="row-between">
                        <span>Plan</span>
                        <span>
                          {successSummary.plan === '1'
                            ? '1-Week'
                            : successSummary.plan === '4'
                              ? '4-Week'
                              : '12-Week'}
                        </span>
                      </div>
                    )}
                    {orderId && (
                      <p className="fine" style={{ marginTop: 10 }}>
                        Order {orderId}
                      </p>
                    )}
                  </div>
                )}
              </>
            )}
            <div className="footer-cta">
              <p className="hint">Check your email for next steps. Cancel anytime from your account.</p>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}
