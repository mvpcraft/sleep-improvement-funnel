import { getExternalId } from './analytics'

const CHECKOUT_STORAGE_KEY = 'sb_checkout_context'
const PURCHASE_SENT_PREFIX = 'sb_purchase_sent_'

export type CheckoutContext = {
  email?: string
  plan?: string
  external_id?: string
}

export type CheckoutSessionResult = {
  session_id: string
  payment_intent_id: string
  amount_total: number
  currency: string
  customer_email: string | null
  plan: string | null
  external_id: string | null
  subscription_id: string | null
}

export function saveCheckoutContext(ctx: CheckoutContext) {
  sessionStorage.setItem(CHECKOUT_STORAGE_KEY, JSON.stringify(ctx))
}

export function loadCheckoutContext(): CheckoutContext | null {
  try {
    const raw = sessionStorage.getItem(CHECKOUT_STORAGE_KEY)
    if (!raw) return null
    return JSON.parse(raw) as CheckoutContext
  } catch {
    return null
  }
}

export function clearCheckoutContext() {
  sessionStorage.removeItem(CHECKOUT_STORAGE_KEY)
}

export function hasTrackedPurchase(paymentIntentId: string) {
  return localStorage.getItem(PURCHASE_SENT_PREFIX + paymentIntentId) === '1'
}

export function markPurchaseTracked(paymentIntentId: string) {
  localStorage.setItem(PURCHASE_SENT_PREFIX + paymentIntentId, '1')
}

export async function createCheckoutSession(input: { plan: string; email?: string }) {
  const res = await fetch('/api/create-checkout-session', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      plan: input.plan,
      email: input.email,
      external_id: getExternalId(),
    }),
  })
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data?.error || 'Could not start Stripe Checkout')
  }
  if (!data.url) throw new Error('Stripe Checkout URL missing')
  return data as { id: string; url: string }
}

export async function fetchCheckoutSession(sessionId: string) {
  const res = await fetch(`/api/checkout-session?session_id=${encodeURIComponent(sessionId)}`)
  const data = await res.json()
  if (!res.ok) {
    throw new Error(data?.error || 'Could not confirm payment')
  }
  return data as CheckoutSessionResult
}

export function readCheckoutQuery() {
  const params = new URLSearchParams(location.search)
  const checkout = params.get('checkout')
  const sessionId = params.get('session_id')
  return {
    checkout,
    sessionId: sessionId && sessionId.startsWith('cs_') ? sessionId : null,
  }
}

export function clearCheckoutQuery() {
  const url = new URL(location.href)
  url.searchParams.delete('checkout')
  url.searchParams.delete('session_id')
  window.history.replaceState({}, '', url.pathname + url.search + url.hash)
}
