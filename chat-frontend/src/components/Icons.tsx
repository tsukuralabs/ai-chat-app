import type { SVGProps } from 'react'
import { colors } from '../utils/colors'

type IconProps = SVGProps<SVGSVGElement>

const palette = colors

export function ChatMateLogoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 36 36" fill="none" aria-hidden="true" {...props}>
      <rect x="3" y="4" width="30" height="24" rx="11" fill="currentColor" />
      <path d="M9 24.5L7.2 31.2L14.8 26.8H9Z" fill="currentColor" />
      <circle cx="12.5" cy="16" r="2" fill={palette.surface} />
      <circle cx="18" cy="16" r="2" fill={palette.surface} />
      <circle cx="23.5" cy="16" r="2" fill={palette.surface} />
    </svg>
  )
}

export function ChatIllustration(props: IconProps) {
  return (
    <svg viewBox="0 0 360 220" fill="none" aria-hidden="true" {...props}>
      <defs>
        <filter
          id="bubble-shadow-primary"
          x="85"
          y="20"
          width="240"
          height="145"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feDropShadow
            dx="0"
            dy="14"
            stdDeviation="14"
            floodColor={palette.primary}
            floodOpacity="0.22"
          />
        </filter>
        <filter
          id="bubble-shadow-white"
          x="18"
          y="78"
          width="230"
          height="130"
          filterUnits="userSpaceOnUse"
          colorInterpolationFilters="sRGB"
        >
          <feDropShadow
            dx="0"
            dy="12"
            stdDeviation="12"
            floodColor={palette.text}
            floodOpacity="0.09"
          />
        </filter>
        <linearGradient
          id="primary-bubble-grad"
          x1="110"
          y1="40"
          x2="300"
          y2="130"
          gradientUnits="userSpaceOnUse"
        >
          <stop stopColor={palette.primary} />
          <stop offset="1" stopColor={palette.primaryHover} />
        </linearGradient>
      </defs>

      {/* Accent burst lines top-right */}
      <path
        d="M277 32L280 18M291 39L303 28M298 53L312 52"
        stroke={palette.primary}
        strokeWidth="3.2"
        strokeLinecap="round"
        opacity="0.75"
      />

      {/* Top-right primary chat bubble */}
      <g transform="rotate(6 205 86)" filter="url(#bubble-shadow-primary)">
        <rect
          x="110"
          y="40"
          width="192"
          height="84"
          rx="16"
          fill="url(#primary-bubble-grad)"
        />
        <path d="M262 122L281 138L278 118Z" fill={palette.primaryHover} />

        {/* Avatar circle */}
        <circle cx="147" cy="82" r="20" fill={palette.surface} opacity="0.95" />
        <circle cx="147" cy="76" r="6.5" fill={palette.primary} opacity="0.85" />
        <path
          d="M135.5 94.5C137.4 88.8 141.8 86 147 86C152.2 86 156.6 88.8 158.5 94.5"
          fill={palette.primary}
          opacity="0.85"
        />

        {/* Message skeleton bars */}
        <rect
          x="182"
          y="70"
          width="90"
          height="8"
          rx="4"
          fill={palette.surface}
          opacity="0.52"
        />
        <rect
          x="182"
          y="87"
          width="66"
          height="8"
          rx="4"
          fill={palette.surface}
          opacity="0.38"
        />
      </g>

      {/* Bottom-left white chat bubble */}
      <g transform="rotate(-4 132 140)" filter="url(#bubble-shadow-white)">
        <rect
          x="42"
          y="96"
          width="180"
          height="78"
          rx="16"
          fill={palette.surface}
          stroke={palette.border}
          strokeWidth="1"
        />
        <path d="M62 172L52 189L78 172Z" fill={palette.surface} />

        {/* Avatar circle */}
        <circle cx="77" cy="135" r="18" fill={palette.primaryBackground} />
        <circle cx="77" cy="130" r="5.5" fill={palette.textSecondary} />
        <path
          d="M67 146C68.6 141 72.3 138.5 77 138.5C81.7 138.5 85.4 141 87 146"
          fill={palette.textSecondary}
        />

        {/* Message skeleton bars */}
        <rect
          x="109"
          y="124"
          width="84"
          height="7"
          rx="3.5"
          fill={palette.border}
        />
        <rect
          x="109"
          y="139"
          width="62"
          height="7"
          rx="3.5"
          fill={palette.primaryBackground}
        />
      </g>
    </svg>
  )
}

