import {
  META_EVENT_INITIATE_CHECKOUT,
  META_EVENT_LEAD,
  META_EVENT_PURCHASE,
  META_EVENT_VIEW_CONTENT,
  META_CURRENCY,
} from './config'

export type MetaStandardEvent = 'Lead' | 'ViewContent' | 'InitiateCheckout' | 'Purchase'

type UserData = {
  email?: string
}

type CommerceData = {
  value?: number
  currency?: string
  order_id?: string
}

type TrackPayload = CommerceData & {
  user_data?: UserData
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

function pushMetaEvent(dlEvent: string, metaEventName: MetaStandardEvent, payload: TrackPayload = {}) {
  window.dataLayer = window.dataLayer || []
  const event_id = newId()

  window.dataLayer.push({
    event: dlEvent,
    meta_event_name: metaEventName,
    event_id,
    event_source_url: typeof location !== 'undefined' ? location.href : undefined,
    user_data: payload.user_data,
    value: payload.value,
    currency: payload.currency ?? META_CURRENCY,
    order_id: payload.order_id,
  })

  return event_id
}

export function trackLead(email: string) {
  return pushMetaEvent(META_EVENT_LEAD, 'Lead', {
    user_data: { email: email.trim().toLowerCase() },
  })
}

export function trackViewContent(data: CommerceData & { user_data?: UserData } = {}) {
  return pushMetaEvent(META_EVENT_VIEW_CONTENT, 'ViewContent', data)
}

export function trackInitiateCheckout(data: CommerceData & { user_data?: UserData }) {
  return pushMetaEvent(META_EVENT_INITIATE_CHECKOUT, 'InitiateCheckout', data)
}

export function trackPurchase(data: CommerceData & { user_data?: UserData }) {
  return pushMetaEvent(META_EVENT_PURCHASE, 'Purchase', data)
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
