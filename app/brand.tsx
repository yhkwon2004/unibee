import Image from "next/image";
import Link from "next/link";

export function Brand() {
  return (
    <Link href="/" className="brand" aria-label="유니비 홈">
      <Image className="brand-image" src="/unibi-bee.png" width={40} height={40} alt="" priority />
      <span className="brand-name">유니비</span>
    </Link>
  );
}
