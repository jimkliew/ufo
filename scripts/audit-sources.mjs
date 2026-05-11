import { readFileSync } from 'node:fs'

const OFFICIAL_PAGE = 'https://www.war.gov/ufo/'
const CORPUS_PATH = new URL('../data/pursue-records.json', import.meta.url)
const RAW_ROWS_PATH = new URL('../data/raw/war-gov-rendered-rows.json', import.meta.url)
const URL_MAP_PATH = new URL('../data/raw/official-source-url-map.json', import.meta.url)
const ALLOWED_HOSTS = new Set(['www.war.gov', 'www.dvidshub.net'])
const IMAGE_EXTENSIONS = new Set(['.jpg', '.jpeg', '.png', '.webp'])

const readJson = (url) => JSON.parse(readFileSync(url, 'utf8'))

const corpus = readJson(CORPUS_PATH)
const rawRows = readJson(RAW_ROWS_PATH)
const urlMap = readJson(URL_MAP_PATH)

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

const mediaTypeFromRawType = (value) => {
  if (value === '.vid') return 'video'
  if (value === '.img') return 'image'
  if (value === '.pdf') return 'pdf'
  return 'unknown'
}

const isOfficialUrl = (value) => ALLOWED_HOSTS.has(hostOf(value))

const errors = []
const warnings = []
const rows = rawRows.rows ?? []
const records = corpus.records ?? []
const mapByTitle = new Map((urlMap.entries ?? []).map((entry) => [entry.title, entry]))
const recordsByTitle = new Map(records.map((record) => [record.title, record]))

if (rawRows.sourceUrl !== OFFICIAL_PAGE) {
  errors.push(`Raw rendered rows sourceUrl is not ${OFFICIAL_PAGE}`)
}

if (corpus.sourceUrl !== OFFICIAL_PAGE) {
  errors.push(`Corpus sourceUrl is not ${OFFICIAL_PAGE}`)
}

if (rows.length !== records.length) {
  errors.push(`Rendered rows count ${rows.length} does not match corpus records count ${records.length}`)
}

if ((urlMap.entries ?? []).length !== rows.length) {
  errors.push(`URL map entries count ${urlMap.entries?.length ?? 0} does not match rendered rows count ${rows.length}`)
}

for (const row of rows) {
  const record = recordsByTitle.get(row.title)
  const mapped = mapByTitle.get(row.title)

  if (!record) {
    errors.push(`${row.title}: rendered official row is missing from corpus`)
    continue
  }

  if (!mapped) {
    errors.push(`${row.title}: rendered official row is missing from official-source URL map`)
    continue
  }

  const expectedMediaType = mediaTypeFromRawType(row.type)
  if (record.mediaType !== expectedMediaType) {
    errors.push(`${record.recordId}: mediaType ${record.mediaType} does not match rendered row type ${row.type}`)
  }

  if (record.agency !== row.agency) {
    errors.push(`${record.recordId}: agency ${record.agency} does not match rendered row agency ${row.agency}`)
  }

  if (record.officialSourceUrl !== mapped.sourceUrl) {
    errors.push(`${record.recordId}: officialSourceUrl does not match URL map`)
  }

  if (record.previewUrl !== mapped.previewUrl) {
    errors.push(`${record.recordId}: previewUrl does not match URL map`)
  }
}

for (const record of records) {
  const sourceHost = hostOf(record.officialSourceUrl)
  const previewHost = hostOf(record.previewUrl)
  const sourceExtension = extensionOf(record.officialSourceUrl)
  const previewExtension = extensionOf(record.previewUrl)

  if (!isOfficialUrl(record.officialSourceUrl)) {
    errors.push(`${record.recordId}: officialSourceUrl is not war.gov or DVIDS`)
  }

  if (!isOfficialUrl(record.previewUrl)) {
    errors.push(`${record.recordId}: previewUrl is not war.gov or DVIDS`)
  }

  if (record.relatedVideoUrl && !isOfficialUrl(record.relatedVideoUrl)) {
    errors.push(`${record.recordId}: relatedVideoUrl is not war.gov or DVIDS`)
  }

  if (record.mediaType === 'video' && !(sourceHost === 'www.dvidshub.net' && record.officialSourceUrl.includes('/video/'))) {
    errors.push(`${record.recordId}: video record must use an official DVIDS video URL`)
  }

  if (record.mediaType === 'pdf' && sourceExtension !== '.pdf') {
    errors.push(`${record.recordId}: PDF record source is not a PDF URL`)
  }

  if (record.mediaType === 'image' && !IMAGE_EXTENSIONS.has(sourceExtension) && !IMAGE_EXTENSIONS.has(previewExtension)) {
    errors.push(`${record.recordId}: image record source/preview is not an image URL`)
  }

  if (record.sourceProvenance?.metadataSource !== OFFICIAL_PAGE) {
    errors.push(`${record.recordId}: sourceProvenance.metadataSource is not the official page`)
  }

  if (sourceHost === 'www.war.gov' && !record.officialSourceUrl.includes('/ufo/')) {
    warnings.push(`${record.recordId}: war.gov URL does not include /ufo/ path segment`)
  }
}

const networkChecks =
  process.env.CHECK_NETWORK === '1'
    ? 'enabled; war.gov may return 403 to shell clients even when browser access works'
    : 'skipped; enable with CHECK_NETWORK=1 because war.gov blocks some shell clients'

if (process.env.CHECK_NETWORK === '1') {
  const urls = [...new Set(records.flatMap((record) => [record.officialSourceUrl, record.previewUrl]))]
  for (const url of urls) {
    try {
      const response = await fetch(url, { method: 'HEAD', redirect: 'follow' })
      if (!response.ok && response.status !== 403) {
        errors.push(`${url}: HEAD returned ${response.status}`)
      }
    } catch (error) {
      errors.push(`${url}: HEAD failed: ${error.message}`)
    }
  }
}

const report = {
  sourceUrl: corpus.sourceUrl,
  rows: rows.length,
  records: records.length,
  mappedUrls: urlMap.entries?.length ?? 0,
  officialHosts: [...new Set(records.map((record) => hostOf(record.officialSourceUrl)))],
  networkChecks,
  warnings,
}

if (errors.length) {
  console.error(JSON.stringify({ ...report, errors }, null, 2))
  process.exit(1)
}

console.log(JSON.stringify(report, null, 2))
