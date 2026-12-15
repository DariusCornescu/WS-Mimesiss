import { requireRole, toAuthResponse } from '@/lib/auth'
import { getPathRoster, getRegistrationLog } from '@/lib/path-registrations'
import { buildRegistrationLogCsv, buildRosterCsv } from '@/lib/path-roster'

/**
 * CSV for the organisers, admin only. By default: who chose which PATH
 * workshop, with contact details. With `?jurnal=1`: the whole registration
 * history, every registration and removal for any workshop.
 */
export async function GET(request: Request) {
  try {
    await requireRole('admin')
  } catch (error) {
    const authResponse = toAuthResponse(error)
    if (authResponse) return authResponse
    throw error
  }

  const history = new URL(request.url).searchParams.has('jurnal')
  let csv: string
  if (history) {
    const { rows, people } = await getRegistrationLog()
    csv = buildRegistrationLogCsv(rows, people)
  } else {
    csv = buildRosterCsv(await getPathRoster())
  }
  const date = new Date().toISOString().slice(0, 10)

  // The BOM makes Excel read the file as UTF-8.
  return new Response('﻿' + csv, {
    headers: {
      'Content-Type': 'text/csv; charset=utf-8',
      'Content-Disposition': `attachment; filename="${history ? 'jurnal-inscrieri' : 'inscrieri-path'}-${date}.csv"`,
      'Cache-Control': 'no-store',
    },
  })
}
