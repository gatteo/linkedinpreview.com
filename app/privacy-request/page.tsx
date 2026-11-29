import type { Metadata } from 'next'

import { PrivacyRequestForm } from '@/app/privacy-request/request-form'

export const metadata: Metadata = {
    title: 'Privacy request',
    robots: { index: false, follow: false },
    referrer: 'no-referrer',
}

export default function PrivacyRequestPage() {
    return (
        <main className='mx-auto max-w-2xl space-y-6 px-6 py-16'>
            <h1 className='text-3xl font-semibold'>Privacy request verification</h1>
            <p>
                Record a privacy-review request for your current signed-in session. No purchase, LinkedIn connection, or
                onboarding completion is required. This page does not create a new account or sign you in.
            </p>
            <p>
                This verifies access to this session only. For a guest session it applies only to that guest identity,
                not other accounts or an email address you may have supplied to support. Support must confirm any
                additional scope separately.
            </p>
            <p>
                Submitting does not delete anything, cancel a subscription, change access, or authorize deletion. It
                records your current account identifier privately and gives you a non-secret support reference.
            </p>
            <PrivacyRequestForm />
            <p className='text-muted-foreground text-sm'>
                Do not send passwords, session tokens, verification codes, or sign-in links to support. If verification
                is unavailable, contact support@linkedinpreview.com. An email alone does not verify ownership.
            </p>
        </main>
    )
}
