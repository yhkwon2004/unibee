"use client";

import { useState } from "react";
import { posterTone, type Contest } from "../../lib/contests";
import { localPoster } from "../../lib/site";

type Variant = "cover" | "hero" | "thumb";

/**
 * 포스터가 없거나 불러오지 못한 자리. 분야마다 다른 색조 위에 분야 이름을 크게 적어
 * 빈 칸 대신 정보가 있는 면으로 보이게 한다. 분야 이름은 카드에 이미 있으므로 장식으로 숨긴다.
 */
export function PosterFallback({ item, variant, note = "포스터 이미지 준비 중" }: {
  item: Contest; variant: Variant; note?: string;
}) {
  return (
    <div className={`poster-fallback poster-fallback-${variant}`} data-tone={posterTone(item.category)}>
      {variant !== "thumb" && <span className="poster-fallback-field" aria-hidden="true">분야</span>}
      <span className="poster-fallback-category" aria-hidden="true">{item.category}</span>
      {variant !== "thumb" && <span className="poster-fallback-rule" aria-hidden="true" />}
      <span className={variant === "thumb" ? "sr-only" : "poster-fallback-note"}>{note}</span>
    </div>
  );
}

/**
 * 공고 포스터. 세로 포스터는 카드를 꽉 채우고, 가로로 긴 배너는 잘리지 않게 전체를 보여 주며
 * 뒤에 같은 이미지를 흐리게 깔아 빈 여백을 메운다.
 */
export function Poster({ item, variant, priority = false }: { item: Contest; variant: Variant; priority?: boolean }) {
  const [failed, setFailed] = useState(false);
  const [fit, setFit] = useState<"cover" | "contain">("cover");
  const url = localPoster(item.posterUrl);
  if (!url || failed) {
    return <PosterFallback item={item} variant={variant} note={failed ? "포스터 이미지를 불러오지 못했습니다" : undefined} />;
  }

  function inspect(image: HTMLImageElement | null) {
    if (!image?.complete) return;
    if (!image.naturalWidth) setFailed(true);
    else if (variant !== "hero") setFit(image.naturalWidth > 0.95 * image.naturalHeight ? "contain" : "cover");
  }

  return (
    <div className={`poster poster-${variant}`} data-fit={fit}
      style={fit === "contain" ? { "--poster": `url("${url.replace(/["\\\n]/g, encodeURIComponent)}")` } as React.CSSProperties : undefined}>
      <img
        src={url}
        alt={variant === "hero" ? `${item.title} 포스터` : ""}
        width={variant === "thumb" ? 56 : 600}
        height={variant === "thumb" ? 72 : 800}
        ref={inspect}
        onLoad={(event) => inspect(event.currentTarget)}
        onError={() => setFailed(true)}
        loading={priority ? "eager" : "lazy"}
        fetchPriority={priority ? "high" : "auto"}
        decoding="async"
        referrerPolicy="no-referrer"
      />
    </div>
  );
}
