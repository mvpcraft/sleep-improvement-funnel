import {
  META_EVENT_INITIATE_CHECKOUT,
  META_EVENT_LEAD,
  META_EVENT_PURCHASE,
  META_EVENT_VIEW_CONTENT,
  META_CURRENCY,
} from './config'

export type MetaStandardEvent = 'Lead' | 'ViewContent' | 'InitiateCheckout' | 'Purchase'

export type UserData = {
  em?: string
  external_id?: string
  fbp?: string
  fbc?: string
  client_user_agent?: string
}

type CommerceData = {
  value?: number
  currency?: string
  order_id?: string
}

type TrackPayload = CommerceData & {
  email?: string
  event_id?: string
}

declare global {
  interface Window {
    dataLayer?: Record<string, unknown>[]
  }
}

function newId() {
  if (typeof crypto !== 'undefined' && 'randomUUID' in crypto) return crypto.randomUUID()
  return `evt_${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
}

export function getCookie(name: string) {
  const m = document.cookie.match(new RegExp('(?:^|; )' + name + '=([^;]*)'))
  return m ? decodeURIComponent(m[1]) : undefined
}

export function getFbc() {
  const cookie = getCookie('_fbc')
  if (cookie) return cookie
  const saved = localStorage.getItem('sb_fbc')
  const fbclid = new URLSearchParams(location.search).get('fbclid')
  if (!fbclid) return saved || undefined
  if (saved && saved.endsWith('.' + fbclid)) return saved
  const fbc = 'fb.1.' + Date.now() + '.' + fbclid
  localStorage.setItem('sb_fbc', fbc)
  return fbc
}

export function getExternalId() {
  let id = localStorage.getItem('sb_external_id')
  if (!id) {
    id = typeof crypto !== 'undefined' && 'randomUUID' in crypto ? crypto.randomUUID() : newId()
    localStorage.setItem('sb_external_id', id)
  }
  return id
}

export function getUserData(email?: string): UserData {
  return {
    em: email ? email.trim().toLowerCase() : undefined,
    external_id: getExternalId(),
    fbp: getCookie('_fbp'),
    fbc: getFbc(),
    client_user_agent: navigator.userAgent,
  }
}

/** Call once on first page load so fbclid is saved before the quiz continues. */
export function initAttribution() {
  getFbc()
  getExternalId()
}

export function isMetaTestMode() {
  return new URLSearchParams(location.search).get('meta_test') === '1'
}

function pushMetaEvent(dlEvent: string, metaEventName: MetaStandardEvent, payload: TrackPayload = {}) {
  window.dataLayer = window.dataLayer || []
  const event_id = payload.event_id || newId()

  window.dataLayer.push({
    event: dlEvent,
    meta_event_name: metaEventName,
    event_id,
    event_source_url: typeof location !== 'undefined' ? location.href : undefined,
    user_data: getUserData(payload.email),
    value: payload.value,
    currency: payload.currency ?? META_CURRENCY,
    order_id: payload.order_id,
  })

  return event_id
}

export function trackLead(email: string) {
  return pushMetaEvent(META_EVENT_LEAD, 'Lead', {
    email,
  })
}

export function trackViewContent(data: CommerceData & { email?: string } = {}) {
  return pushMetaEvent(META_EVENT_VIEW_CONTENT, 'ViewContent', data)
}

export function trackInitiateCheckout(data: CommerceData & { email?: string }) {
  return pushMetaEvent(META_EVENT_INITIATE_CHECKOUT, 'InitiateCheckout', data)
}

/** For Stripe: order_id = PaymentIntent ID, event_id = "purchase_" + that ID. */
export function trackPurchase(data: CommerceData & { email?: string; event_id?: string }) {
  const event_id = data.event_id || (data.order_id ? `purchase_${data.order_id}` : undefined)
  return pushMetaEvent(META_EVENT_PURCHASE, 'Purchase', { ...data, event_id })
}

/** Call after Stripe confirms an upsell payment. event_id should be "upsell_" + PaymentIntent ID. */
export function trackUpsellPurchase(data: CommerceData & { email?: string; event_id: string }) {
  window.dataLayer = window.dataLayer || []
  window.dataLayer.push({
    event: 'meta_upsell_purchase',
    meta_event_name: 'UpsellPurchase',
    event_id: data.event_id,
    event_source_url: typeof location !== 'undefined' ? location.href : undefined,
    user_data: getUserData(data.email),
    value: data.value,
    currency: data.currency ?? META_CURRENCY,
    order_id: data.order_id,
  })
  return data.event_id
}

export const PLAN_PRICES: Record<'1' | '4' | '12', number> = {
  '1': 4.99,
  '4': 17.99,
  '12': 29.99,
}

export function planPrice(plan?: string) {
  if (plan === '1' || plan === '4' || plan === '12') return PLAN_PRICES[plan]
  return PLAN_PRICES['12']
}
