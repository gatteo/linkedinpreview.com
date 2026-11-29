import { createClient } from '@/lib/supabase/server'

export const maxDuration = 10

const buckets = new Map<string, { count: number; reset: number }>()
const WINDOW_MS = 60_000
const MAX_BUCKETS = 2048

function allowed(request: Request) {
    const now = Date.now()
    for (const [key, bucket] of buckets) {
        if (bucket.reset <= now) buckets.delete(key)
    }
    const key = request.headers.get('x-vercel-forwarded-for')?.slice(0, 128) || 'shared'
    const bucket = buckets.get(key)
    if (bucket) {
        if (bucket.count >= 5) return false
        bucket.count++
    } else {
        if (buckets.size >= MAX_BUCKETS) return false
        buckets.set(key, { count: 1, reset: now + WINDOW_MS })
    }
    return true
}

function reply(body: object, status: number) {
    return Response.json(body, {
        status,
        headers: {
            'Cache-Control': 'no-store',
            'Referrer-Policy': 'no-referrer',
            ...(status === 429 ? { 'Retry-After': '60' } : {}),
        },
    })
}

export async function POST(request: Request) {
    if (
        request.headers.get('origin') !== new URL(request.url).origin ||
        (request.headers.has('sec-fetch-site') && request.headers.get('sec-fetch-site') !== 'same-origin')
    ) {
        return reply({ error: 'Same-origin request required.' }, 403)
    }
    if (!allowed(request)) return reply({ error: 'Too many attempts. Wait a minute and retry.' }, 429)
    if (request.headers.get('content-type')?.split(';')[0].trim() !== 'application/json') {
        return reply({ error: 'JSON required.' }, 415)
    }

    // Read a bounded body even when Content-Length is absent or dishonest.
    const reader = request.body?.getReader()
    if (!reader) return reply({ error: 'Empty JSON object required.' }, 400)
    let body = ''
    let size = 0
    const decoder = new TextDecoder()
    try {
        while (true) {
            const { value, done } = await reader.read()
            if (done) break
            size += value.byteLength
            if (size > 128) {
                await reader.cancel()
                return reply({ error: 'Request too large.' }, 413)
            }
            body += decoder.decode(value, { stream: true })
        }
        body += decoder.decode()
        const input = JSON.parse(body)
        if (!input || Array.isArray(input) || typeof input !== 'object' || Object.keys(input).length !== 0) {
            return reply(
                { error: 'Only an empty JSON object is accepted. Do not submit identity or personal data.' },
                400,
            )
        }
    } catch {
        return reply({ error: 'Empty JSON object required.' }, 400)
    } finally {
        reader.releaseLock()
    }

    try {
        const supabase = await createClient()
        const { data, error } = await supabase.auth.getUser()
        if (error || !data.user) return reply({ error: 'An existing signed-in session is required.' }, 401)

        // The database independently binds auth.uid(); no user_id or email parameters exist.
        const result = await supabase.rpc('record_privacy_request')
        if (result.error || typeof result.data !== 'string' || !/^[0-9a-f-]{36}$/.test(result.data)) {
            return reply({ error: 'Request could not be recorded. Please retry later.' }, 503)
        }
        return reply({ reference: result.data, scope: 'current_session_only' }, 200)
    } catch {
        return reply({ error: 'Verification is temporarily unavailable. Please retry later.' }, 503)
    }
}
