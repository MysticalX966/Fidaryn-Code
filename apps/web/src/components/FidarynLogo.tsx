import type { SVGProps } from "react";

/** The FIDARYN Code logo from the boot screen: the mark, the FIDARYN wordmark and the CODE line. */
export function FidarynLogo(props: SVGProps<SVGSVGElement>) {
  return (
    <svg {...props} viewBox="450 310 9720 1470" xmlns="http://www.w3.org/2000/svg">
      <g transform="translate(250 200)">
        <g transform="scale(26.35)">
          <g stroke="currentColor" strokeWidth="3.5" strokeLinecap="round" fill="none">
            <line x1="16" y1="10" x2="16" y2="54" />
            <line x1="16" y1="10" x2="52" y2="10" />
            <line x1="16" y1="32" x2="40" y2="32" />
          </g>
          <circle cx="16" cy="10" r="5" fill="currentColor" />
          <circle cx="34" cy="10" r="4" fill="currentColor" />
          <circle cx="52" cy="10" r="5" fill="currentColor" />
          <circle cx="16" cy="54" r="5" fill="currentColor" />
          <circle cx="40" cy="32" r="5" fill="currentColor" />
          <circle cx="16" cy="32" r="7.5" fill="var(--color-brand-indigo)" />
        </g>
        <g transform="translate(1858.6 293)">
          <path
            fill="currentColor"
            d="M0 91L1008 91L1008 281L250 281L250 366L870 366L870 536L250 536L250 731L0 731L0 91ZM1508 91L2228 91Q2363 91 2451 117Q2539 143 2589 188Q2639 233 2659.5 290.5Q2680 348 2680 411L2680 411Q2680 474 2657 531.5Q2634 589 2581.5 634Q2529 679 2442.5 705Q2356 731 2228 731L2228 731L1508 731L1508 91ZM1758 291L1758 531L2218 531Q2274 531 2313 523.5Q2352 516 2375.5 501Q2399 486 2409.5 463.5Q2420 441 2420 411L2420 411Q2420 381 2409.5 358.5Q2399 336 2375.5 321Q2352 306 2313 298.5Q2274 291 2218 291L2218 291L1758 291ZM3125 731L2850 731L3279 91L3557 91L3990 731L3715 731L3652 634L3187 634L3125 731ZM3284 484L3555 484L3419 274L3284 484ZM4420 731L4170 731L4170 91L4943 91Q5034 91 5106.5 111.5Q5179 132 5221.5 180Q5264 228 5264 311L5264 311Q5264 366 5244 402Q5224 438 5189 458Q5154 478 5109 487L5109 487Q5100 489 5092 490L5092 490Q5110 492 5126 494L5126 494Q5190 503 5215.5 526.5Q5241 550 5241 594L5241 594L5241 731L4991 731L4991 624Q4991 594 4979.5 578.5Q4968 563 4929.5 557Q4891 551 4811 551L4811 551L4420 551L4420 731ZM4420 291L4420 384L4943 384Q4973 384 4993.5 374Q5014 364 5014 336L5014 336Q5014 310 4993.5 300.5Q4973 291 4943 291L4943 291L4420 291ZM6202 91L6497 91L6092 568L6092 731L5842 731L5842 568L5437 91L5732 91L5968 389L6202 91ZM6922 91L7582 480L7582 91L7832 91L7832 731L7582 731L6922 349L6922 731L6672 731L6672 91L6922 91Z"
          />
          <rect x="1168" y="0" width="180" height="392.9" fill="var(--color-brand-indigo)" />
          <rect x="1168" y="535.8" width="180" height="285.6" fill="currentColor" />
        </g>
        <g fill="var(--color-brand-indigo)" fillRule="evenodd">
          <g transform="translate(5190 1325)">
            <path
              transform="scale(.359375)"
              d="M900 0H160Q0 0 0 160V480Q0 640 160 640H900V540H175Q100 540 100 465V175Q100 100 175 100H900Z"
            />
            <path
              transform="translate(460 0) scale(.359375)"
              d="M170 0H770Q940 0 940 170V470Q940 640 770 640H170Q0 640 0 470V170Q0 0 170 0ZM175 100Q100 100 100 175V465Q100 540 175 540H765Q840 540 840 465V175Q840 100 765 100Z"
            />
            <path
              transform="translate(930 0) scale(.359375)"
              d="M0 0H690Q940 0 940 240V400Q940 640 690 640H0ZM100 100V540H685Q840 540 840 396V244Q840 100 685 100Z"
            />
            <path
              transform="translate(1400 0) scale(.359375)"
              d="M0 0H870V100H100V270H760V370H100V540H870V640H0Z"
            />
          </g>
          <rect x="1858.6" y="1433" width="3090" height="14" />
          <rect x="7190" y="1433" width="2700" height="14" />
        </g>
      </g>
    </svg>
  );
}
