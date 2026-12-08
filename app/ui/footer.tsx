import Image from "next/image";

/** 회사 홈페이지 하단처럼 작게 넣는 사이트 정보. */
export function SiteFooter({ year }: { year: number }) {
  return (
    <footer className="site-footer">
      <div className="page footer-inner">
        <div className="footer-top">
          <span className="footer-brand">
            <Image src="/unibi-bee.png" width={22} height={22} alt="" />유니비
          </span>
          <nav className="footer-links" aria-label="사이트 정보">
            <a href="/manage">공고 관리</a>
            <a href="/llms.txt">AI 에이전트 안내</a>
            <a href="/api/bot/feed">카톡 봇 피드</a>
          </nav>
        </div>
        <p className="footer-note">유니비는 공개된 공모전·대외활동 공고를 모아 보여 줍니다. 접수 조건과 일정은 반드시 주최기관 원문에서 확인하세요.</p>
        <address className="footer-meta">
          <span>개발 권용현</span>
          <span>문의 <a href="mailto:yhkwon2004@gmail.com">yhkwon2004@gmail.com</a></span>
        </address>
        <p className="footer-copy">© {year} 유니비. All rights reserved.</p>
      </div>
    </footer>
  );
}
