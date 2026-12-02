'use client'

import { Suspense, type ComponentProps } from 'react'
import Link from 'next/link'
import { useSearchParams } from 'next/navigation'
import { safeAuthRedirect } from '@/lib/authRedirect'

type AuthFlowLinkProps = Omit<ComponentProps<typeof Link>, 'href'> & {
  href: '/login' | '/signup'
}

function AuthFlowLinkWithRedirect({ href, ...props }: AuthFlowLinkProps) {
  const searchParams = useSearchParams()
  const redirectTo = safeAuthRedirect(searchParams.get('redirectTo'))
  const destination = redirectTo ? { pathname: href, query: { redirectTo } } : href

  return <Link href={destination} {...props} />
}

export function AuthFlowLink(props: AuthFlowLinkProps) {
  return (
    <Suspense fallback={<Link {...props} />}>
      <AuthFlowLinkWithRedirect {...props} />
    </Suspense>
  )
}
