const crypto = require('crypto')
const { requireSecret } = require('./_lib/stripe')

function timingSafeEqual(a, b) {
  const bufA = Buffer.from(a)
  const bufB = Buffer.from(b)
  if (bufA.length !== bufB.length) return false
  return crypto.timingSafeEqual(bufA, bufB)
}

function verifyStripeSignature(rawBody, signatureHeader, secret) {
  if (!signatureHeader) throw new Error('Missing stripe-signature header')
  const parts = Object.fromEntries(
    signatureHeader.split(',').map((piece) => {
      const [k, v] = piece.split('=')
      return [k.trim(), v]
    }),
  )
  const timestamp = parts.t
  const signature = parts.v1
  if (!timestamp || !signature) throw new Error('Invalid stripe-signature header')

  const payload = `${timestamp}.${rawBody}`
  const expected = crypto.createHmac('sha256', secret).update(payload, 'utf8').digest('hex')
  if (!timingSafeEqual(expected, signature)) {
    throw new Error('Webhook signature mismatch')
  }

  const ageSec = Math.floor(Date.now() / 1000) - Number(timestamp)
  if (Number.isFinite(ageSec) && Math.abs(ageSec) > 60 * 5) {
    throw new Error('Webhook timestamp too old')
  }
}

async function readRawBody(req) {
  if (typeof req.body === 'string') return req.body
  if (Buffer.isBuffer(req.body)) return req.body.toString('utf8')
  const chunks = []
  for await (const chunk of req) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk)
  return Buffer.concat(chunks).toString('utf8')
}

/**
 * Stripe webhooks — authoritative purchase / renewal / refund log.
 * Persist per customer for predicted LTV:
 * order_id, event_id, external_id, purchase_time, plan, upsells, renewals, refunds.
 *
 * Do NOT send Meta Purchase for renewals (subscription_cycle).
 */
module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    requireSecret()
  } catch (err) {
    return res.status(500).json({ error: err.message })
  }

  let rawBody
  try {
    rawBody = await readRawBody(req)
  } catch (err) {
    return res.status(400).send('Failed to read body')
  }

  const webhookSecret = process.env.STRIPE_WEBHOOK_SECRET
  let event
  try {
    if (webhookSecret) {
      verifyStripeSignature(rawBody, req.headers['stripe-signature'], webhookSecret)
    }
    event = JSON.parse(rawBody)
  } catch (err) {
    console.error('webhook signature', err)
    return res.status(400).send(`Webhook Error: ${err instanceof Error ? err.message : 'invalid'}`)
  }

  try {
    switch (event.type) {
      case 'checkout.session.completed': {
        const session = event.data.object
        console.log(
          '[stripe] initial_purchase',
          JSON.stringify({
            type: 'initial_purchase',
            session_id: session.id,
            external_id: session.metadata?.external_id || session.client_reference_id || null,
            purchase_time: new Date((session.created || Math.floor(Date.now() / 1000)) * 1000).toISOString(),
            plan: session.metadata?.plan || null,
            amount_total: session.amount_total,
            currency: session.currency,
            customer_email: session.customer_details?.email || session.customer_email || null,
            subscription_id: session.subscription,
          }),
        )
        break
      }
      case 'invoice.paid': {
        const invoice = event.data.object
        const billingReason = invoice.billing_reason
        const pi =
          typeof invoice.payment_intent === 'string'
            ? invoice.payment_intent
            : invoice.payment_intent?.id || null

        if (billingReason === 'subscription_create' || billingReason === 'subscription_update') {
          console.log('[stripe] first_invoice', {
            order_id: pi,
            event_id: pi ? `purchase_${pi}` : null,
            amount_paid: invoice.amount_paid,
            currency: invoice.currency,
            subscription_id: invoice.subscription,
          })
        } else if (billingReason === 'subscription_cycle') {
          console.log('[stripe] renewal', {
            order_id: pi,
            amount_paid: invoice.amount_paid,
            currency: invoice.currency,
            subscription_id: invoice.subscription,
            invoice_id: invoice.id,
          })
        }
        break
      }
      case 'charge.refunded': {
        const charge = event.data.object
        console.log('[stripe] refund', {
          charge_id: charge.id,
          payment_intent: charge.payment_intent,
          amount_refunded: charge.amount_refunded,
          currency: charge.currency,
        })
        break
      }
      default:
        break
    }

    return res.status(200).json({ received: true })
  } catch (err) {
    console.error('webhook handler', err)
    return res.status(500).json({ error: 'Webhook handler failed' })
  }
}

module.exports.config = {
  api: {
    bodyParser: false,
  },
}
