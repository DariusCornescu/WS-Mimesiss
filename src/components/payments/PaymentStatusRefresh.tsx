'use client'

import { useRouter } from 'next/navigation'
import { useEffect, useState } from 'react'

export default function PaymentStatusRefresh() {
  const router = useRouter()
  const [automatic, setAutomatic] = useState(true)

  useEffect(() => {
    let attempts = 0
    const timer = window.setInterval(() => {
      router.refresh()
      attempts += 1
      if (attempts >= 15) {
        window.clearInterval(timer)
        setAutomatic(false)
      }
    }, 4000)
    return () => window.clearInterval(timer)
  }, [router])

  return (
    <button
      type="button"
      onClick={() => router.refresh()}
      className="btn-secondary w-full"
    >
      {automatic ? 'Verifică acum' : 'Verifică din nou'}
    </button>
  )
}
