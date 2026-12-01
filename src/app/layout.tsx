import type { Metadata, Viewport } from 'next';
import { Noto_Sans_TC } from 'next/font/google';
import './globals.css';
import './frontline-search.css';
import '../styles/ecat/ecat.css';
import '../styles/ecat/bridge.css';
import '../styles/ecat/directory-ux.css';
import '../components/search-ux.css';
import '../styles/ecat/popup-size.css';
import '../components/directory-rail.css';
import '../styles/ecat/empty-states.css';
import '../styles/ecat/designer-review.css';
import '../styles/ecat/cms-review.css';

const notoSansTC = Noto_Sans_TC({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  display: 'swap',
});

export const metadata: Metadata = {
  title: '實惠 Frontline · 門市銷售工具',
  description: 'PriceRite 內部前線電子目錄',
  robots: {
    index: false,
    follow: false,
    nocache: true,
    noarchive: true,
    nosnippet: true,
    noimageindex: true,
    googleBot: {
      index: false,
      follow: false,
      noimageindex: true,
      noarchive: true,
      nosnippet: true,
    },
  },
};
// Shrink the layout when the on-screen keyboard opens, so it never covers search results.
export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  interactiveWidget: 'resizes-content',
};
export default function Layout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-HK">
      <body className={notoSansTC.className}>{children}</body>
    </html>
  );
}
