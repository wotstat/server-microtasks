type RaidResource = [string, string, string, number, number, string]
type RaidBuckets = Record<string, number>

export type RecipeOutcome = {
  rewards: RaidResource[]
  outcomeRaids: number
  raidsByDay: RaidBuckets
  raidsByMinute: RaidBuckets
}

type RaidSeries = [start: number, raids: number][][]
type ChanceSample = { counts: number[], total: number }
type Comparison = { changedAt: number, confirmed: boolean, before: ChanceSample, after: ChanceSample }

const daySeconds = 86400
const comparisonWindow = 2 * daySeconds
const minimumRaids = 50
const minimumExpectedOutcomes = 5
const minimumZ = 4
const moscowDay = new Intl.DateTimeFormat('sv-SE', { dateStyle: 'short', timeZone: 'Europe/Moscow' })

function dayStart(day: string) {
  return Date.parse(`${day}T00:00:00+03:00`) / 1000
}

function sample(series: RaidSeries, from: number, to: number): ChanceSample {
  const counts = series.map(outcome => {
    let count = 0
    for (const [start, raids] of outcome) if (start >= from && start < to) count += raids
    return count
  })
  return { counts, total: counts.reduce((total, count) => total + count, 0) }
}

function changeScore(before: ChanceSample, after: ChanceSample) {
  if (before.total < minimumRaids || after.total < minimumRaids) return 0

  let score = 0
  for (const [idx, beforeRaids] of before.counts.entries()) {
    const afterRaids = after.counts[idx]
    const difference = Math.abs(afterRaids / after.total - beforeRaids / before.total)
    const pooled = (beforeRaids + afterRaids) / (before.total + after.total)
    if (Math.min(pooled, 1 - pooled) * Math.min(before.total, after.total) < minimumExpectedOutcomes) continue

    const error = Math.sqrt(pooled * (1 - pooled) * (1 / before.total + 1 / after.total))
    score = Math.max(score, difference / error)
  }
  return score
}

function findDetectedChange(outcomes: readonly RecipeOutcome[], lastConfirmed: number, now: number): Comparison | undefined {
  const today = dayStart(moscowDay.format(now * 1000))
  const daily: RaidSeries = outcomes.map(({ raidsByDay }) =>
    Object.entries(raidsByDay).map(([day, count]) => [dayStart(day), count]))

  const boundaries = new Set<number>()
  for (const outcome of daily) {
    for (const [day] of outcome) {
      if (day > today) continue
      boundaries.add(day - daySeconds)
      boundaries.add(day)
      boundaries.add(day + daySeconds)
      boundaries.add(day + comparisonWindow)
    }
  }

  // Adjacent signals can come from the same shift. Take the strongest split in the latest cluster.
  let latestSignal = 0
  let best: { score: number, change: Comparison } | undefined
  for (const changedAt of [...boundaries].sort((a, b) => b - a)) {
    if (changedAt >= today || changedAt < lastConfirmed + comparisonWindow) continue
    if (latestSignal && latestSignal - changedAt > daySeconds) break

    const before = sample(daily, changedAt - comparisonWindow, changedAt)
    const after = sample(daily, changedAt, Math.min(changedAt + comparisonWindow, today + daySeconds))
    const score = changeScore(before, after)
    if (score < minimumZ) continue

    latestSignal = changedAt
    if (!best || score > best.score) best = { score, change: { changedAt, confirmed: false, before, after } }
  }
  return best?.change
}

function findConfirmedChange(outcomes: readonly RecipeOutcome[], confirmedDates: readonly number[], now: number): Comparison | undefined {
  if (!confirmedDates.length) return

  const minutes: RaidSeries = outcomes.map(({ raidsByMinute }) =>
    Object.entries(raidsByMinute).map(([minute, count]) => [Number(minute), count]))
  const dates = confirmedDates.filter(date => date <= now).sort((a, b) => b - a)
  for (const [index, changedAt] of dates.entries()) {
    const before = sample(minutes, Math.max(changedAt - comparisonWindow, dates[index + 1] ?? 0), changedAt)
    const after = sample(minutes, changedAt, dates[index - 1] ?? now + 1)
    if (before.total >= minimumRaids && after.total >= minimumRaids) return { changedAt, confirmed: true, before, after }
  }
}

export function findRecipeChange(recipeId: string, outcomes: readonly RecipeOutcome[], confirmedDates: readonly number[], now: number) {
  if (outcomes.length < 2 || outcomes.reduce((total, outcome) => total + outcome.outcomeRaids, 0) < 2 * minimumRaids) return

  const confirmed = findConfirmedChange(outcomes, confirmedDates, now)
  const change = findDetectedChange(outcomes, confirmed?.changedAt ?? 0, now) ?? confirmed
  if (!change) return

  return {
    recipeId,
    changedAt: change.changedAt,
    confirmed: change.confirmed,
    beforeTotal: change.before.total,
    afterTotal: change.after.total,
    confirmedTotal: confirmed?.after.total ?? 0,
    outcomes: outcomes.map(({ rewards }, idx) => ({
      rewards,
      beforeRaids: change.before.counts[idx],
      afterRaids: change.after.counts[idx],
      confirmedRaids: confirmed?.after.counts[idx] ?? 0,
    })),
  }
}
