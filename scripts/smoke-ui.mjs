import { readFileSync } from 'node:fs'

const APP_PATH = new URL('../src/App.tsx', import.meta.url)
const CORPUS_PATH = new URL('../data/pursue-records.json', import.meta.url)
const EVALUATIONS_PATH = new URL('../data/evaluations/release-01-evaluations.json', import.meta.url)
const SYNTHESIS_PATH = new URL('../data/evaluations/release-01-synthesis.json', import.meta.url)
const CLAIM_IDS = ['aliens_exist', 'aliens_contact_humans', 'aliens_watching_us_now']
const MEDIA_TYPES = ['video', 'image', 'pdf']

const appSource = readFileSync(APP_PATH, 'utf8')
const corpus = JSON.parse(readFileSync(CORPUS_PATH, 'utf8'))
const bundle = JSON.parse(readFileSync(EVALUATIONS_PATH, 'utf8'))
const synthesis = JSON.parse(readFileSync(SYNTHESIS_PATH, 'utf8'))
const errors = []

const requireSource = (pattern, message) => {
  if (!pattern.test(appSource)) errors.push(message)
}

requireSource(/from '..\/data\/pursue-records\.json'/, 'App must import saved corpus JSON')
requireSource(/from '..\/data\/evaluations\/release-01-evaluations\.json'/, 'App must import saved evaluation JSON')
requireSource(/from '..\/data\/evaluations\/release-01-synthesis\.json'/, 'App must import saved synthesis JSON')
requireSource(/function rankRecords[\s\S]*scoreFor\(b, claim\) - scoreFor\(a, claim\)/, 'rankRecords must sort by active saved score')
requireSource(/function ScoreTriplet/, 'Evidence cards must render all three question scores')
requireSource(/synthesis\.scoreMatrix/, 'Findings/support UI must use synthesis JSON score matrix')
requireSource(/synthesis\.timeTrend/, 'Findings UI must use synthesis JSON time trend')

if (/derivedScores|featuredRecords|probabilityProxy|uapObservationSupport/.test(appSource)) {
  errors.push('App still contains prototype scoring identifiers')
}

if (/\bprobability\b/i.test(appSource)) {
  errors.push('App still uses probability wording')
}

const recordsById = new Map(corpus.records.filter((record) => !record.duplicateOf).map((record) => [record.recordId, record]))
const evaluationsById = new Map(bundle.evaluations.map((evaluation) => [evaluation.recordId, evaluation]))

for (const mediaType of MEDIA_TYPES) {
  for (const claimId of CLAIM_IDS) {
    const ranked = [...recordsById.values()]
      .filter((record) => record.mediaType === mediaType)
      .map((record) => ({ record, evaluation: evaluationsById.get(record.recordId) }))
      .sort((a, b) => {
        const scoreDiff = b.evaluation.scores[claimId].score - a.evaluation.scores[claimId].score
        if (scoreDiff !== 0) return scoreDiff
        const richnessDiff = b.evaluation.evidenceRichness - a.evaluation.evidenceRichness
        if (richnessDiff !== 0) return richnessDiff
        return a.record.title.localeCompare(b.record.title)
      })
      .slice(0, 5)

    if (ranked.length !== 5) {
      errors.push(`${claimId}/${mediaType}: expected five ranked UI cards`)
    }

    const synthesisIds = (synthesis.topEvidence[claimId]?.[mediaType] ?? []).map((item) => item.recordId)
    const rankedIds = ranked.map((item) => item.record.recordId)
    if (synthesisIds.length !== 5 || synthesisIds.some((id, index) => id !== rankedIds[index])) {
      errors.push(`${claimId}/${mediaType}: synthesis top evidence does not match UI ranking order`)
    }

    for (const item of ranked) {
      for (const visibleClaim of CLAIM_IDS) {
        if (!item.evaluation.scores[visibleClaim]) {
          errors.push(`${item.record.recordId}: top card missing ${visibleClaim} score`)
        }
      }
    }
  }
}

const report = {
  checkedClaims: CLAIM_IDS.length,
  checkedMediaTypes: MEDIA_TYPES.length,
  topCardsPerClaimMediaType: 5,
}

if (errors.length) {
  console.error(JSON.stringify({ ...report, errors }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify(report, null, 2))
