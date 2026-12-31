import type { NextConfig } from "next";

const devOrigins = (process.env.NEXT_ALLOWED_DEV_ORIGIN ?? "")
  .split(",")
  .map((v) => v.trim())
  .filter(Boolean);

const nextConfig: NextConfig = {
  // The preview hostnames are passed in per process so they are not hard-coded.
  ...(devOrigins.length ? { allowedDevOrigins: devOrigins } : {}),
  // Tailwind CSS v4 is compiled by this Turbopack loader (what create-next-app@latest sets up).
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
