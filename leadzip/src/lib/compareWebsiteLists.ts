const DOMAIN_LABEL = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/
const DOMAIN_ENDING = /^(?:[a-z]{2,63}|xn--[a-z0-9-]+)$/
const LOCAL_ENDING = /\.(?:localhost|local|internal|intranet|lan|home|home\.arpa|test|invalid)$/

function websiteHost(line: string): string | null {
  if (/[\s\\]/.test(line)) return null
  const address = line.replace(/^(?:https?:)?\/\//i, '')
  // Reject credentials, emails and other schemes before URL can repair
  // malformed input. A numeric port is fine, even on a bare hostname.
  const authority = address.split(/[/?#]/, 1)[0]
  if (!/^[^:@%]+(?::\d+)?$/.test(authority)) return null

  try {
    // URL canonicalizes case, internationalized names and IP literals.
    const host = new URL(`https://${address}`).hostname.replace(/^www\./, '').replace(/\.$/, '')
    if (host.length > 253 || LOCAL_ENDING.test(host)) return null
    const labels = host.split('.')
    if (labels.length < 2 || !DOMAIN_ENDING.test(labels[labels.length - 1])) return null
    return labels.every(label => DOMAIN_LABEL.test(label)) ? host : null
  } catch {
    return null
  }
}

/** Compare hostnames locally. Blank lines are ignored and duplicates count within each list. */
export function compareWebsiteLists(first: string, second: string) {
  let skipped = 0
  let duplicates = 0

  function collect(input: string) {
    const hosts = new Set<string>()
    for (const raw of input.split(/\r\n?|\n/)) {
      const line = raw.trim()
      if (!line) continue
      const host = websiteHost(line)
      if (!host) skipped++
      else if (hosts.has(host)) duplicates++
      else hosts.add(host)
    }
    return hosts
  }

  const left = collect(first)
  const right = collect(second)
  const firstOnly: string[] = []
  const shared: string[] = []
  const secondOnly: string[] = []
  for (const host of left) {
    if (right.has(host)) shared.push(host)
    else firstOnly.push(host)
  }
  for (const host of right) {
    if (!left.has(host)) secondOnly.push(host)
  }
  return { firstOnly, shared, secondOnly, skipped, duplicates }
}
