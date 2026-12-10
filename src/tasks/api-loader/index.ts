import { load as loadComp7Leaderboard } from './comp7Leaderboard/leaderboard'
import { load as loadGoldwagon } from './goldwagon/loaderGoldwagon'
import { load as loadLebwaRaccoonRaids } from './lebwaRaccoonRaids'
import { load as loadRaccoonRecipeChanges } from './raccoonRecipeChanges'
import { setup as setupResourceWell } from './resourceWell'

export type LoaderResult = {
  scheduleNextLoad: Date;
}

async function loadTask(loader: () => Promise<LoaderResult>, name: string) {
  try {
    const result = await loader()
    setTimeout(() => loadTask(loader, name), result.scheduleNextLoad.getTime() - Date.now())
  } catch (error) {
    console.error(`Error loading ${name}:`, error)
    setTimeout(() => loadTask(loader, name), 30000)
  }
}

const INTERVAL_TASKS: [number, (region: string, baseUrl: string) => Promise<void>][] = [
  [1000, loadGoldwagon],
]

const REGION_URLS: Record<string, string> = {
  'RU': 'https://clientgw-ru.tanki.su',
  'RPT': 'https://clientgw-rpt.tanki.su',
  'EU': 'https://wgcg-eu.wargaming.net',
  'NA': 'https://wgcg-na.wargaming.net',
  'ASIA': 'https://wgcg-asia.wargaming.net',
  'CN': 'https://wgcg-cn360.wotgame.cn',
  'CT': 'https://wgcg-ct.wargaming.net',
}

export async function setup() {

  setupResourceWell()

  for (const [interval, task] of INTERVAL_TASKS) {
    setInterval(() => {
      for (const [region, baseUrl] of Object.entries(REGION_URLS)) {
        void task(region, baseUrl).catch(error => {
          console.error(`Error running interval task for ${region}:`, error)
        })
      }
    }, interval)
  }

  for (const [region, baseUrl] of Object.entries(REGION_URLS)) {
    await loadTask(() => loadComp7Leaderboard(region, baseUrl), `leaderboard_${region}`)
  }

  await loadTask(() => loadLebwaRaccoonRaids(), 'Lebwa raccoon raids')
  await loadTask(() => loadRaccoonRecipeChanges(), 'raccoon recipe changes')
}