export function UserIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="12" cy="8" r="4" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M4.5 20a7.5 7.5 0 0 1 15 0"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function MailIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect
        x="3"
        y="5"
        width="18"
        height="14"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m4.5 7 7.5 5.5L19.5 7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function PhoneIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M6.6 3.5h2.7a1.3 1.3 0 0 1 1.28 1.09l.44 2.63a1.3 1.3 0 0 1-.4 1.17L9.2 9.7a12.5 12.5 0 0 0 5.1 5.1l1.31-1.42a1.3 1.3 0 0 1 1.17-.4l2.63.44a1.3 1.3 0 0 1 1.09 1.28v2.7a1.5 1.5 0 0 1-1.63 1.5A15.87 15.87 0 0 1 5.1 5.13 1.5 1.5 0 0 1 6.6 3.5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function LockIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect
        x="4.5"
        y="10.5"
        width="15"
        height="10"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="M8 10.5V7.5a4 4 0 1 1 8 0v3"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function EyeIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M2.5 12S6 6 12 6s9.5 6 9.5 6-3.5 6-9.5 6-9.5-6-9.5-6Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="2.75" stroke="currentColor" strokeWidth="1.75" />
    </svg>
  )
}

export function EyeOffIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M3 3l18 18M10.6 6.2A9.7 9.7 0 0 1 12 6c6 0 9.5 6 9.5 6a16.8 16.8 0 0 1-3.1 3.7M6.3 7.9A16.5 16.5 0 0 0 2.5 12s3.5 6 9.5 6c1.5 0 2.9-.37 4.1-.96"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SearchIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="11" cy="11" r="6.5" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="m16 16 4.5 4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function SendIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M21 3 10 14M21 3l-6.5 18-4.5-7-7-4.5L21 3Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function VideoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <rect
        x="3"
        y="6"
        width="13"
        height="12"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.75"
      />
      <path
        d="m16 10 5-3v10l-5-3v-4Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function InfoIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M12 11v5M12 8h.01"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function LogOutIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M9 21H5.5A2.5 2.5 0 0 1 3 18.5v-13A2.5 2.5 0 0 1 5.5 3H9M16 17l5-5-5-5M21 12H9"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function ArrowLeftIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M19 12H5M11 6l-6 6 6 6"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function UsersIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <circle cx="9" cy="8" r="3.25" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M3.5 19a5.5 5.5 0 0 1 11 0"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
      <circle cx="16.5" cy="9" r="2.5" stroke="currentColor" strokeWidth="1.75" />
      <path
        d="M16.5 14.5a4.5 4.5 0 0 1 4 4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function PlusIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 5v14M5 12h14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function XIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="m6 6 12 12M18 6 6 18"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
      />
    </svg>
  )
}

export function TrashIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4 7h16M10 11v6M14 11v6M6 7l1 12a2 2 0 0 0 2 2h6a2 2 0 0 0 2-2l1-12M9 7V4.5A1.5 1.5 0 0 1 10.5 3h3A1.5 1.5 0 0 1 15 4.5V7"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function PaperclipIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="m21.44 11.05-9.19 9.19a6 6 0 0 1-8.49-8.49l9.19-9.19a4 4 0 0 1 5.66 5.66l-9.2 9.19a2 2 0 0 1-2.83-2.83l8.49-8.48"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function FileIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M14 3H7a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h10a2 2 0 0 0 2-2V8l-5-5Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M14 3v5h5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function DownloadIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 4v11m0 0-4-4m4 4 4-4M5 19h14"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function SparklesIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M12 3l1.65 4.35L18 9l-4.35 1.65L12 15l-1.65-4.35L6 9l4.35-1.65L12 3Z"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinejoin="round"
      />
      <path
        d="M18.5 15l.8 2.2L21.5 18l-2.2.8-.8 2.2-.8-2.2-2.2-.8 2.2-.8.8-2.2Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinejoin="round"
      />
    </svg>
  )
}

export function TranslateIcon(props: IconProps) {
  return (
    <svg viewBox="0 0 24 24" fill="none" aria-hidden="true" {...props}>
      <path
        d="M4 5h10M9 3v2m2.5 0c-.8 4.2-3.4 7.7-6.5 9.8M6.5 9.5c1.3 1.8 3.2 3.6 5.5 4.8"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M13 20l3.75-9L20.5 20m-6-3h4.5"
        stroke="currentColor"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  )
}
