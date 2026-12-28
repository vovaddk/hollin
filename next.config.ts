import type { NextConfig } from 'next';

// On GitHub Pages the site lives under /<repository>. Locally BASE_PATH is empty.
const basePath = process.env.BASE_PATH ?? '';

const config: NextConfig = {
  output: 'export',
  basePath,
  trailingSlash: true,
  images: { unoptimized: true },
};

export default config;
