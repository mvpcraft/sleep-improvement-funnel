function requireSecret() {
  const key = process.env.STRIPE_SECRET_KEY
  if (!key) throw new Error('STRIPE_SECRET_KEY is not set')
  return key
}

function siteOrigin(req) {
  const proto = req.headers['x-forwarded-proto'] || 'https'
  const host = req.headers['x-forwarded-host'] || req.headers.host
  if (host) return `${proto}://${host}`
  return process.env.REACT_APP_SITE_URL || 'http://localhost:3000'
}

/** Encode flat Stripe form fields. Keys may already include brackets. */
function encodeFlat(params) {
  return Object.entries(params)
    .filter(([, value]) => value !== undefined && value !== null && value !== '')
    .map(([key, value]) => `${encodeURIComponent(key)}=${encodeURIComponent(String(value))}`)
    .join('&')
}

async function stripeRequest(method, path, params) {
  const secret = requireSecret()
  let url = `https://api.stripe.com/v1${path}`
  const init = {
    method,
    headers: {
      Authorization: `Bearer ${secret}`,
    },
  }

  if (method === 'GET') {
    if (params && Object.keys(params).length) {
      url += `?${encodeFlat(params)}`
    }
  } else if (params) {
    init.headers['Content-Type'] = 'application/x-www-form-urlencoded'
    init.body = encodeFlat(params)
  }

  const res = await fetch(url, init)
  const data = await res.json()
  if (!res.ok) {
    const message = data?.error?.message || `Stripe ${method} ${path} failed`
    const err = new Error(message)
    err.statusCode = res.status
    err.stripe = data?.error
    throw err
  }
  return data
}

module.exports = { siteOrigin, stripeRequest, requireSecret }
