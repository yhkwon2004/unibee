import Image from "next/image";

export function Brand() {
  return (
    <a href="/" className="brand">
      <Image className="brand-image" src="/unibi-bee.png" width={44} height={44} alt="" unoptimized />
      유니비
    </a>
  );
}
