'use client'

import { useState } from 'react'

import { Button } from '@/components/ui/button'

export function PrivacyRequestForm() {
    const [busy, setBusy] = useState(false)
    const [reference, setReference] = useState('')
    const [error, setError] = useState('')

    async function submit() {
        setBusy(true)
        setError('')
        try {
            const response = await fetch('/api/privacy-request', {
                method: 'POST',
                credentials: 'same-origin',
                headers: { 'Content-Type': 'application/json' },
                body: '{}',
                cache: 'no-store',
            })
            const result = await response.json()
            if (!response.ok) {
                setError(result.error || 'Unable to verify this session. Please retry later.')
                return
            }
            setReference(result.reference)
        } catch {
            setError('Unable to reach verification. Please retry later.')
        } finally {
            setBusy(false)
        }
    }

    return (
        <section className='space-y-4'>
            <Button type='button' disabled={busy || !!reference} onClick={submit}>
                {busy ? 'Verifying...' : 'Record current-session privacy request'}
            </Button>
            {error && <p role='alert'>{error}</p>}
            {reference && (
                <div role='status' className='space-y-2'>
                    <p>Request recorded. Send this non-secret reference in your existing support conversation:</p>
                    <p className='font-mono break-all' data-testid='privacy-reference'>
                        {reference}
                    </p>
                    <p>
                        Scope: current session only. No deletion or subscription change has been performed or
                        authorized.
                    </p>
                </div>
            )}
        </section>
    )
}
