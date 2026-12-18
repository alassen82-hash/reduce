import type { NextConfig } from "next";

// The app runs only on the owner's PC (127.0.0.1) and is reached from other
// devices through `tailscale serve`. TAILNET_HOST (e.g. "pc.tailnet.ts.net")
// lets Server Actions accept requests coming through that HTTPS proxy.
const tailnetHost = process.env.TAILNET_HOST;

const nextConfig: NextConfig = {
  // Every page depends on the signed-in household, so classic per-request
  // rendering is used instead of Cache Components.
  serverExternalPackages: ["better-sqlite3", "@node-rs/argon2"],
  poweredByHeader: false,
  experimental: {
    serverActions: {
      bodySizeLimit: "10mb", // recipe photos (resized client-side, max 8 MB)
      allowedOrigins: tailnetHost ? [tailnetHost] : [],
    },
  },
  turbopack: {
    rules: {
      "*.css": {
        loaders: ["@tailwindcss/turbopack"],
        as: "*.css",
      },
    },
  },
};

export default nextConfig;
