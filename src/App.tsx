import { useMemo, useState, type Dispatch, type SetStateAction } from 'react'
import {
  ArrowUpRight,
  BookOpen,
  FileText,
  Image as ImageIcon,
  ListFilter,
  Search,
  ShieldCheck,
  Video,
  X,
} from 'lucide-react'
import corpusJson from '../data/pursue-records.json'
import evaluationsJson from '../data/evaluations/release-01-evaluations.json'
import synthesisJson from '../data/evaluations/release-01-synthesis.json'
import './App.css'

type ClaimId = 'aliens_exist' | 'aliens_contact_humans' | 'aliens_watching_us_now'
type MediaType = 'video' | 'image' | 'pdf'
type ViewId = 'evidence' | 'methodology' | 'findings'

type CorpusRecord = {
  recordId: string
  sourceRow: number
  title: string
  mediaType: MediaType
  agency: string
  releaseDate: string
  incidentDate: string
  location: string
  officialSourceUrl: string
  previewUrl: string
  relatedVideoUrl?: string
  duplicateOf: string | null
}

type ClaimScore = {
  question: string
  score: number
  rationale: string
  caveats: string[]
  possibleExplanations: string[]
}

type Evaluation = {
  recordId: string
  mediaType: MediaType
  agent: string
  sourceUrlsReviewed: string[]
  pagesReviewed: { start: number; end: number } | null
  reviewStatus: 'complete' | 'limited' | 'failed'
  evidenceRichness: number
  scores: Record<ClaimId, ClaimScore>
}

type CorpusData = {
  sourceRows: number
  uniqueRecords: number
  sourceUrl: string
  records: CorpusRecord[]
}

type EvaluationsData = {
  prompts: Record<MediaType, string>
  questions: Record<ClaimId, string>
  evaluations: Evaluation[]
}

type SynthesisData = {
  synthesisPrompt: string
  scoreMatrix: Record<
    ClaimId,
    {
      question: string
      overall: number
      byMediaType: Record<MediaType, number>
    }
  >
  topEvidence: Record<
    ClaimId,
    Record<MediaType, Array<{ recordId: string; title: string; score: number; rationale: string }>>
  >
  timeTrend: Record<ClaimId, Array<{ label: string; count: number; score: number }>>
  conclusions: {
    abstract: string
    mediaComparison: string
    overallConclusion: string
  }
  possibleExplanations: string[]
  methodologyLimitations: string[]
}

type EvidenceRecord = CorpusRecord & {
  evaluation: Evaluation
  embedUrl?: string
}

const corpus = corpusJson as unknown as CorpusData
const evaluationBundle = evaluationsJson as unknown as EvaluationsData
const synthesis = synthesisJson as unknown as SynthesisData

const claimLabels: Record<ClaimId, string> = {
  aliens_exist: 'Conclusive evidence aliens exist',
  aliens_contact_humans: 'Definitive contact with humans',
  aliens_watching_us_now: 'Aliens watching us now',
}

const claimShortLabels: Record<ClaimId, string> = {
  aliens_exist: 'Existence',
  aliens_contact_humans: 'Contact',
  aliens_watching_us_now: 'Present watch',
}

const views: Array<{ id: ViewId; label: string }> = [
  { id: 'evidence', label: 'Evidence' },
  { id: 'methodology', label: 'Methodology' },
  { id: 'findings', label: 'Findings' },
]

const mediaOrder: MediaType[] = ['video', 'image', 'pdf']
const claimOrder = Object.keys(claimLabels) as ClaimId[]
const evaluationByRecordId = new Map(
  evaluationBundle.evaluations.map((evaluation) => [evaluation.recordId, evaluation]),
)

const dvidsEmbedUrl = (url: string) => {
  const match = url.match(/dvidshub\.net\/video\/(\d+)/)
  return match ? `https://www.dvidshub.net/video/embed/${match[1]}` : undefined
}

const encodeSource = (url: string) => encodeURI(url)

const records: EvidenceRecord[] = corpus.records
  .filter((record) => !record.duplicateOf)
  .map((record) => {
    const evaluation = evaluationByRecordId.get(record.recordId)
    if (!evaluation) {
      throw new Error(`Missing evaluation for ${record.recordId}`)
    }

    return {
      ...record,
      evaluation,
      embedUrl: record.mediaType === 'video' ? dvidsEmbedUrl(record.officialSourceUrl) : undefined,
    }
  })

