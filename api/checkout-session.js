const { stripeRequest } = require('./_lib/stripe')

function asId(value) {
  if (!value) return null
  if (typeof value === 'string') return value
  if (typeof value === 'object' && value.id) return value.id
  return null
}

function paymentIntentIdFromInvoice(invoice) {
  if (!invoice || typeof invoice !== 'object') return null
  return asId(invoice.payment_intent)
}

async function resolvePaymentIntentId(session) {
  const direct = asId(session.payment_intent)
  if (direct) return direct

  if (session.subscription && typeof session.subscription === 'object') {
    const fromExpanded = paymentIntentIdFromInvoice(session.subscription.latest_invoice)
    if (fromExpanded) return fromExpanded
  }

  const invoiceId = asId(session.invoice)
  if (invoiceId) {
    const invoice = await stripeRequest('GET', `/invoices/${invoiceId}`, {
      'expand[]': 'payment_intent',
    })
    const fromInvoice = paymentIntentIdFromInvoice(invoice)
    if (fromInvoice) return fromInvoice
  }

  const subscriptionId = asId(session.subscription)
  if (subscriptionId) {
    const subscription = await stripeRequest('GET', `/subscriptions/${subscriptionId}`, {
      'expand[]': 'latest_invoice.payment_intent',
    })
    const fromSub = paymentIntentIdFromInvoice(subscription.latest_invoice)
    if (fromSub) return fromSub
  }

  return null
}

module.exports = async function handler(req, res) {
  if (req.method !== 'GET') {
    res.setHeader('Allow', 'GET')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const sessionId = typeof req.query.session_id === 'string' ? req.query.session_id : ''
    if (!sessionId.startsWith('cs_')) {
      return res.status(400).json({ error: 'Missing or invalid session_id' })
    }

    const session = await stripeRequest('GET', `/checkout/sessions/${sessionId}`, {
      'expand[]': 'subscription.latest_invoice.payment_intent',
    })

    if (session.payment_status !== 'paid' && session.status !== 'complete') {
      return res.status(402).json({
        error: 'Payment not completed',
        payment_status: session.payment_status,
        status: session.status,
      })
    }

    const paymentIntentId = await resolvePaymentIntentId(session)
    if (!paymentIntentId) {
      return res.status(502).json({ error: 'PaymentIntent not found on session' })
    }

    return res.status(200).json({
      session_id: session.id,
      payment_intent_id: paymentIntentId,
      amount_total: session.amount_total,
      currency: (session.currency || 'usd').toUpperCase(),
      customer_email: session.customer_details?.email || session.customer_email || null,
      plan: session.metadata?.plan || null,
      external_id: session.metadata?.external_id || session.client_reference_id || null,
      subscription_id: asId(session.subscription),
    })
  } catch (err) {
    console.error('checkout-session', err)
    return res.status(err.statusCode || 500).json({
      error: err instanceof Error ? err.message : 'Failed to load checkout session',
    })
  }
}
