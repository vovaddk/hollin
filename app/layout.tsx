import type { Metadata, Viewport } from 'next';
import type { ReactNode } from 'react';
import '@fontsource-variable/anybody/wdth.css';
import '@fontsource-variable/hanken-grotesk/index.css';
import './globals.css';

const site = process.env.SITE_URL ?? 'http://localhost:3000';
const title = 'Hollin: steel bicycles drawn from your body';
const description =
  'Enter your height, inside leg and arm and watch a made-to-measure steel frame take shape in 3D, with its geometry and price.';

export const metadata: Metadata = {
  metadataBase: new URL(site),
  title,
  description,
  icons: { icon: `${process.env.BASE_PATH ?? ''}/icon.svg` },
  openGraph: { title, description, type: 'website', images: [`${site.replace(/\/$/, '')}/og.jpg`] },
  twitter: { card: 'summary_large_image' },
};

export const viewport: Viewport = { themeColor: '#0a3f86', width: 'device-width', initialScale: 1 };

export default function Layout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        {children}
        <noscript>
          <style>{'.stage-view .stage-flat { opacity: 1 !important; }'}</style>
        </noscript>
      </body>
    </html>
  );
}
