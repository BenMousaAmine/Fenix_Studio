import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  distDir: process.env["FENIX_DIST"] ?? ".next",
  agentRules: false,
  devIndicators: false,
  allowedDevOrigins: ["127.0.0.1"],
  turbopack: { root: process.cwd() },
};

export default nextConfig;
