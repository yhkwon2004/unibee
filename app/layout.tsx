import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "유니비 | 공모전 갤러리",
  description: "대학생, 대학원생과 일반인이 참여할 수 있는 공모전과 경연대회를 찾아보세요.",
  icons: { icon: "/unibi-bee.png" },
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="ko"><body>{children}</body></html>;
}