function scoreClass(score: number) {
  if (score >= 4) return 'score high'
  if (score >= 2) return 'score medium'
  return 'score low'
}

function scoreFor(record: EvidenceRecord, claim: ClaimId) {
  return record.evaluation.scores[claim].score
}

function rankRecords(mediaType: MediaType, claim: ClaimId) {
  return records
    .filter((record) => record.mediaType === mediaType)
    .sort((a, b) => {
      const scoreDiff = scoreFor(b, claim) - scoreFor(a, claim)
      if (scoreDiff !== 0) return scoreDiff
      const richnessDiff = b.evaluation.evidenceRichness - a.evaluation.evidenceRichness
      if (richnessDiff !== 0) return richnessDiff
      return a.title.localeCompare(b.title)
    })
}

function App() {
  const [activeView, setActiveView] = useState<ViewId>('evidence')
  const [activeClaim, setActiveClaim] = useState<ClaimId>('aliens_exist')
  const [expanded, setExpanded] = useState<Record<MediaType, boolean>>({
    video: false,
    image: false,
    pdf: false,
  })
  const [selectedRecord, setSelectedRecord] = useState<EvidenceRecord | null>(null)

  const duplicateReport = useMemo(() => {
    const byMediaType = records.reduce<Record<MediaType, number>>(
      (counts, record) => ({
        ...counts,
        [record.mediaType]: counts[record.mediaType] + 1,
      }),
      { video: 0, image: 0, pdf: 0 },
    )

    return {
      unique: records.length,
      sourceRows: corpus.sourceRows,
      suppressed: corpus.records.filter((record) => record.duplicateOf).length,
      byMediaType,
    }
  }, [])

  const openSource = (url: string) => window.open(url, '_blank', 'noopener,noreferrer')

  return (
    <div className="app-shell">
      <header className="gov-bar">
        <span className="flag">EDU</span>
        <span>Prototype Research Site for Educational Purposes Only</span>
        <a href={corpus.sourceUrl} target="_blank" rel="noreferrer">
          Source: war.gov/UFO <ArrowUpRight size={13} />
        </a>
      </header>

      <header className="masthead">
        <a className="brand" href="#top" aria-label="Home">
          <span className="brand-seal">P</span>
          <span>PURSUE Evidence Review</span>
        </a>
        <nav aria-label="Main navigation">
          {views.map((view) => (
            <button
              key={view.id}
              className={activeView === view.id ? 'nav-active' : ''}
              type="button"
              onClick={() => setActiveView(view.id)}
            >
              {view.label}
            </button>
          ))}
        </nav>
        <Search size={22} aria-hidden="true" />
      </header>

      <main id="top">
        <section className="hero-section" aria-labelledby="site-title">
          <div className="site-nav">
            <span>Presidential Unsealing and Reporting System for UAP Encounters</span>
            <span>08:00</span>
            <span>38 deg 52'15&quot;N, 77 deg 03'18&quot;W</span>
          </div>
          <div className="hero-media" aria-hidden="true">
            {records
              .filter((record) => record.mediaType === 'image')
              .slice(0, 5)
              .map((record) => (
                <img key={record.recordId} src={encodeSource(record.previewUrl)} alt="" />
              ))}
          </div>
          <h1 id="site-title">The Truth Is Out There</h1>
          <p className="hero-subtitle">Three Spawned AI Agents Review the Evidence</p>
          <p className="disclosure">
            Educational purposes only. This site analyzes publicly released PURSUE records and
            presents saved AI-generated evidence-support assessments.
          </p>
        </section>

        {activeView === 'evidence' && (
          <EvidenceView
            activeClaim={activeClaim}
            setActiveClaim={setActiveClaim}
            expanded={expanded}
            setExpanded={setExpanded}
            setSelectedRecord={setSelectedRecord}
            openSource={openSource}
            duplicateReport={duplicateReport}
          />
        )}

        {activeView === 'methodology' && <MethodologyView />}
        {activeView === 'findings' && <FindingsView />}
      </main>

      <footer>
        <span>PURSUE Release 01 analysis</span>
        <span>Built with Codex</span>
        <a href="https://www.SoKat.com" target="_blank" rel="noreferrer">
          SoKat <ArrowUpRight size={13} />
        </a>
      </footer>

      {selectedRecord && (
        <EvidenceModal
          record={selectedRecord}
          activeClaim={activeClaim}
          onClose={() => setSelectedRecord(null)}
          openSource={openSource}
        />
      )}
    </div>
  )
}

