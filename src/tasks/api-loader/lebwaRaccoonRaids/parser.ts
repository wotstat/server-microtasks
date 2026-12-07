import { customizations, goodies, items, lootboxes, vehicles } from './catalog'

type RaidResource = {
  kind: string;
  tag: string;
  amount: string;
  time: number;
  value: number;
  variant: string;
};

const slotCurrencies = ['gold', 'credits', 'crystal', 'freeXP', 'equipCoin']
const rewardCurrencies = [...slotCurrencies, 'xp', 'tankmenXP', 'eventCoin', 'bpcoin']
const fragmentTag = 'nyLootboxFragment'
const scalarRewards = new Map<string, readonly [kind: string, tag: string]>([
  ...rewardCurrencies.map(tag => [tag, ['currency', tag]] as const),
  ['premium', ['resource', 'premium']],
  ['premium_plus', ['resource', 'premiumPlus']],
  ['premium_vip', ['resource', 'premiumVip']],
  ['slots', ['resource', 'slots']],
  ['berths', ['resource', 'berths']],
  [fragmentTag, ['token', fragmentTag]],
])

// Currency.ALL in the RU client defines the order of the compensation tuple.
const moneyCurrencies = ['credits', 'gold', 'crystal', 'eventCoin', 'bpcoin', 'equipCoin']
const rentUnits = ['time', 'wins', 'battles', 'days']

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function record(value: unknown, field: string): Record<string, unknown> {
  if (!isRecord(value)) throw new Error(`Invalid ${field}`)
  return value
}

function list(value: unknown, field: string): unknown[] {
  if (!Array.isArray(value)) throw new Error(`Invalid ${field}`)
  return value
}

function isUInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

function isPositiveUInt32(value: unknown): value is number {
  return isUInt(value) && value > 0 && value <= 0xffffffff
}

function count(value: unknown, field: string): number {
  const amount = isRecord(value) ? value.count : value
  if (!isUInt(amount)) throw new Error(`Invalid count for ${field}`)
  return amount
}

function utcTimestamp(value: unknown) {
  if (typeof value !== 'string') return null
  if (!/^\d{4}-\d{2}-\d{2}[T ]\d{2}:\d{2}:\d{2}(\.\d+)?(Z|[+-]\d{2}:\d{2})?$/.test(value)) return null

  const hasOffset = /(?:Z|[+-]\d{2}:\d{2})$/.test(value)
  const timestamp = Date.parse(hasOffset ? value : `${value}Z`)
  if (!Number.isFinite(timestamp)) return null
  return new Date(timestamp).toISOString().slice(0, -1).replace('T', ' ')
}

function resource(kind: string, tag: string, amount: number, time = 0, value = 0, variant = ''): RaidResource {
  return { kind, tag, amount: String(amount), time, value, variant }
}

function listedResource(field: string, id: string, amount: number): RaidResource {
  switch (field) {
    case 'items':
    case 'crewBooks': {
      const item = items.get(id)
      if (!item) break
      const [kind, tag] = item
      return resource(kind, tag, amount)
    }
    case 'goodies': {
      const goodie = goodies.get(id)
      if (!goodie) break
      const [kind, tag, time, value, variant] = goodie
      return resource(kind, tag, amount, time, value, variant)
    }
    case 'tokens':
    case 'lootBoxToken':
    case 'tmanToken': {
      if (id === fragmentTag) return resource('token', id, amount)

      const lootbox = lootboxes.get(id)
      if (lootbox) return resource('lootbox', lootbox, amount)

      const parts = id.split(':')
      const recruitTag = parts[9]
      if (parts[0] !== 'tman_template' || parts.length !== 11 || !recruitTag) break
      return resource('recruit', recruitTag, amount)
    }
    case 'currencies': return resource('currency', id, amount)
    case 'entitlements': return resource('entitlement', id, amount)
  }
  throw new Error(`Unknown ${field} ID ${id}`)
}

function parseSlot(value: unknown): RaidResource {
  const slot = record(value, 'slot')
  const options = Object.entries(record(slot.bonus, 'slot bonus'))
  if (options.length !== 1) throw new Error('Expected one ingredient per slot')
  const [field, raw] = options[0]

  if (slotCurrencies.includes(field)) return resource('currency', field, count(raw, field))
  if (!['items', 'goodies', 'tokens'].includes(field)) throw new Error(`Unknown ingredient field ${field}`)

  const entries = Object.entries(record(raw, field))
  if (entries.length !== 1) throw new Error('Expected one ingredient per slot')

  const [id, valueWithCount] = entries[0]
  const ingredient = listedResource(field, id, count(valueWithCount, field))
  if (field === 'tokens') ingredient.kind = 'token'
  return ingredient
}

function addTotal(totals: Map<string, RaidResource>, reward: RaidResource) {
  const { kind, tag, amount, variant } = reward
  const key = JSON.stringify([kind, tag, variant])
  const previous = totals.get(key)

  if (!previous) {
    totals.set(key, reward)
    return
  }
  previous.amount = String(BigInt(previous.amount) + BigInt(amount))
}

