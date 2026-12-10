import { clickhouse } from '@/db'
import { confirmedRecipeChanges } from './confirmedRecipeChanges'
import { findRecipeChange, type RecipeOutcome } from './findRecipeChange'

const season = 'ny27'
const pollInterval = 60 * 60 * 1000

type RecipeOutcomeRow = RecipeOutcome & { region: string, recipeId: string }

export async function load() {
  const startedAt = Date.now()
  const confirmedDatesByRegion = new Map<string, Map<string, number[]>>()
  const confirmedIds = new Set<string>()
  for (const change of confirmedRecipeChanges) {
    if (change.season !== season) continue
    const changedAt = Date.parse(change.changedAt) / 1000
    if (!Number.isFinite(changedAt) || changedAt % 60 !== 0) throw new Error(`Invalid recipe change date: ${change.changedAt}`)

    const datesByRecipe = confirmedDatesByRegion.get(change.region) ?? new Map<string, number[]>()
    confirmedDatesByRegion.set(change.region, datesByRecipe)
    for (const id of change.recipeIds) {
      confirmedIds.add(id)
      const dates = datesByRecipe.get(id) ?? []
      dates.push(changedAt)
      datesByRecipe.set(id, dates)
    }
  }

  const result = await clickhouse.query({
    query: `
      SELECT region, toString(recipeId) AS recipeId, outcomeRaids, raidsByDay,
          CAST(rewards AS Array(Tuple(String, String, String, Float64, Float64, String))) AS rewards,
          if(toString(recipeId) IN {confirmedIds: Array(String)}, raidsByMinute, map()) AS raidsByMinute
      FROM RaccoonRecipes.OutcomeHistory
      WHERE season = {season: String}
      QUALIFY isMastered OR NOT max(isMastered) OVER (PARTITION BY region, recipeId)
    `,
    query_params: { season, confirmedIds: [...confirmedIds] },
    format: 'JSONEachRow',
    clickhouse_settings: {
      output_format_json_quote_64bit_integers: 0,
      max_execution_time: 30,
      max_rows_to_read: '500000',
    },
  })

  const recipesByRegion = new Map<string, Map<string, RecipeOutcome[]>>()
  for await (const batch of result.stream()) {
    for (const entry of batch) {
      const row = entry.json() as RecipeOutcomeRow
      const recipes = recipesByRegion.get(row.region) ?? new Map<string, RecipeOutcome[]>()
      recipesByRegion.set(row.region, recipes)
      const outcomes = recipes.get(row.recipeId) ?? []
      outcomes.push(row)
      recipes.set(row.recipeId, outcomes)
    }
  }

  const snapshots = [...recipesByRegion].map(([region, recipes]) => ({
    region,
    season,
    calculatedAt: new Date(startedAt).toISOString(),
    changes: [...recipes].flatMap(([recipeId, outcomes]) => findRecipeChange(
      recipeId, outcomes, confirmedDatesByRegion.get(region)?.get(recipeId) ?? [], Math.floor(startedAt / 1000),
    ) ?? []),
  }))

  if (snapshots.length) {
    await clickhouse.insert({
      table: 'RaccoonRecipes.ChangeSnapshots',
      values: snapshots,
      format: 'JSONEachRow',
      clickhouse_settings: { date_time_input_format: 'best_effort' },
    })
  }

  const changes = snapshots.flatMap(snapshot => snapshot.changes)
  console.log(`[raccoon-recipe-changes] ${changes.filter(change => change.confirmed).length} confirmed, ${changes.filter(change => !change.confirmed).length} detected`)
  return { scheduleNextLoad: new Date(Date.now() + pollInterval) }
}