type EvidenceViewProps = {
  activeClaim: ClaimId
  setActiveClaim: (claim: ClaimId) => void
  expanded: Record<MediaType, boolean>
  setExpanded: Dispatch<SetStateAction<Record<MediaType, boolean>>>
  setSelectedRecord: (record: EvidenceRecord) => void
  openSource: (url: string) => void
  duplicateReport: {
    unique: number
    sourceRows: number
    suppressed: number
    byMediaType: Record<MediaType, number>
  }
}

function EvidenceView({
  activeClaim,
  setActiveClaim,
  expanded,
  setExpanded,
  setSelectedRecord,
  openSource,
  duplicateReport,
}: EvidenceViewProps) {
  return (
    <section className="view evidence-view" aria-labelledby="evidence-heading">
      <div className="section-head">
        <div>
          <p className="eyebrow">Ranked evidence desk</p>
          <h2 id="evidence-heading">Top Evidence by Specialist AI Agent</h2>
        </div>
        <div className="audit-pill">
          <ShieldCheck size={16} />
          {duplicateReport.unique} unique scored records / {duplicateReport.suppressed} duplicate
          rows suppressed
        </div>
      </div>

      <div className="claim-tabs" role="tablist" aria-label="Evidence claim">
        {claimOrder.map((claim) => (
          <button
            key={claim}
            type="button"
            role="tab"
            aria-selected={activeClaim === claim}
            className={activeClaim === claim ? 'active' : ''}
            onClick={() => setActiveClaim(claim)}
          >
            {claimLabels[claim]}
          </button>
        ))}
      </div>

      <div className="corpus-strip" aria-label="Corpus coverage">
        <span>{duplicateReport.sourceRows} official rows indexed</span>
        <span>{duplicateReport.unique} unique records scored</span>
        <span>{duplicateReport.byMediaType.video} video</span>
        <span>{duplicateReport.byMediaType.image} image</span>
        <span>{duplicateReport.byMediaType.pdf} PDF</span>
      </div>

      <SupportPanel activeClaim={activeClaim} />

      <div className="ranked-grid">
        {mediaOrder.map((mediaType) => {
          const ranked = rankRecords(mediaType, activeClaim)
          const visible = expanded[mediaType] ? ranked : ranked.slice(0, 5)
          const mediaScore = synthesis.scoreMatrix[activeClaim].byMediaType[mediaType]

          return (
            <section className="media-column" key={mediaType} aria-labelledby={`${mediaType}-col`}>
              <div className="column-title">
                {mediaType === 'video' && <Video size={18} />}
                {mediaType === 'image' && <ImageIcon size={18} />}
                {mediaType === 'pdf' && <FileText size={18} />}
                <h3 id={`${mediaType}-col`}>{mediaType.toUpperCase()}</h3>
                <span>
                  {mediaScore.toFixed(2)}/10 / top {expanded[mediaType] ? ranked.length : 5}
                </span>
              </div>
              <p className="column-question">
                {claimShortLabels[activeClaim]} agent score avg {mediaScore.toFixed(2)}/10
              </p>
              <div className="column-stack">
                {visible.map((record, index) => (
                  <EvidenceCard
                    key={record.recordId}
                    record={record}
                    rank={index + 1}
                    activeClaim={activeClaim}
                    setSelectedRecord={setSelectedRecord}
                    openSource={openSource}
                  />
                ))}
              </div>
              {ranked.length > 5 && (
                <button
                  className="more-button"
                  type="button"
                  onClick={() =>
                    setExpanded((current) => ({
                      ...current,
                      [mediaType]: !current[mediaType],
                    }))
                  }
                >
                  <ListFilter size={16} />
                  {expanded[mediaType] ? 'show top 5' : 'more'}
                </button>
              )}
            </section>
          )
        })}
      </div>
    </section>
  )
}

