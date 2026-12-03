import { useId } from 'react';

interface CompanyLogoProps {
  name: string;
  tagline: string;
  customLogoDataUrl?: string;
  className?: string;
}

export function CompanyLogo({
  name,
  tagline,
  customLogoDataUrl,
  className = 'w-full h-full',
}: CompanyLogoProps) {
  const uid = useId().replace(/:/g, '_');

  if (customLogoDataUrl) {
    return (
      <img
        src={customLogoDataUrl}
        alt={`Logo ${name || 'MCO GROUPE'}`}
        referrerPolicy="no-referrer"
        className={`${className} object-contain rounded-full`}
      />
    );
  }

  const cleanName = (name || 'MCO GROUPE').toUpperCase();
  const cleanTag = (
    tagline || 'PRODUITS LOCAUX • LOGICIELS • MARKETING'
  ).toUpperCase();

  return (
    <svg
      viewBox="0 0 220 220"
      className={`${className} block`}
      xmlns="http://www.w3.org/2000/svg"
      aria-label={`Logo ${cleanName}`}
    >
      <circle
        cx="110"
        cy="110"
        r="102"
        fill="#ffffff"
        stroke="#18181b"
        strokeWidth="4.5"
      />
      <circle
        cx="110"
        cy="110"
        r="95"
        fill="none"
        stroke="#18181b"
        strokeWidth="1"
      />
      <defs>
        <path id={`${uid}_top`} d="M 30,110 A 80,80 0 1,1 190,110" />
        <path id={`${uid}_bot`} d="M 26,114 A 84,84 0 0,0 194,114" />
      </defs>
      <text
        fill="#18181b"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="700"
        fontSize="18.5"
        letterSpacing="3.5"
      >
        <textPath href={`#${uid}_top`} startOffset="50%" textAnchor="middle">
          {cleanName}
        </textPath>
      </text>
      <text
        fill="#18181b"
        fontFamily="Plus Jakarta Sans, sans-serif"
        fontWeight="600"
        fontSize="8.4"
        letterSpacing="1.3"
      >
        <textPath href={`#${uid}_bot`} startOffset="50%" textAnchor="middle">
          {cleanTag}
        </textPath>
      </text>
      <path
        d="M98 70 L90 77 L98 84 M122 70 L130 77 L122 84 M113 67 L107 87"
        stroke="#18181b"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M84 134 L84 84"
        stroke="#18181b"
        strokeWidth="2.4"
        strokeLinecap="round"
      />
      <ellipse
        cx="79"
        cy="94"
        rx="4.2"
        ry="2.3"
        transform="rotate(-35 79 94)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <ellipse
        cx="89"
        cy="94"
        rx="4.2"
        ry="2.3"
        transform="rotate(35 89 94)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <ellipse
        cx="79"
        cy="105"
        rx="4.2"
        ry="2.3"
        transform="rotate(-35 79 105)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <ellipse
        cx="89"
        cy="105"
        rx="4.2"
        ry="2.3"
        transform="rotate(35 89 105)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <ellipse
        cx="79"
        cy="116"
        rx="4.2"
        ry="2.3"
        transform="rotate(-35 79 116)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <ellipse
        cx="89"
        cy="116"
        rx="4.2"
        ry="2.3"
        transform="rotate(35 89 116)"
        fill="none"
        stroke="#18181b"
        strokeWidth="2"
      />
      <path
        d="M114 114 L123 104 L131 109 L144 92"
        stroke="#18181b"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <path
        d="M136 92 L144 92 L144 100"
        stroke="#18181b"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
      <line
        x1="123"
        y1="113"
        x2="123"
        y2="132"
        stroke="#18181b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="133"
        y1="115"
        x2="133"
        y2="132"
        stroke="#18181b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <line
        x1="143"
        y1="106"
        x2="143"
        y2="132"
        stroke="#18181b"
        strokeWidth="2.2"
        strokeLinecap="round"
      />
      <path
        d="M92 126 L104 116 C108 113 114 114 118 118 L128 126 L116 138 C112 141 106 141 102 137 L92 126 Z"
        fill="#ffffff"
        stroke="#18181b"
        strokeWidth="2.3"
        strokeLinejoin="round"
      />
      <path
        d="M98 134 L106 142 M103 130 L111 138 M108 126 L116 134"
        stroke="#18181b"
        strokeWidth="2.1"
        strokeLinecap="round"
      />
    </svg>
  );
}
