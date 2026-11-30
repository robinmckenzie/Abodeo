// PROTOTYPE, throwaway. The house that grows with each level, from an empty
// plot towards the house in the logo, and past it.
import { useId } from "react";

const navy = "#1d2b3f";
const green = "#7cb034";
const darkGreen = "#2f7d32";
const cream = "#fbf7ec";

function Part({
  from,
  level,
  children,
  order = 0,
}: {
  from: number;
  level: number;
  children: React.ReactNode;
  order?: number;
}) {
  if (level < from) return null;
  return (
    <g
      className="discovery-house-part"
      style={{ animationDelay: `${order * 0.12}s` }}
    >
      {children}
    </g>
  );
}

// Level is 0 to 5.
export function DiscoveryHouse({ level }: { level: number }) {
  const clip = useId();
  const isLit = level >= 4;
  return (
    <svg
      className="discovery-house"
      viewBox="0 0 200 200"
      aria-hidden="true"
      data-level={level}
    >
      <clipPath id={clip}>
        <circle cx="100" cy="100" r="98" />
      </clipPath>
      <g clipPath={`url(#${clip})`}>
        <rect className="discovery-house-sky" width="200" height="200" />
        <Part from={4} level={level} order={4}>
          <circle cx="160" cy="46" r="15" fill="#ffd76a" />
        </Part>
        <Part from={2} level={level} order={3}>
          <g className="discovery-house-cloud" fill="#fff" opacity="0.9">
            <circle cx="34" cy="52" r="9" />
            <circle cx="46" cy="46" r="12" />
            <circle cx="59" cy="52" r="9" />
            <rect x="32" y="50" width="30" height="11" rx="5" />
          </g>
        </Part>
        <path d="M-10 152 Q100 118 210 152 V210 H-10Z" className="discovery-house-hill" />
        <path d="M-10 168 Q80 138 210 166 V210 H-10Z" fill={level >= 3 ? green : "#a9b98a"} />

        {level === 0 && (
          <g className="discovery-house-part">
            <path
              d="M52 160 L68 138 M148 160 L132 138 M68 138 H132 M52 160 H148"
              stroke="#b99a6b"
              strokeWidth="2"
              strokeDasharray="5 4"
              fill="none"
            />
            {[
              [52, 160],
              [148, 160],
              [68, 138],
              [132, 138],
            ].map(([x, y]) => (
              <rect key={x} x={x - 2} y={y - 12} width="4" height="15" rx="1" fill="#8a6a43" />
            ))}
            <rect x="97" y="108" width="5" height="46" rx="1" fill="#8a6a43" />
            <rect x="76" y="92" width="48" height="24" rx="3" fill={cream} stroke="#8a6a43" strokeWidth="2" />
            <text x="100" y="109" textAnchor="middle" fontSize="13" fontWeight="700" fill={navy}>
              HOME?
            </text>
          </g>
        )}

        {/* The villa's wing and its tree are behind the house. */}
        <Part from={5} level={level} order={0}>
          <rect x="132" y="106" width="48" height="52" fill="#f3ecd9" />
          <path d="M126 110 L136 96 H180 L190 110Z" fill={navy} />
          <rect x="142" y="120" width="12" height="16" rx="1.5" fill="#ffd98a" />
          <rect x="161" y="120" width="12" height="16" rx="1.5" fill="#ffd98a" />
        </Part>
        <Part from={3} level={level} order={1}>
          <rect x="35" y="110" width="7" height="52" rx="2" fill="#6b4a2f" />
          <circle cx="38" cy="90" r="24" fill={green} />
          <circle cx="28" cy="106" r="17" fill={darkGreen} />
          <circle cx="49" cy="108" r="15" fill={green} />
        </Part>

        <Part from={1} level={level}>
          <path d="M64 100 L100 70 L136 100 V160 H64Z" fill={cream} />
          <path d="M64 100 L100 70 V160 H64Z" fill="#efe8d6" opacity="0.5" />
        </Part>
        <Part from={1} level={level} order={1}>
          <rect x="89" y="125" width="22" height="35" rx="1.5" fill="#a9742f" />
          <circle cx="106" cy="143" r="1.8" fill="#fff" />
          <rect x="85" y="120" width="30" height="5" rx="1" fill="#cfcabd" />
        </Part>
        <Part from={4} level={level} order={2}>
          <rect x="120" y="66" width="13" height="30" rx="1.5" fill={navy} />
          <g fill="#fff">
            {[0, 1, 2].map((puff) => (
              <circle
                key={puff}
                className="discovery-house-smoke"
                cx="126"
                cy="60"
                r="5"
                style={{ animationDelay: `${puff}s` }}
              />
            ))}
          </g>
        </Part>
        <Part from={2} level={level}>
          <path
            d="M54 104 L100 64 L146 104"
            fill="none"
            stroke={navy}
            strokeWidth="11"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        </Part>
        <Part from={2} level={level} order={2}>
          <g fill={isLit ? "#ffd98a" : navy} className="discovery-house-window">
            <rect x="91" y="93" width="8" height="8" rx="1.5" />
            <rect x="101" y="93" width="8" height="8" rx="1.5" />
            <rect x="91" y="103" width="8" height="8" rx="1.5" />
            <rect x="101" y="103" width="8" height="8" rx="1.5" />
          </g>
        </Part>

        <Part from={3} level={level} order={2}>
          <path d="M91 160 Q108 170 92 180 Q78 188 74 204 H104 Q102 190 116 180 Q126 169 109 160Z" fill="#e9e2d1" />
        </Part>
        <Part from={3} level={level} order={3}>
          <circle cx="146" cy="154" r="13" fill={darkGreen} />
          <circle cx="163" cy="156" r="15" fill={green} />
          {[
            [142, 150],
            [156, 146],
            [166, 157],
          ].map(([x, y]) => (
            <g key={x}>
              <circle cx={x} cy={y} r="4.2" fill="#fff" />
              <circle cx={x} cy={y} r="1.7" fill="#f2b632" />
            </g>
          ))}
        </Part>
        <Part from={3} level={level} order={4}>
          <path d="M46 176 Q44 158 36 152 M52 176 Q54 156 58 148 M60 176 Q64 162 72 156" stroke={darkGreen} strokeWidth="3" fill="none" strokeLinecap="round" />
          {[
            [36, 150],
            [58, 146],
            [72, 154],
          ].map(([x, y]) => (
            <ellipse key={x} cx={x} cy={y} rx="3.6" ry="7.5" fill="#8c69c1" />
          ))}
        </Part>
        <Part from={5} level={level} order={3}>
          <ellipse cx="152" cy="182" rx="30" ry="9" fill="#e9e2d1" />
          <ellipse cx="152" cy="181" rx="26" ry="6.5" fill="#74c6ec" />
          <rect x="70" y="34" width="2.5" height="54" fill="#8a6a43" />
          <path className="discovery-house-flag" d="M72 35 Q82 30 92 36 V50 Q82 45 72 50Z" fill="#d9583b" />
        </Part>
      </g>
      <circle cx="100" cy="100" r="97" fill="none" className="discovery-house-rim" />
    </svg>
  );
}
