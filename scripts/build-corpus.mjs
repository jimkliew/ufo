import { mkdir, readFile, writeFile } from 'node:fs/promises'

const OFFICIAL_SOURCE = 'https://www.war.gov/ufo/'
const RAW_ROWS_PATH = new URL('../data/raw/war-gov-rendered-rows.json', import.meta.url)
const URL_MAP_PATH = new URL('../data/raw/official-source-url-map.json', import.meta.url)
const OUT_PATH = new URL('../data/pursue-records.json', import.meta.url)

const readJson = async (url) => JSON.parse(await readFile(url, 'utf8'))

const slug = (value) =>
  String(value)
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '')

const toMediaType = (type) => {
  if (type === '.vid') return 'video'
  if (type === '.img') return 'image'
  return 'pdf'
}

const sourceHost = (url) => {
  try {
    return new URL(url).hostname
  } catch {
    return ''
  }
}

const raw = await readJson(RAW_ROWS_PATH)
const urlMap = await readJson(URL_MAP_PATH)
const byTitle = new Map(urlMap.entries.map((entry) => [entry.title, entry]))
const seen = new Map()

const records = raw.rows.map((row, index) => {
  const mapped = byTitle.get(row.title)
  const mediaType = toMediaType(row.type)
  const sourceUrl = mapped?.sourceUrl ?? OFFICIAL_SOURCE
  const previewUrl = mapped?.previewUrl ?? sourceUrl
  const canonicalKey = `${slug(row.title)}::${sourceUrl.toLowerCase()}`
  const duplicateOf = seen.get(canonicalKey) ?? null
  const recordId = `pursue-${String(index + 1).padStart(3, '0')}-${slug(row.title)}`

  if (!duplicateOf) seen.set(canonicalKey, recordId)

  return {
    recordId,
    sourceRow: index + 1,
    officialPage: row.page,
    officialPageIndex: row.pageIndex,
    title: row.title,
    mediaType,
    agency: row.agency,
    releaseDate: '5/8/26',
    incidentDate: mapped?.incidentDate ?? 'N/A',
    location: mapped?.location ?? 'N/A',
    officialSourceUrl: sourceUrl,
    previewUrl,
    relatedVideoUrl: mapped?.relatedVideoUrl,
    duplicateOf,
    sourceProvenance: {
      metadataSource: OFFICIAL_SOURCE,
      metadataCapture: 'Rendered official PURSUE release table',
      sourceUrlHost: sourceHost(sourceUrl),
      sourceUrlPolicy:
        sourceHost(sourceUrl) === 'www.war.gov'
          ? 'official war.gov release asset'
          : 'official DVIDS link surfaced by the release',
    },
  }
})

const output = {
  schemaVersion: 1,
  generatedAt: new Date().toISOString(),
  sourceUrl: OFFICIAL_SOURCE,
  sourceRows: records.length,
  uniqueRecords: records.filter((record) => !record.duplicateOf).length,
  records,
}

await mkdir(new URL('../data', import.meta.url), { recursive: true })
await writeFile(OUT_PATH, `${JSON.stringify(output, null, 2)}\n`)

console.log(
  JSON.stringify(
    {
      sourceRows: output.sourceRows,
      uniqueRecords: output.uniqueRecords,
      output: 'data/pursue-records.json',
    },
    null,
    2,
  ),
)
