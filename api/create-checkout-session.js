const { stripeRequest, siteOrigin } = require('./_lib/stripe')
const { getPlan } = require('./_lib/plans')

module.exports = async function handler(req, res) {
  if (req.method !== 'POST') {
    res.setHeader('Allow', 'POST')
    return res.status(405).json({ error: 'Method not allowed' })
  }

  try {
    const body = typeof req.body === 'string' ? JSON.parse(req.body) : req.body || {}
    const planId = String(body.plan || '12')
    const email = typeof body.email === 'string' ? body.email.trim().toLowerCase() : undefined
    const externalId = typeof body.external_id === 'string' ? body.external_id : undefined

    const plan = getPlan(planId)
    const origin = siteOrigin(req)

    const session = await stripeRequest('POST', '/checkout/sessions', {
      mode: 'subscription',
      customer_email: email,
      client_reference_id: externalId,
      'line_items[0][quantity]': 1,
      'line_items[0][price_data][currency]': 'usd',
      'line_items[0][price_data][unit_amount]': plan.amountCents,
      'line_items[0][price_data][recurring][interval]': plan.interval,
      'line_items[0][price_data][recurring][interval_count]': plan.intervalCount,
      'line_items[0][price_data][product_data][name]': plan.label,
      'line_items[0][price_data][product_data][description]':
        'SleepClub paid habit and rewards membership',
      success_url: `${origin}/?checkout=success&session_id={CHECKOUT_SESSION_ID}`,
      cancel_url: `${origin}/?checkout=cancel`,
      'metadata[plan]': plan.id,
      'metadata[external_id]': externalId || '',
      'metadata[funnel]': 'sleepclub',
      'subscription_data[metadata][plan]': plan.id,
      'subscription_data[metadata][external_id]': externalId || '',
      'subscription_data[metadata][funnel]': 'sleepclub',
    })

    return res.status(200).json({
      id: session.id,
      url: session.url,
    })
  } catch (err) {
    console.error('create-checkout-session', err)
    return res.status(err.statusCode || 500).json({
      error: err instanceof Error ? err.message : 'Failed to create checkout session',
    })
  }
}
