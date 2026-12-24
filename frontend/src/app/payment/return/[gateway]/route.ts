const KNOWN = new Set(['snapppay', 'torobpay', 'digipay'])
const REFERENCE = /^[\w-]{4,80}$/

/**
 * Installment gateways send the customer back with a form. This only turns it into an address the
 * page can read: the customer is signed in there, and the server asks the gateway what really happened.
 */
async function back(fields: URLSearchParams | FormData, gateway: string) {
  if (!KNOWN.has(gateway)) return new Response(null, { status: 404 })
  const text = (name: string) => { const value = fields.get(name); return typeof value === 'string' && REFERENCE.test(value) ? value : '' }
  const reference = text(gateway === 'digipay' ? 'providerId' : 'transactionId')
  const receipt = gateway === 'digipay' ? text('trackingCode') : ''
  const paid = gateway === 'digipay' ? Boolean(receipt) : String(fields.get('state')).toUpperCase() === 'OK'
  const query = new URLSearchParams({ Authority: reference, Status: paid ? 'OK' : 'NOK' })
  if (receipt && receipt.length <= 64) query.set('Receipt', receipt)
  return new Response(null, { status: 303, headers: { Location: `/payment/verify?${query}`, 'Cache-Control': 'no-store' } })
}

type Context = { params: Promise<{ gateway: string }> }

export async function POST(request: Request, { params }: Context) {
  // The length is checked first so that nobody can make the server read a large body.
  const length = Number(request.headers.get('content-length'))
  if (!length || length > 20_000) return new Response(null, { status: 413 })
  let fields: FormData
  try { fields = await request.formData() } catch { return new Response(null, { status: 400 }) }
  return back(fields, (await params).gateway)
}

export async function GET(request: Request, { params }: Context) {
  return back(new URL(request.url).searchParams, (await params).gateway)
}
