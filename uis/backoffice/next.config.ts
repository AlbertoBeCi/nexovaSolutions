import type { NextConfig } from "next";

const SECURITY_HEADERS = [
  { key: "X-Content-Type-Options", value: "nosniff" },
  { key: "X-Frame-Options", value: "DENY" },
  { key: "Referrer-Policy", value: "strict-origin-when-cross-origin" },
  { key: "Permissions-Policy", value: "camera=(), microphone=(), geolocation=()" },
  {
    key: "Content-Security-Policy",
    value:
      "default-src 'self'; img-src 'self' data: https:; style-src 'self' 'unsafe-inline'; script-src 'self' 'unsafe-inline' 'unsafe-eval'; connect-src 'self' https://playground.4geeks.com http://localhost:8000 http://127.0.0.1:8000; frame-ancestors 'none'; base-uri 'self'; form-action 'self'",
  },
];

const ALLOWED_PROXY_PREFIXES = [
  "api/incidents",
  "auth",
  "users",
  "profiles",
  "suppliers",
  "inventory",
  "knowledge",
  "telemetry",
  "reporting",
  "tasks",
];

const nextConfig: NextConfig = {
  turbopack: {},
  webpack(config, { dev }) {
    if (dev && process.env.NEXT_DOCKER_POLLING === "1") {
      config.watchOptions = {
        ...config.watchOptions,
        aggregateTimeout: 300,
        poll: 1000,
      };
    }

    return config;
  },
  async headers() {
    return [{ source: "/:path*", headers: SECURITY_HEADERS }];
  },
  async rewrites() {
    const apiOrigin = process.env.INTERNAL_API_URL;

    if (!apiOrigin) {
      return [];
    }

    return ALLOWED_PROXY_PREFIXES.flatMap((prefix) => [
      {
        source: `/_nexova-api/${prefix}`,
        destination: `${apiOrigin}/${prefix}`,
      },
      {
        source: `/_nexova-api/${prefix}/:path*`,
        destination: `${apiOrigin}/${prefix}/:path*`,
      },
    ]);
  },
};

export default nextConfig;
