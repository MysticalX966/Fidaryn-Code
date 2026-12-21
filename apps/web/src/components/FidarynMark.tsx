import type { SVGProps } from "react";

export function FidarynMark(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="4 0 56 64" xmlns="http://www.w3.org/2000/svg">
      <path
        d="M16 54V10h36M16 32h24"
        stroke="currentColor"
        strokeWidth="3.5"
        strokeLinecap="round"
        fill="none"
      />
      <g fill="currentColor">
        <circle cx="16" cy="10" r="5" />
        <circle cx="34" cy="10" r="4" />
        <circle cx="52" cy="10" r="5" />
        <circle cx="16" cy="54" r="5" />
        <circle cx="40" cy="32" r="5" />
      </g>
      <circle cx="16" cy="32" r="7.5" fill="var(--color-brand-indigo)" />
    </svg>
  );
}
