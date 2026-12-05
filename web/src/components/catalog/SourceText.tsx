import { splitSource } from '@/lib/catalog/source-text';

/** 12-I: 출처 문장. 안의 https 주소는 새 창 링크(공식 안내 원문 확인용) */
export function SourceText({ source }: { source: string }) {
  return (
    <>
      {splitSource(source).map((p, i) =>
        p.kind === 'link' ? (
          <a key={i} href={p.href} target="_blank" rel="noopener noreferrer">
            {shortUrl(p.href)}
            <span className="sr-only"> (새 창)</span> ↗
          </a>
        ) : (
          <span key={i}>{p.text}</span>
        ),
      )}
    </>
  );
}

/** 화면에는 호스트 + 경로 앞부분만(좁은 화면 넘침 방지) */
function shortUrl(href: string): string {
  const u = new URL(href);
  return `${u.host}${u.pathname}`;
}
