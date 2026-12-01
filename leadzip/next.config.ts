import type { NextConfig } from "next";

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
  async redirects() {
    return [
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

export default nextConfig;
