import fs from 'fs'
import path from 'path'
import matter from 'gray-matter'
import { marked } from 'marked'

const BLOG_DIR = path.join(process.cwd(), 'src/content/blog')

export interface PostMeta {
  slug: string
  title: string
  description: string
  date: string
  updated?: string
  author: string
  category: string
  keywords: string[]
  readingTime: string
  cover: string
  coverAlt?: string
  excerpt: string
  exampleSearch?: string
}

export interface Post extends PostMeta {
  html: string
}

export function getAllPostSlugs(): string[] {
  if (!fs.existsSync(BLOG_DIR)) return []
  return fs
    .readdirSync(BLOG_DIR)
    .filter((f) => f.endsWith('.md'))
    .map((f) => f.replace(/\.md$/, ''))
}

function parsePost(slug: string): Post | null {
  const fp = path.join(BLOG_DIR, `${slug}.md`)
  if (!fs.existsSync(fp)) return null
  const raw = fs.readFileSync(fp, 'utf8')
  const { data, content } = matter(raw)
  const html = marked.parse(content, { async: false }) as string
  const d = data as Record<string, unknown>
  return {
    slug: (d.slug as string) || slug,
    title: (d.title as string) ?? slug,
    description: (d.description as string) ?? '',
    date: (d.date as string) ?? '',
    updated: typeof d.updated === 'string' ? d.updated : undefined,
    author: (d.author as string) ?? 'LeadZipp Team',
    category: (d.category as string) ?? 'Guides',
    keywords: (d.keywords as string[]) ?? [],
    readingTime: (d.readingTime as string) ?? '',
    cover: (d.cover as string) ?? '',
    coverAlt: typeof d.coverAlt === 'string' ? d.coverAlt : undefined,
    excerpt: (d.excerpt as string) ?? (d.description as string) ?? '',
    exampleSearch: typeof d.exampleSearch === 'string' ? d.exampleSearch : undefined,
    html,
  }
}

export function getPost(slug: string): Post | null {
  return parsePost(slug)
}

export function getAllPosts(): Post[] {
  return getAllPostSlugs()
    .map(parsePost)
    .filter((p): p is Post => p !== null)
    .sort((a, b) => (b.updated ?? b.date).localeCompare(a.updated ?? a.date) || b.slug.localeCompare(a.slug))
}

// Curated reading order within each topic. The next three posts wrap at the end.
const readingPaths = [
  // Local prospecting
  [
    'prospect-local-clients-by-zip-code',
    'zip-code-vs-radius-business-leads',
    'local-lead-generation-guide',
    'google-maps-prospecting',
    'find-local-businesses-without-a-website',
    'verify-business-website-before-outreach',
  ],
  // Finding a first client
  [
    'first-web-design-client-without-a-portfolio',
    'how-to-get-web-design-clients',
    'how-to-choose-a-web-design-niche',
    'buy-web-design-leads-vs-build-list',
    'web-design-prospect-list',
  ],
  // Choosing a trade
  [
    'roofing-website-project-pages',
    'website-design-leads-for-roofers',
    'web-design-leads-for-hvac-companies',
    'website-design-leads-for-electricians',
    'plumbing-website-design-checklist',
  ],
  // Evaluating a website
  [
    'small-business-website-accessibility-checklist',
    'website-audit-to-win-clients',
    'website-redesign-leads',
    'website-maintenance-clients',
  ],
  // Local SEO
  [
    'how-to-find-local-seo-clients',
    'dental-seo-audit-new-patients',
    'google-business-profile-audit-checklist',
    'google-maps-prospecting',
  ],
  // Building a shortlist
  [
    'web-design-prospect-list',
    'how-to-qualify-web-design-leads',
    'lead-scoring-explained',
    'gohighlevel-lead-generation-agencies',
  ],
  // Outreach
  [
    'verify-business-website-before-outreach',
    'web-design-outreach-find-right-contact',
    'cold-email-templates-local-business-outreach',
    'web-design-outreach-metrics',
  ],
  // Proposals
  [
    'website-redesign-discovery-call-questions',
    'price-small-business-website-redesign',
    'web-design-proposal-for-small-business',
    'web-design-proposal-follow-up',
  ],
]

export function getRelatedPosts(slug: string, posts: PostMeta[]): PostMeta[] {
  const path = readingPaths.find((group) => group.includes(slug)) ?? []
  const index = path.indexOf(slug)
  const next = [...path.slice(index + 1), ...path.slice(0, Math.max(index, 0))]
  const bySlug = new Map(posts.map((post) => [post.slug, post]))
  const related: PostMeta[] = []
  // Missing or newly published posts fall back to the newest other articles.
  for (const key of new Set([...next, ...bySlug.keys()])) {
    const post = bySlug.get(key)
    if (post && key !== slug) related.push(post)
    if (related.length === 3) break
  }
  return related
}

export function formatDate(iso: string): string {
  if (!iso) return ''
  const d = new Date(iso + (iso.length === 10 ? 'T12:00:00Z' : ''))
  if (isNaN(d.getTime())) return iso
  return d.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' })
}
