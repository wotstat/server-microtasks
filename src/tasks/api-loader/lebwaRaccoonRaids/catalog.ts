import vehicleCatalog from './vehicleTags.ru.json'

// RU 1.47 (#2333) item definitions and the tags emitted by OnRaccoonRaidReward.
export const items = new Map<string, readonly [kind: 'item' | 'crewBook', tag: string]>([
  ['286', ['crewBook', 'brochure:ussr']],
  ['11257', ['item', 'deluxImprovedConfiguration']],
  ['11513', ['item', 'deluxImprovedVentilation']],
  ['12025', ['item', 'deluxCoatedOptics']],
  ['12281', ['item', 'deluxAimingStabilizer']],
  ['12537', ['item', 'deluxEnhancedAimDrives']],
  ['15390', ['crewBook', 'personalBook']],
  ['15646', ['crewBook', 'universalBook']],
  ['15902', ['crewBook', 'universalGuide']],
  ['16158', ['crewBook', 'universalBrochure']],
  ['26619', ['item', 'improvedConfigurationBattleBooster']],
  ['26875', ['item', 'improvedVentilationBattleBooster']],
  ['27131', ['item', 'rammerBattleBooster']],
  ['27387', ['item', 'coatedOpticsBattleBooster']],
  ['27643', ['item', 'aimingStabilizerBattleBooster']],
  ['27899', ['item', 'enhancedAimDrivesBattleBooster']],
  ['28155', ['item', 'camouflageBattleBooster']],
  ['28411', ['item', 'smoothTurretBattleBooster']],
  ['28667', ['item', 'virtuosoBattleBooster']],
  ['28921', ['item', 'deluxeExtraHealthReserve']],
  ['28923', ['item', 'smoothDrivingBattleBooster']],
  ['29179', ['item', 'fireFightingBattleBooster']],
  ['29435', ['item', 'sixthSenseBattleBooster']],
  ['29691', ['item', 'rancorousBattleBooster']],
  ['29947', ['item', 'pedantBattleBooster']],
  ['30203', ['item', 'lastEffortBattleBooster']],
  ['38649', ['item', 'modernizedAimDrivesAimingStabilizer1']],
  ['38905', ['item', 'modernizedAimDrivesAimingStabilizer2']],
  ['39161', ['item', 'modernizedAimDrivesAimingStabilizer3']],
  ['39417', ['item', 'modernizedTurbochargerRotationMechanism1']],
  ['39673', ['item', 'modernizedTurbochargerRotationMechanism2']],
  ['39929', ['item', 'modernizedTurbochargerRotationMechanism3']],
  ['40185', ['item', 'modernizedExtraHealthReserveAntifragmentationLining1']],
  ['40441', ['item', 'modernizedExtraHealthReserveAntifragmentationLining2']],
  ['40697', ['item', 'modernizedExtraHealthReserveAntifragmentationLining3']],
  ['40953', ['item', 'modernizedDamageVentilation1']],
  ['41209', ['item', 'modernizedDamageVentilation2']],
  ['41465', ['item', 'modernizedDamageVentilation3']],
  ['41721', ['item', 'modernizedTankRammerSights1']],
  ['41977', ['item', 'modernizedTankRammerSights2']],
  ['42233', ['item', 'modernizedTankRammerSights3']],
  ['51963', ['item', 'turbochargerBattleBooster']],
  ['52219', ['item', 'improvedSightsBattleBooster']],
  ['52475', ['item', 'additInvisibilityDeviceBattleBooster']],
  ['52731', ['item', 'xpDirectivesBattleBooster1']],
  ['52987', ['item', 'creditsDirectivesBattleBooster1']],
  ['53243', ['item', 'comboXpDirectivesBattleBooster1']],
  ['53499', ['item', 'xpDirectivesBattleBooster2']],
  ['54011', ['item', 'creditsDirectivesBattleBooster2']],
  ['54523', ['item', 'comboXpDirectivesBattleBooster2']],
])

export const goodies = new Map<string, readonly [kind: 'booster' | 'equip', tag: string, time: number, value: number, variant: string]>([
  ['12852', ['equip', 'demountKit', 0, 0, 'common']],
  ['13461', ['equip', 'recertificationForm', 0, 0, '']],
  ['121001', ['booster', 'booster_xp', 3600, 100, '']],
  ['121002', ['booster', 'booster_credits', 3600, 50, '']],
  ['121005', ['booster', 'booster_free_xp_and_crew_xp', 3600, 300, '']],
])

export const lootboxes = new Map([
  ['lootBox:400061', 'mtl_1_43'],
  ['lootBox:400091', 'ny_2027_big'],
  ['lootBox:400092', 'ny_2027_tanks'],
])

export const vehicles: ReadonlyMap<string, string> = new Map(Object.entries(vehicleCatalog.tags))

export const customizations = new Map([
  ['projection_decal:31541', '#vehicle_customization:NY27_Decal_06_147/name'],
  ['projection_decal:31542', '#vehicle_customization:NY27_Decal_07_147/name'],
  ['projection_decal:31543', '#vehicle_customization:NY27_Decal_08_147/name'],
])
