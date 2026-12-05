import type { Metadata, Viewport } from 'next';
import { Suspense } from 'react';
import { Black_Han_Sans, IBM_Plex_Sans_KR } from 'next/font/google';
import { AppHeader } from '@/components/AppHeader';
import { DemoPanel } from '@/components/demo/DemoPanel';
import { ScheduleProvider } from '@/state/ScheduleProvider';
import { REVIEW_TOOLS_VISIBLE } from '@/lib/review-tools';
import { SHARE_DESCRIPTION, SHARE_TITLE, SITE_NAME, TITLE_TEMPLATE, shareCard, siteOrigin } from '@/lib/site';
import './globals.css';

// 한글 글리프는 unicode-range로 필요할 때 받으므로 latin만 미리 불러온다
const blackHanSans = Black_Han_Sans({
  weight: '400',
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-black-han',
});

const plexSansKr = IBM_Plex_Sans_KR({
  weight: ['400', '500', '700'],
  subsets: ['latin'],
  // 12-F: 한글 폰트는 조각(unicode-range)이 번호로만 나뉘어, preload가 켜져 있으면 500·700의
  // 한글 조각 93개씩을 전부 미리 받았다(첫 방문 1.7MB). 끄면 화면에 쓰인 글자의 조각만 받는다
  preload: false,
  display: 'swap',
  variable: '--font-plex-kr',
});

// 12-G-2: 모든 화면의 기본 공유 정보. 공개 화면은 각 페이지가 canonical·og:url을 따로 정한다
// (여기에 url·canonical을 두면 모든 하위 화면이 첫 화면 주소를 물려받는다)
export const metadata: Metadata = {
  metadataBase: new URL(siteOrigin()),
  title: { default: SHARE_TITLE, template: TITLE_TEMPLATE },
  description: SHARE_DESCRIPTION,
  applicationName: SITE_NAME,
  appleWebApp: { title: SITE_NAME },
  ...shareCard(SHARE_TITLE, SHARE_DESCRIPTION),
};

// 휴대폰 주소창 색 = 머리 막대 잉크색
export const viewport: Viewport = { themeColor: '#141614' };

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="ko" className={`${blackHanSans.variable} ${plexSansKr.variable}`}>
      <body>
        <ScheduleProvider>
          <AppHeader />
          {children}
          {/* 검토 도구는 경로에 따라 내용이 달라 요청 시점 값(usePathname)을 쓴다. 운영 빌드에서는 숨김(12-B) */}
          {REVIEW_TOOLS_VISIBLE && (
            <Suspense fallback={null}>
              <DemoPanel />
            </Suspense>
          )}
        </ScheduleProvider>
      </body>
    </html>
  );
}
