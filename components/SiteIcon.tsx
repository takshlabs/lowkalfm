import { sitePath } from "@/lib/site-path";

type SiteIconProps = {
  name: string;
  size?: number;
  className?: string;
};

export function SiteIcon({ name, size = 24, className }: SiteIconProps) {
  return (
    <svg className={className ? `lowkal-icon ${className}` : "lowkal-icon"} width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" focusable="false">
      <use href={sitePath(`/icons/css-gg.svg#${name}`)} />
    </svg>
  );
}
