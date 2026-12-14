'use client'

import { useSyncExternalStore } from 'react'
import { readReturnTo } from '@/lib/return-to'

const subscribe = () => () => {}

/**
 * The validated return path from `?redirect_url=`. `undefined` while it cannot
 * be known yet (server render and hydration), then the path or null.
 */
export function useReturnTo(): string | null | undefined {
  return useSyncExternalStore<string | null | undefined>(subscribe, readReturnTo, () => undefined)
}
