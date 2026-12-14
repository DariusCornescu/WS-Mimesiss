'use client'

import { useState, useEffect, useCallback } from 'react'
import { useUser } from '@clerk/nextjs'
import { User } from '@/types/models'

interface UseMongoUserReturn {
  user: User | null
  isLoading: boolean
  error: string | null
  /** Signed in, but onboarding was never finished: no stored profile yet. */
  profileMissing: boolean
  refetch: () => void
}

export function useMongoUser(): UseMongoUserReturn {
  const { user: clerkUser, isLoaded } = useUser()
  const [mongoUser, setMongoUser] = useState<User | null>(null)
  const [isLoading, setIsLoading] = useState(true)
  const [error, setError] = useState<string | null>(null)
  const [profileMissing, setProfileMissing] = useState(false)
  const clerkUserId = clerkUser?.id

  const fetchUser = useCallback(async () => {
    if (!clerkUserId) {
      setIsLoading(false)
      setMongoUser(null)
      setProfileMissing(false)
      return
    }

    try {
      setIsLoading(true)
      setError(null)
      setProfileMissing(false)
      
      const response = await fetch(`/api/users/${clerkUserId}`)
      
      // 404 means the account exists but has no stored profile yet, which is
      // a step to finish rather than a loading failure.
      if (response.status === 404) {
        setMongoUser(null)
        setProfileMissing(true)
        return
      }

      if (!response.ok) {
        throw new Error(`Failed to fetch user: ${response.statusText}`)
      }
      
      const userData = await response.json()
      setMongoUser(userData)
    } catch (err) {
      const errorMessage = err instanceof Error ? err.message : 'Failed to fetch user data'
      setError(errorMessage)
      console.error('Error fetching MongoDB user:', err)
    } finally {
      setIsLoading(false)
    }
  }, [clerkUserId])

  useEffect(() => {
    if (isLoaded) {
      fetchUser()
    }
  }, [isLoaded, fetchUser])

  const refetch = useCallback(() => {
    fetchUser()
  }, [fetchUser])

  return {
    user: mongoUser,
    isLoading: !isLoaded || isLoading,
    error,
    profileMissing,
    refetch
  }
}