function addCompensation(
  totals: Map<string, RaidResource>,
  kind: string,
  tag: string,
  variant: string,
  rawMoney: unknown,
  quantity: number,
) {
  const entries = (() => {
    if (!Array.isArray(rawMoney)) return Object.entries(record(rawMoney, 'compensation'))
    if (rawMoney.length > moneyCurrencies.length) throw new Error('Unknown compensation currency')
    return rawMoney.map((amount: unknown, index) => [moneyCurrencies[index], amount] as const)
  })()

  for (const [currency, value] of entries) {
    if (!moneyCurrencies.includes(currency)) throw new Error(`Unknown compensation currency ${currency}`)
    const amount = count(value, currency) * quantity
    if (!isUInt(amount)) throw new Error(`Invalid compensation for ${currency}`)
    if (amount > 0) addTotal(totals, resource(kind, tag, amount, 0, 0, `${variant}:${currency}`))
  }
}

function parseVehicles(value: unknown, rewards: RaidResource[], totals: Map<string, RaidResource>) {
  const batches = Array.isArray(value) ? value : [value]

  for (const batch of batches) {
    for (const [id, raw] of Object.entries(record(batch, 'vehicles'))) {
      const tag = vehicles.get(id.replace(/^-/, ''))
      if (!tag) throw new Error(`Unknown vehicle ID ${id}`)

      const vehicle = record(raw, 'vehicle')
      const quantity = count(vehicle.compensatedNumber ?? 1, 'compensated vehicle')
      if (quantity > 0 && (vehicle.rentCompensation || vehicle.customCompensation)) {
        if (vehicle.rentCompensation) addCompensation(totals, 'vehicleCompensation', tag, 'rent', vehicle.rentCompensation, quantity)
        if (vehicle.customCompensation) addCompensation(totals, 'vehicleCompensation', tag, 'normal', vehicle.customCompensation, quantity)
        continue
      }

      if (id.startsWith('-')) {
        rewards.push(resource('removedVehicle', tag, 1))
        continue
      }
      if (!vehicle.rent) {
        rewards.push(resource('vehicle', tag, 1))
        continue
      }

      const rent = record(vehicle.rent, 'vehicle rent')
      const unit = rentUnits.find(key => rent[key])
      if (!unit) throw new Error('Unknown vehicle rent duration')
      rewards.push(resource('rentedVehicle', tag, count(rent[unit], unit), 0, 0, unit))
    }
  }
}

function parseCustomizations(value: unknown, rewards: RaidResource[], totals: Map<string, RaidResource>) {
  for (const raw of list(value, 'customizations')) {
    const item = record(raw, 'customization')
    if (item.boundToCurrentVehicle) continue

    const type = typeof item.custType === 'string' ? item.custType.split(':')[0] : ''
    if (!isUInt(item.id)) throw new Error('Invalid customization ID')
    const tag = customizations.get(`${type}:${item.id}`)
    if (!tag) throw new Error(`Unknown customization ${type}:${item.id}`)

    const amount = count(item.value, 'customization')
    if (amount > 0) rewards.push(resource('customization', tag, amount, 0, 0, 'projectionDecal'))

    if (!item.customCompensation) continue
    const quantity = count(item.compensatedNumber ?? 1, 'compensated customization')
    addCompensation(totals, 'itemCompensation', tag, 'projectionDecal', item.customCompensation, quantity)
  }
}

function parseRewards(value: unknown): RaidResource[] {
  const rewards: RaidResource[] = []
  const totals = new Map<string, RaidResource>()

  for (const raw of list(value, 'rewards')) {
    for (const [field, value] of Object.entries(record(raw, 'reward'))) {
      if (field === 'version') continue

      const scalar = scalarRewards.get(field)
      if (scalar) {
        const [kind, tag] = scalar
        const amount = count(value, field)
        if (amount > 0) addTotal(totals, resource(kind, tag, amount))
        continue
      }

      if (field === 'vehicles') {
        parseVehicles(value, rewards, totals)
        continue
      }
      if (field === 'customizations') {
        parseCustomizations(value, rewards, totals)
        continue
      }

      for (const [id, rawAmount] of Object.entries(record(value, field))) {
        const amount = count(rawAmount, field)
        const reward = listedResource(field, id, amount)
        if (amount === 0) continue
        if (reward.kind === 'token' && reward.tag === fragmentTag) addTotal(totals, reward)
        else rewards.push(reward)
      }
    }
  }
  return rewards.concat([...totals.values()])
}

export function parseRaid(value: unknown, exportedAt: string) {
  if (!isRecord(value)) return null

  const { account_id: accountDBID, start_time: startTime, duration: primaryDurationSeconds } = value
  if (!isUInt(accountDBID) || accountDBID === 0) return null
  if (!isPositiveUInt32(startTime) || !isPositiveUInt32(primaryDurationSeconds)) return null
  const createdAt = utcTimestamp(value.created_at)
  if (!createdAt) return null

  const report = {
    accountDBID,
    startTime,
    createdAt,
    exportedAt,
    primaryDurationSeconds,
    rawString: JSON.stringify(value),
  }

  try {
    const slots = list(value.slots, 'slots')
    if (slots.length !== 3) throw new Error('Expected three slots')
    const ingredients = slots.map(parseSlot)

    const rewards = parseRewards(value.rewards)
    if (rewards.length === 0) throw new Error('Expected at least one reward')
    return { ...report, ingredients, rewards, parseError: '' }
  } catch (error) {
    if (!(error instanceof Error)) throw error
    return { ...report, ingredients: [], rewards: [], parseError: error.message }
  }
}

export function parseExport(value: unknown) {
  const payload = record(value, 'Lebwa export')
  const raids = list(payload.raids, 'Lebwa export raids')
  const exportedAt = utcTimestamp(payload.generated_at)
  if (!exportedAt || raids.length !== payload.count) throw new Error('Invalid Lebwa export metadata')
  return { raids, exportedAt }
}
