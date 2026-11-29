import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'

import { hooks, loadTS } from './helpers/component-harness.mjs'

const reference = '12345678-1234-4234-8234-123456789abc'
async function fixture(options = {}) {
    const calls = []
    const route = await loadTS(
        'app/api/privacy-request/route.ts',
        {
            '@/lib/supabase/server': {
                async createClient() {
                    calls.push('createClient')
                    if (options.throw) throw Error('PRIVATE_PROVIDER_DETAIL')
                    return {
                        auth: {
                            async getUser() {
                                calls.push('getUser')
                                return {
                                    data: { user: options.unauth ? null : { id: 'own-session', is_anonymous: true } },
                                    error: options.authError ?? null,
                                }
                            },
                        },
                        async rpc(...args) {
                            calls.push(['rpc', ...args])
                            return {
                                data: options.result === undefined ? reference : options.result,
                                error: options.dbError ?? null,
                            }
                        },
                    }
                },
            },
        },
        { TextDecoder },
    )
    const request = (body = '{}', headers = {}) =>
        new Request('https://preview.invalid/api/privacy-request', {
            method: 'POST',
            headers: { 'origin': 'https://preview.invalid', 'content-type': 'application/json', ...headers },
            body,
        })
    return { calls, request, POST: route.POST }
}

test('validated current-session intake has only an opaque reference and fixed scope, no identity parameter', async () => {
    const f = await fixture()
    const response = await f.POST(f.request())
    assert.equal(response.status, 200)
    assert.deepEqual(await response.json(), { reference, scope: 'current_session_only' })
    assert.equal(response.headers.get('cache-control'), 'no-store')
    assert.equal(
        JSON.stringify(f.calls),
        JSON.stringify(['createClient', 'getUser', ['rpc', 'record_privacy_request']]),
    )
})

test('unauthenticated and invalid sessions cannot record anything', async () => {
    for (const options of [{ unauth: true }, { authError: { message: 'PRIVATE_AUTH_DETAIL' } }]) {
        const f = await fixture(options)
        const response = await f.POST(f.request())
        assert.equal(response.status, 401)
        assert.equal(f.calls.some(Array.isArray), false)
        assert.doesNotMatch(await response.text(), /PRIVATE/)
    }
})

test('forged user/email and all nonempty/invalid payloads are rejected before auth or recording', async () => {
    for (const body of [
        '{"user_id":"other-user"}',
        '{"email":"other@example.invalid"}',
        '{"reference":"other"}',
        'null',
        '[]',
        '"x"',
        '{',
        '',
    ]) {
        const f = await fixture()
        assert.equal((await f.POST(f.request(body))).status, 400, body)
        assert.equal(f.calls.length, 0)
    }
})

test('missing/foreign/null Origin and cross-site metadata fail closed', async () => {
    for (const headers of [
        { origin: '' },
        { origin: 'null' },
        { origin: 'https://evil.invalid' },
        { 'sec-fetch-site': 'cross-site' },
        { 'sec-fetch-site': 'same-site' },
    ]) {
        const f = await fixture()
        assert.equal((await f.POST(f.request('{}', headers))).status, 403)
        assert.equal(f.calls.length, 0)
    }
})

test('body byte bound and content type are enforced without trusting Content-Length', async () => {
    const f = await fixture()
    assert.equal((await f.POST(f.request(' '.repeat(129)))).status, 413)
    assert.equal((await f.POST(f.request('{}', { 'content-type': 'text/plain' }))).status, 415)
    assert.equal(f.calls.length, 0)
})

test('provider/database errors and malformed provider results reveal no details', async () => {
    for (const options of [
        { throw: true },
        { dbError: { message: 'PRIVATE_SQL_DETAIL' } },
        { result: null },
        { result: 'not-a-reference' },
    ]) {
        const f = await fixture(options)
        const response = await f.POST(f.request())
        assert.equal(response.status, 503)
        assert.doesNotMatch(await response.text(), /PRIVATE|own-session|example/)
    }
})

test('five-attempt per-instance limit returns retry guidance and never calls auth after exhaustion', async () => {
    const f = await fixture()
    for (let i = 0; i < 5; i++) assert.equal((await f.POST(f.request())).status, 200)
    const count = f.calls.length
    const response = await f.POST(f.request())
    assert.equal(response.status, 429)
    assert.equal(response.headers.get('retry-after'), '60')
    assert.equal(f.calls.length, count)
})

test('limiter cardinality is bounded and fails closed for new buckets at capacity', async () => {
    const f = await fixture({ unauth: true })
    for (let i = 0; i < 2048; i++) {
        assert.equal((await f.POST(f.request('{}', { 'x-vercel-forwarded-for': `synthetic-${i}` }))).status, 401)
    }
    assert.equal((await f.POST(f.request('{}', { 'x-vercel-forwarded-for': 'overflow' }))).status, 429)
})

test('page is outside dashboard modal/auth providers and form submits no identity or sign-in', async () => {
    const page = await readFile(new URL('../app/privacy-request/page.tsx', import.meta.url), 'utf8')
    const form = await readFile(new URL('../app/privacy-request/request-form.tsx', import.meta.url), 'utf8')
    assert.doesNotMatch(page + form, /AuthProvider|OnboardingController|signIn|billing|supabase|posthog/)
    const h = hooks()
    const calls = []
    const component = await loadTS(
        'app/privacy-request/request-form.tsx',
        {
            'react': h.react,
            'react/jsx-runtime': h.jsx,
            '@/components/ui/button': { Button: 'button' },
        },
        {
            fetch: async (...args) => {
                calls.push(args)
                return Response.json({ reference })
            },
        },
    )
    const render = () => h.render(component.PrivacyRequestForm)
    await render().props.children[0].props.onClick()
    const tree = render()
    assert.equal(calls[0][0], '/api/privacy-request')
    assert.equal(calls[0][1].credentials, 'same-origin')
    assert.equal(calls[0][1].body, '{}')
    assert.ok(JSON.stringify(tree).includes(reference))
    assert.equal(tree.props.children[0].props.disabled, true)
})
