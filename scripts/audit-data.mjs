import { readFileSync } from 'node:fs'

const CORPUS_PATH = new URL('../data/pursue-records.json', import.meta.url)
const OFFICIAL_PAGE = 'https://www.war.gov/ufo/'
const ALLOWED_MEDIA_TYPES = new Set(['video', 'image', 'pdf'])
const ALLOWED_HOSTS = new Set(['www.war.gov', 'www.dvidshub.net'])

const corpus = JSON.parse(readFileSync(CORPUS_PATH, 'utf8'))

const normalize = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/https?:\/\//g, '')
    .replace(/[^a-z0-9]+/g, ' ')
    .trim()

const hostOf = (value) => {
  try {
    return new URL(value).hostname
  } catch {
    return ''
  }
}

const errors = []
const records = corpus.records ?? []
const uniqueRecords = records.filter((record) => !record.duplicateOf)
const duplicateRows = records.filter((record) => record.duplicateOf)

if (corpus.sourceUrl !== OFFICIAL_PAGE) {
  errors.push(`Expected official source page ${OFFICIAL_PAGE}, found ${corpus.sourceUrl}`)
}

if (corpus.sourceRows !== records.length) {
  errors.push(`sourceRows=${corpus.sourceRows} does not match records.length=${records.length}`)
}

if (records.length !== 158) {
  errors.push(`Expected current official rendered row count of 158, found ${records.length}`)
}

if (corpus.uniqueRecords !== uniqueRecords.length) {
  errors.push(`uniqueRecords=${corpus.uniqueRecords} does not match non-duplicate count=${uniqueRecords.length}`)
}

const ids = new Set()
const canonicalUniqueKeys = new Set()

for (const record of records) {
  if (ids.has(record.recordId)) {
    errors.push(`${record.recordId}: duplicate recordId`)
  }
  ids.add(record.recordId)

  if (!ALLOWED_MEDIA_TYPES.has(record.mediaType)) {
    errors.push(`${record.recordId}: invalid mediaType ${record.mediaType}`)
  }

  if (!record.title || !record.agency || !record.officialSourceUrl || !record.previewUrl) {
    errors.push(`${record.recordId}: missing title, agency, officialSourceUrl, or previewUrl`)
  }

  const sourceHost = hostOf(record.officialSourceUrl)
  const previewHost = hostOf(record.previewUrl)

  if (!ALLOWED_HOSTS.has(sourceHost)) {
    errors.push(`${record.recordId}: officialSourceUrl host is not allowed: ${sourceHost}`)
  }

  if (!ALLOWED_HOSTS.has(previewHost)) {
    errors.push(`${record.recordId}: previewUrl host is not allowed: ${previewHost}`)
  }

  if (record.sourceProvenance?.metadataSource !== OFFICIAL_PAGE) {
    errors.push(`${record.recordId}: metadataSource does not trace to ${OFFICIAL_PAGE}`)
  }

  if (!record.duplicateOf) {
    const key = [normalize(record.title), normalize(record.officialSourceUrl), record.mediaType].join('|')
    if (canonicalUniqueKeys.has(key)) {
      errors.push(`${record.recordId}: duplicate unique title/source/media key`)
    }
    canonicalUniqueKeys.add(key)
  } else if (!ids.has(record.duplicateOf)) {
    errors.push(`${record.recordId}: duplicateOf points to an unknown earlier record ${record.duplicateOf}`)
  }
}

const byMediaType = uniqueRecords.reduce(
  (counts, record) => ({
    ...counts,
    [record.mediaType]: counts[record.mediaType] + 1,
  }),
  { video: 0, image: 0, pdf: 0 },
)

for (const mediaType of ALLOWED_MEDIA_TYPES) {
  if (byMediaType[mediaType] < 5) {
    errors.push(`${mediaType}: expected at least 5 unique records for ranked top-five display`)
  }
}

const report = {
  sourceUrl: corpus.sourceUrl,
  sourceRows: records.length,
  uniqueRecords: uniqueRecords.length,
  duplicateRows: duplicateRows.length,
  byMediaType,
}

if (errors.length) {
  console.error(JSON.stringify({ ...report, errors }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify(report, null, 2))
