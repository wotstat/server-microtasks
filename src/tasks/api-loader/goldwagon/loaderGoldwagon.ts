import { clickhouse } from '@/db'

const ONE_SECOND = 1000
const ONE_MINUTE = 60 * ONE_SECOND

const skipUntilByRegion = new Map<string, number>()

function handleError(region: string, error: unknown) {
  skipUntilByRegion.set(region, Date.now() + ONE_MINUTE)

  if (typeof error === 'string' && (error.includes('event_expired') || error.includes('event_not_started'))) return
  if (region === 'RPT' && error instanceof Error && 'code' in error && error.code === 'CERT_HAS_EXPIRED') return
  console.error(`Error loading goldwagon balance for region ${region}:`, error)
}

export async function load(region: string, baseUrl: string) {
  if (region != 'RU' && region != 'RPT') return

  if (skipUntilByRegion.has(region) && skipUntilByRegion.get(region)! > Date.now()) return

  let balance: number
  try {
    const response = await fetch(`${baseUrl}/goldwagon/api/balance`)
    if (!response.ok) return handleError(region, await response.text())

    const data = await response.json() as { balance: number } | { error: string }
    if ('error' in data) return handleError(region, data.error)
    balance = data.balance
  } catch (error) {
    return handleError(region, error)
  }

  await clickhouse.insert({
    table: 'WOT.GoldWagonHistory',
    values: [{
      region,
      balance,
      dateTime: Date.now() / 1000
    }],
    format: 'JSONEachRow'
  })
}
