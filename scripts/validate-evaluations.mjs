import { readFileSync } from 'node:fs'

const CORPUS_PATH = new URL('../data/pursue-records.json', import.meta.url)
const EVALUATIONS_PATH = new URL('../data/evaluations/release-01-evaluations.json', import.meta.url)
const CLAIM_IDS = ['aliens_exist', 'aliens_contact_humans', 'aliens_watching_us_now']
const AGENTS = {
  video: 'video-agent',
  image: 'image-agent',
  pdf: 'pdf-agent',
}
const ALLOWED_HOSTS = new Set(['www.war.gov', 'www.dvidshub.net'])

const readJson = (url) => JSON.parse(readFileSync(url, 'utf8'))

const corpus = readJson(CORPUS_PATH)
const bundle = readJson(EVALUATIONS_PATH)
const uniqueRecords = (corpus.records ?? []).filter((record) => !record.duplicateOf)
const evaluations = bundle.evaluations ?? []
const errors = []

const hostOf = (value) => {
  try {
    return new URL(value).hostname
  } catch {
    return ''
  }
}

const extensionOf = (value) => {
  try {
    return new URL(value).pathname.toLowerCase().match(/\.[a-z0-9]+$/)?.[0] ?? ''
  } catch {
    return ''
  }
}

const hasText = (value) => typeof value === 'string' && value.trim().length > 0
const byRecordId = new Map(uniqueRecords.map((record) => [record.recordId, record]))
const evalsByRecordId = new Map()

for (const evaluation of evaluations) {
  const group = evalsByRecordId.get(evaluation.recordId) ?? []
  group.push(evaluation)
  evalsByRecordId.set(evaluation.recordId, group)
}

for (const record of uniqueRecords) {
  const group = evalsByRecordId.get(record.recordId) ?? []
  if (group.length !== 1) {
    errors.push(`${record.recordId}: expected exactly one evaluation, found ${group.length}`)
  }
}

for (const evaluation of evaluations) {
  const record = byRecordId.get(evaluation.recordId)

  if (!record) {
    errors.push(`${evaluation.recordId}: evaluation has no matching unique record`)
    continue
  }

  if (evaluation.mediaType !== record.mediaType) {
    errors.push(`${evaluation.recordId}: evaluation mediaType ${evaluation.mediaType} does not match corpus ${record.mediaType}`)
  }

  if (evaluation.agent !== AGENTS[record.mediaType]) {
    errors.push(`${evaluation.recordId}: expected ${AGENTS[record.mediaType]}, found ${evaluation.agent}`)
  }

  if (evaluation.reviewStatus !== 'complete') {
    errors.push(`${evaluation.recordId}: reviewStatus must be complete, found ${evaluation.reviewStatus}`)
  }

  if (!Number.isFinite(evaluation.evidenceRichness) || evaluation.evidenceRichness < 1 || evaluation.evidenceRichness > 10) {
    errors.push(`${evaluation.recordId}: invalid evidenceRichness ${evaluation.evidenceRichness}`)
  }

  const reviewed = evaluation.sourceUrlsReviewed ?? []
  if (!reviewed.includes(record.officialSourceUrl)) {
    errors.push(`${evaluation.recordId}: sourceUrlsReviewed does not include officialSourceUrl`)
  }

  for (const url of reviewed) {
    if (!ALLOWED_HOSTS.has(hostOf(url))) {
      errors.push(`${evaluation.recordId}: non-official source URL reviewed ${url}`)
    }
  }

  if (reviewed.length !== 1) {
    errors.push(`${evaluation.recordId}: expected exactly one reviewed media source URL, found ${reviewed.length}`)
  }

  if (record.mediaType === 'pdf') {
    if (evaluation.pagesReviewed?.start !== 1 || evaluation.pagesReviewed?.end !== 10) {
      errors.push(`${evaluation.recordId}: PDF pagesReviewed must be { start: 1, end: 10 }`)
    }
    if (hostOf(reviewed[0]) !== 'www.war.gov' || extensionOf(reviewed[0]) !== '.pdf') {
      errors.push(`${evaluation.recordId}: PDF agent must review only the official war.gov PDF URL`)
    }
  } else if (evaluation.pagesReviewed !== null) {
    errors.push(`${evaluation.recordId}: non-PDF pagesReviewed must be null`)
  }

  if (record.mediaType === 'video' && !(hostOf(reviewed[0]) === 'www.dvidshub.net' && reviewed[0].includes('/video/'))) {
    errors.push(`${evaluation.recordId}: video agent must review only the official DVIDS video URL`)
  }

  if (
    record.mediaType === 'image' &&
    !(hostOf(reviewed[0]) === 'www.war.gov' && ['.jpg', '.jpeg', '.png', '.webp'].includes(extensionOf(reviewed[0])))
  ) {
    errors.push(`${evaluation.recordId}: image agent must review only the official war.gov image URL`)
  }

  for (const claimId of CLAIM_IDS) {
    const score = evaluation.scores?.[claimId]
    if (!score) {
      errors.push(`${evaluation.recordId}: missing score for ${claimId}`)
      continue
    }

    if (!Number.isInteger(score.score) || score.score < 1 || score.score > 10) {
      errors.push(`${evaluation.recordId}: ${claimId} score must be integer 1-10`)
    }

    if (!hasText(score.rationale)) {
      errors.push(`${evaluation.recordId}: ${claimId} missing rationale`)
    }

    if (!Array.isArray(score.caveats) || score.caveats.length === 0 || score.caveats.some((item) => !hasText(item))) {
      errors.push(`${evaluation.recordId}: ${claimId} missing caveats`)
    }

    if (
      !Array.isArray(score.possibleExplanations) ||
      score.possibleExplanations.length === 0 ||
      score.possibleExplanations.some((item) => !hasText(item))
    ) {
      errors.push(`${evaluation.recordId}: ${claimId} missing possibleExplanations`)
    }
  }
}

const serialized = JSON.stringify(bundle).toLowerCase()
if (serialized.includes('calibrated probability') || serialized.includes('probability proxy')) {
  errors.push('Evaluation bundle contains prototype probability wording')
}

const byMediaType = evaluations.reduce(
  (counts, evaluation) => ({
    ...counts,
    [evaluation.mediaType]: counts[evaluation.mediaType] + 1,
  }),
  { video: 0, image: 0, pdf: 0 },
)

const report = {
  uniqueRecords: uniqueRecords.length,
  evaluations: evaluations.length,
  byMediaType,
  claimsPerEvaluation: CLAIM_IDS.length,
}

if (errors.length) {
  console.error(JSON.stringify({ ...report, errors }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify(report, null, 2))
