import { MetadataRoute } from 'next'
import { getAllPosts } from '@/lib/blog'
import { SITE_URL } from '@/components/seo/site'
import { LEADS_INDEX_PATH, getAllLocationPages } from '@/lib/seoPages'
import { COMPARE_INDEX_PATH, getAllComparisonPaths } from '@/lib/comparePages'
import { isOverturePilot } from '@/lib/providers/overturePilotCoverage'

// Record known material changes. Routes without a confirmed date omit lastModified.
const LOCATION_GUIDES_UPDATED = '2026-12-12'
const COMPARISONS_UPDATED = '2026-12-12'

/**
 * Public pages only. Auth (login/signup/password), dashboard, admin, and
 * invite routes are deliberately excluded: they are noindexed and most are
 * disallowed in robots.ts.
 *
 * The programmatic /leads and /compare families are imported from their data
 * modules rather than listed by hand, so adding a category or a city to
 * src/lib/seoPages.ts updates the sitemap in the same commit.
 */
export default function sitemap(): MetadataRoute.Sitemap {
  const baseUrl = SITE_URL

  const allPosts = getAllPosts()

  const locationPages: MetadataRoute.Sitemap = getAllLocationPages().map((page) => ({
    url: `${baseUrl}${page.path}`,
    lastModified: page.lastModified ?? LOCATION_GUIDES_UPDATED,
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  const comparisonPages: MetadataRoute.Sitemap = getAllComparisonPaths().map((path) => ({
    url: `${baseUrl}${path}`,
    lastModified: COMPARISONS_UPDATED,
    changeFrequency: 'monthly',
    priority: 0.7,
  }))

  const posts: MetadataRoute.Sitemap = allPosts.map((p) => {
    const date = p.updated ?? p.date
    return {
      url: `${baseUrl}/blog/${p.slug}`,
      lastModified: date || undefined,
      changeFrequency: 'monthly',
      priority: 0.7,
    }
  })

  const blogUpdated = posts.find((post) => post.lastModified)?.lastModified

  return [
    { url: baseUrl, lastModified: '2026-12-12', changeFrequency: 'weekly', priority: 1.0 },
    { url: `${baseUrl}/pricing`, lastModified: '2026-12-08', changeFrequency: 'monthly', priority: 0.9 },
    { url: `${baseUrl}/about`, lastModified: '2026-12-12', changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/lead-scoring-methodology`, lastModified: isOverturePilot() ? '2026-12-12' : '2026-08-13', changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/web-design-leads`, lastModified: '2026-12-12', changeFrequency: 'monthly', priority: 0.9 },
    { url: `${baseUrl}/free-audit`, lastModified: '2026-12-12', changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/first-territory`, changeFrequency: 'monthly', priority: 0.8 },
    { url: `${baseUrl}/sample-territory`, lastModified: '2026-12-08', changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/resources/compare-website-lists`, lastModified: '2026-12-12', changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/resources/web-design-outreach-kit`, changeFrequency: 'monthly', priority: 0.7 },
    { url: `${baseUrl}/blog`, lastModified: blogUpdated, changeFrequency: 'weekly', priority: 0.8 },
    ...posts,
    { url: `${baseUrl}${LEADS_INDEX_PATH}`, lastModified: LOCATION_GUIDES_UPDATED, changeFrequency: 'weekly', priority: 0.8 },
    ...locationPages,
    { url: `${baseUrl}${COMPARE_INDEX_PATH}`, lastModified: COMPARISONS_UPDATED, changeFrequency: 'monthly', priority: 0.8 },
    ...comparisonPages,
    { url: `${baseUrl}/api-docs`, changeFrequency: 'monthly', priority: 0.5 },
    { url: `${baseUrl}/privacy`, changeFrequency: 'yearly', priority: 0.3 },
    { url: `${baseUrl}/terms`, changeFrequency: 'yearly', priority: 0.3 },
  ]
}