function SupportPanel({ activeClaim }: { activeClaim: ClaimId }) {
  const summary = synthesis.scoreMatrix[activeClaim]
  const highestMedia = [...mediaOrder].sort(
    (a, b) => summary.byMediaType[b] - summary.byMediaType[a],
  )[0]

  return (
    <section className="support-panel" aria-label="Active question score summary">
      <div>
        <p className="eyebrow">Active question</p>
        <h3>{summary.question}</h3>
        <p>
          Overall evidence-support index: <strong>{summary.overall.toFixed(2)}/10</strong>. This
          is an AI-generated agent score from saved evaluations, not a calibrated likelihood
          estimate.
        </p>
      </div>
      <div className="support-meter" aria-label={`${summary.overall.toFixed(2)} out of 10`}>
        <span>{summary.overall.toFixed(2)}</span>
        <div>
          <i style={{ width: `${Math.max(0, Math.min(100, summary.overall * 10))}%` }} />
        </div>
        <small>Evidence-support index / 10</small>
      </div>
      <div className="support-breakout">
        {mediaOrder.map((mediaType) => (
          <div key={mediaType}>
            <span>{mediaType}</span>
            <strong>{summary.byMediaType[mediaType].toFixed(2)}/10</strong>
          </div>
        ))}
        <p>Highest scoring data type: {highestMedia.toUpperCase()}</p>
      </div>
    </section>
  )
}

type EvidenceCardProps = {
  record: EvidenceRecord
  rank: number
  activeClaim: ClaimId
  setSelectedRecord: (record: EvidenceRecord) => void
  openSource: (url: string) => void
}

function EvidenceCard({
  record,
  rank,
  activeClaim,
  setSelectedRecord,
  openSource,
}: EvidenceCardProps) {
  const activeScore = scoreFor(record, activeClaim)
  const handleClick = () => {
    if (record.mediaType !== 'video') setSelectedRecord(record)
  }

  return (
    <article
      className="evidence-card"
      onClick={handleClick}
      onDoubleClick={() => openSource(record.officialSourceUrl)}
    >
      <div className="card-topline">
        <span>#{rank}</span>
        <span className={scoreClass(activeScore)}>{activeScore}/10</span>
      </div>
      <div className={`preview ${record.mediaType}`}>
        {record.mediaType === 'video' && record.embedUrl && (
          <iframe
            title={record.title}
            src={record.embedUrl}
            allow="fullscreen; autoplay"
            allowFullScreen
          />
        )}
        {record.mediaType === 'image' && (
          <img src={encodeSource(record.previewUrl)} alt={record.title} />
        )}
        {record.mediaType === 'pdf' && (
          <iframe
            title={`${record.title} first page`}
            src={`${encodeSource(record.previewUrl)}#page=1`}
          />
        )}
      </div>
      <div className="card-copy">
        <p className="card-type">
          {record.evaluation.agent} / {record.agency}
        </p>
        <h4>{record.title}</h4>
        <p>{record.evaluation.scores[activeClaim].rationale}</p>
        <ScoreTriplet record={record} activeClaim={activeClaim} />
      </div>
      <div className="card-actions">
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            setSelectedRecord(record)
          }}
        >
          <BookOpen size={15} />
          analysis
        </button>
        <button
          type="button"
          onClick={(event) => {
            event.stopPropagation()
            openSource(record.officialSourceUrl)
          }}
        >
          <ArrowUpRight size={15} />
          source
        </button>
      </div>
    </article>
  )
}

function ScoreTriplet({
  record,
  activeClaim,
}: {
  record: EvidenceRecord
  activeClaim: ClaimId
}) {
  return (
    <div className="score-triplet" aria-label="All question scores">
      {claimOrder.map((claim) => (
        <span key={claim} className={claim === activeClaim ? 'active' : ''}>
          {claimShortLabels[claim]} {scoreFor(record, claim)}/10
        </span>
      ))}
    </div>
  )
}

type EvidenceModalProps = {
  record: EvidenceRecord
  activeClaim: ClaimId
  onClose: () => void
  openSource: (url: string) => void
}

