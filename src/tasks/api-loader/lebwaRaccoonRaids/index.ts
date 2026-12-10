import { clickhouse } from '@/db'
import { parseExport, parseRaid } from './parser'

const POLL_INTERVAL = 15 * 60 * 1000
const token = Bun.env.LEBWA_RACCOON_RAIDS_TOKEN

export async function load() {
  if (!token) {
    console.warn('[lebwa-raccoon-raids] LEBWA_RACCOON_RAIDS_TOKEN is not set, skipping load')
    return { scheduleNextLoad: new Date(Date.now() + POLL_INTERVAL) }
  }

  const startedAt = Date.now()
  const url = new URL('https://lebwa.tv/export-api/raccoon-raids')
  url.searchParams.set('token', token)

  // The request URL contains the credential and must stay out of error logs.
  const response = await fetch(url, {
    signal: AbortSignal.timeout(20_000),
    redirect: 'error',
    headers: { 'User-Agent': 'WotStat/server-microtasks', Accept: 'application/json' },
  }).catch(() => { throw new Error('Lebwa raid export request failed') })

  if (!response.ok) throw new Error(`Lebwa raid export returned HTTP ${response.status}`)

  const payload: unknown = await response.json().catch(() => { throw new Error('Lebwa raid export returned invalid JSON') })

  const { raids, exportedAt } = parseExport(payload)
  const reports = raids.map(raid => parseRaid(raid, exportedAt)).filter(report => report !== null)

  if (raids.length && !reports.length) throw new Error('Lebwa raid export contains no valid report keys')

  if (reports.length) {
    await clickhouse.insert({
      table: 'RaccoonRecipes.LebwaRaccoonRaidReports',
      values: reports,
      format: 'JSONEachRow',
    })

    try {
      await clickhouse.command({ query: 'system refresh view RaccoonRecipes.lebwa_raccoon_raids_mv' })
    } catch (error) {
      console.error('[lebwa-raccoon-raids] Failed to refresh LebwaRaccoonRaids after insert', error)
    }
  }

  const unresolved = reports.filter(report => report.parseError).length
  const invalid = raids.length - reports.length

  console.log(`[lebwa-raccoon-raids] export ${exportedAt} UTC, received ${raids.length}, saved ${reports.length}, unresolved ${unresolved}, invalid ${invalid}`)

  return { scheduleNextLoad: new Date(startedAt + POLL_INTERVAL) }
}
