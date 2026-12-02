import type { NextConfig } from "next";
const nextConfig: NextConfig = { poweredByHeader: false, serverExternalPackages: ["coze-coding-dev-sdk"], distDir: process.env.SNACKOPS_TEST_BUILD === "1" ? ".next-test" : ".next", turbopack: { root: process.cwd() } };
export default nextConfig;
