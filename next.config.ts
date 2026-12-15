import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  // A self-contained server for the Docker image.
  output: "standalone",
  // Browser history restores can request the conventional icon URL directly.
  async rewrites() {
    return [{ source: "/favicon.ico", destination: "/icon.svg" }];
  },
};

export default nextConfig;