function EvidenceModal({ record, activeClaim, onClose, openSource }: EvidenceModalProps) {
  const activeEvaluation = record.evaluation.scores[activeClaim]

  return (
    <div className="modal-backdrop" role="presentation" onClick={onClose}>
      <section
        className="modal-panel"
        role="dialog"
        aria-modal="true"
        aria-labelledby="record-title"
        onClick={(event) => event.stopPropagation()}
      >
        <button className="close-button" type="button" onClick={onClose} aria-label="Close">
          <X size={18} />
        </button>
        <div>
          <p className="eyebrow">\\ {record.mediaType.toUpperCase()} EVIDENCE</p>
          <h2 id="record-title">{record.title}</h2>
        </div>
        <div className="modal-grid">
          <div className={`modal-preview ${record.mediaType}`}>
            {record.mediaType === 'video' && record.embedUrl && (
              <iframe
                title={record.title}
                src={record.embedUrl}
                allow="fullscreen; autoplay"
                allowFullScreen
              />
            )}
            {record.mediaType === 'image' && (
              <img src={encodeSource(record.previewUrl)} alt={record.title} />
            )}
            {record.mediaType === 'pdf' && (
              <iframe
                title={`${record.title} first page`}
                src={`${encodeSource(record.previewUrl)}#page=1`}
              />
            )}
          </div>
          <div className="modal-copy">
            <div className={scoreClass(activeEvaluation.score)}>
              {claimLabels[activeClaim]}: {activeEvaluation.score}/10
            </div>
            <p>{activeEvaluation.rationale}</p>
            <ScoreTriplet record={record} activeClaim={activeClaim} />
            <ul>
              {activeEvaluation.caveats.map((note) => (
                <li key={note}>{note}</li>
              ))}
            </ul>
            <dl>
              <div>
                <dt>Agent</dt>
                <dd>{record.evaluation.agent}</dd>
              </div>
              <div>
                <dt>Agency</dt>
                <dd>{record.agency}</dd>
              </div>
              <div>
                <dt>Incident</dt>
                <dd>{record.incidentDate}</dd>
              </div>
              <div>
                <dt>Location</dt>
                <dd>{record.location}</dd>
              </div>
              <div>
                <dt>Sources</dt>
                <dd>{record.evaluation.sourceUrlsReviewed.length}</dd>
              </div>
            </dl>
            <button type="button" onClick={() => openSource(record.officialSourceUrl)}>
              <ArrowUpRight size={16} />
              Open original evidence
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}

function MethodologyView() {
  return (
    <section className="view text-view" aria-labelledby="methodology-heading">
      <p className="eyebrow">Transparent method</p>
      <h2 id="methodology-heading">Agent review protocol</h2>
      <div className="text-columns">
        <article>
          <h3>Disclosure</h3>
          <p>
            This project uses Codex to structure the application, capture the official-source
            corpus, generate saved AI agent evaluations, and document the review workflow. Expert
            reviewers are AI personas, not named human witnesses or credentialed real-world
            reviewers.
          </p>
          <p>
            Author: <a href="https://www.linkedin.com/in/jimliew">Jim Kyung-Soo Liew</a>,
            co-Founder of <a href="https://www.SoKat.com">SoKat</a>.
          </p>
          <p>
            Inspiration: Chris Kraft's LinkedIn post on PURSUE Release 01. Profile:{' '}
            <a href="https://www.linkedin.com/in/ctkraft">Chris Kraft</a>. Post:{' '}
            <a href="https://www.linkedin.com/posts/ctkraft_uap-release-1-ugcPost-7459361809305710592-xGQY/">
              UAP Release 1
            </a>
            .
          </p>
        </article>
        <article>
          <h3>Scoring rubric</h3>
          <p>
            Each specialist AI agent scores only its assigned media type from 1 to 10 against all
            three questions. The rubric weights official provenance, directness, corroboration,
            instrumentation richness, and the degree to which ordinary explanations are excluded.
          </p>
          <p>
            Records are sorted by saved agent score, then evidence richness, then stable title
            ordering. The official rendered release table currently exposes {corpus.sourceRows}{' '}
            rows; duplicate handling remains enforced by the data audits.
          </p>
        </article>
      </div>
      <div className="prompt-grid">
        {mediaOrder.map((mediaType) => (
          <article key={mediaType} className="prompt-card">
            <h3>{mediaType.toUpperCase()} agent prompt</h3>
            <p>{evaluationBundle.prompts[mediaType]}</p>
          </article>
        ))}
        <article className="prompt-card">
          <h3>SYNTHESIS agent prompt</h3>
          <p>{synthesis.synthesisPrompt}</p>
        </article>
      </div>
    </section>
  )
}

function ScoreMatrix() {
  return (
    <div className="score-matrix" aria-label="Scores per question and media type">
      <div className="matrix-row matrix-head">
        <span>Question</span>
        <span>Overall</span>
        <span>Video</span>
        <span>Image</span>
        <span>PDF</span>
      </div>
      {claimOrder.map((claim) => (
        <div className="matrix-row" key={claim}>
          <span>{synthesis.scoreMatrix[claim].question}</span>
          <strong>{synthesis.scoreMatrix[claim].overall.toFixed(2)}/10</strong>
          {mediaOrder.map((mediaType) => (
            <strong key={mediaType}>
              {synthesis.scoreMatrix[claim].byMediaType[mediaType].toFixed(2)}/10
            </strong>
          ))}
        </div>
      ))}
    </div>
  )
}

function TimelineChart() {
  const width = 720
  const height = 280
  const padding = 34
  const labels = [
    ...new Set(claimOrder.flatMap((claim) => synthesis.timeTrend[claim].map((point) => point.label))),
  ].sort((a, b) => {
    if (a === 'undated') return 1
    if (b === 'undated') return -1
    return Number(a.slice(0, 4)) - Number(b.slice(0, 4))
  })
  const colors: Record<ClaimId, string> = {
    aliens_exist: '#98c7ff',
    aliens_contact_humans: '#f0d18a',
    aliens_watching_us_now: '#9ff2c5',
  }
  const xFor = (index: number) =>
    padding + (index / Math.max(1, labels.length - 1)) * (width - padding * 2)
  const yFor = (score: number) => height - padding - ((score - 1) / 9) * (height - padding * 2)

  return (
    <div className="timeline-card">
      <svg viewBox={`0 0 ${width} ${height}`} role="img" aria-label="Average score over time by question">
        <line x1={padding} y1={height - padding} x2={width - padding} y2={height - padding} />
        <line x1={padding} y1={padding} x2={padding} y2={height - padding} />
        {[1, 3, 5, 7, 10].map((tick) => (
          <g key={tick}>
            <line className="grid-line" x1={padding} y1={yFor(tick)} x2={width - padding} y2={yFor(tick)} />
            <text x={8} y={yFor(tick) + 4}>{tick}</text>
          </g>
        ))}
        {labels.map((label, index) => (
          <text key={label} x={xFor(index) - 14} y={height - 8}>
            {label}
          </text>
        ))}
        {claimOrder.map((claim) => {
          const data = new Map(synthesis.timeTrend[claim].map((point) => [point.label, point]))
          const points = labels.map((label, index) => {
            const score = data.get(label)?.score ?? 1
            return `${xFor(index)},${yFor(score)}`
          })

          return (
            <g key={claim}>
              <polyline points={points.join(' ')} stroke={colors[claim]} />
              {labels.map((label, index) => {
                const point = data.get(label)
                if (!point) return null
                return (
                  <circle
                    key={label}
                    cx={xFor(index)}
                    cy={yFor(point.score)}
                    r={3.5}
                    fill={colors[claim]}
                  />
                )
              })}
            </g>
          )
        })}
      </svg>
      <div className="timeline-legend">
        {claimOrder.map((claim) => (
          <span key={claim}>
            <i style={{ background: colors[claim] }} />
            {claimShortLabels[claim]}
          </span>
        ))}
      </div>
    </div>
  )
}

function FindingsView() {
  return (
    <section className="view text-view article-view" aria-labelledby="findings-heading">
      <p className="eyebrow">Synthesis-agent report</p>
      <h2 id="findings-heading">A structured review of PURSUE Release 01 public evidence</h2>
      <article className="paper">
        <h3>Abstract</h3>
        <p>{synthesis.conclusions.abstract}</p>

        <h3>Question formulation</h3>
        <p>
          The three evaluated questions are: "{evaluationBundle.questions.aliens_exist}", "
          {evaluationBundle.questions.aliens_contact_humans}", and "
          {evaluationBundle.questions.aliens_watching_us_now}". Numeric outputs are saved agent
          scores, not calibrated likelihood estimates.
        </p>

        <h3>Score matrix</h3>
        <ScoreMatrix />

        <h3>Time trend</h3>
        <p>
          The plot below groups records by incident decade and shows the average saved agent score
          for each question.
        </p>
        <TimelineChart />

        <h3>Findings</h3>
        <p>{synthesis.conclusions.mediaComparison}</p>
        <p>{synthesis.conclusions.overallConclusion}</p>

        <h3>Possible explanations</h3>
        <div className="explanations-grid">
          {synthesis.possibleExplanations.map((explanation) => (
            <article key={explanation}>
              <h4>{explanation}</h4>
              <p>
                This explanation remains plausible for at least part of the public corpus and should
                be tested against record-level provenance, sensor context, and corroboration.
              </p>
            </article>
          ))}
        </div>

        <h3>Methodology limitations</h3>
        <ul>
          {synthesis.methodologyLimitations.map((limitation) => (
            <li key={limitation}>{limitation}</li>
          ))}
        </ul>
      </article>
    </section>
  )
}

export default App
