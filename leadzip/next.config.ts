import type { NextConfig } from "next";
import { PHASE_PRODUCTION_BUILD } from "next/constants";
import { existsSync } from "node:fs";
import { join } from "node:path";

// Private app surfaces that must never be indexed. The (dashboard) layout
// is a client component and cannot export robots metadata, so the noindex
// directive is applied here as an X-Robots-Tag response header instead.
const NOINDEX_PATHS = [
  "/dashboard",
  "/search",
  "/saved",
  "/saved-searches",
  "/market-gaps",
  "/history",
  "/exports",
  "/settings",
  "/admin",
  "/invite",
  "/auth",
];

const nextConfig: NextConfig = {
  outputFileTracingIncludes: {
    "/api/{leads,cron,v1}/**": ["./data/overture-pilot.json.gz"],
    "/api/saved-searches{,/**}": ["./data/overture-pilot.json.gz"],
    "/api/free-audit": ["./data/overture-pilot.json.gz"],
  },
  async redirects() {
    return [
      {
        source: "/:path*",
        has: [{ type: "host", value: "www\\.leadzipp\\.com" }],
        destination: "https://leadzipp.com/:path*",
        permanent: true,
      },
      {
        // There is no /resources index route — only the outreach kit beneath
        // it — so the bare path rendered the 404 page for anyone who trimmed
        // the URL or followed a truncated link. Temporary (307), because an
        // index page here is still plausible later.
        source: "/resources",
        destination: "/resources/web-design-outreach-kit",
        permanent: false,
      },
    ];
  },
  async headers() {
    return NOINDEX_PATHS.flatMap((path) => [
      {
        source: path,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
      {
        source: `${path}/:path*`,
        headers: [{ key: "X-Robots-Tag", value: "noindex, nofollow" }],
      },
    ]);
  },
};

export default function config(phase: string): NextConfig {
  const mode = process.env.LEADZIPP_DATA_MODE ?? "overture-pilot";
  if (mode !== "overture-pilot" && mode !== "legacy") {
    throw new Error('LEADZIPP_DATA_MODE must be "overture-pilot" or "legacy".');
  }
  const useCatalog = mode === "overture-pilot";
  if (phase === PHASE_PRODUCTION_BUILD && useCatalog &&
    !existsSync(join(process.cwd(), "data", "overture-pilot.json.gz"))) {
    throw new Error("The LeadZipp catalog is missing. Run npm run prepare:catalog before building.");
  }
  return {
    ...nextConfig,
    env: { NEXT_PUBLIC_LEADZIPP_PILOT: useCatalog ? "1" : "0" },
  };
}
