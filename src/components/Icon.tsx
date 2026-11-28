import type { ReactNode } from 'react';

const PATHS: Record<string, ReactNode> = {
  undo: (
    <>
      <path d="M9 14 4 9l5-5" />
      <path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11" />
    </>
  ),
  redo: (
    <>
      <path d="m15 14 5-5-5-5" />
      <path d="M20 9H9.5a5.5 5.5 0 0 0 0 11H13" />
    </>
  ),
  child: (
    <>
      <rect x="2.5" y="9" width="7" height="6" rx="1.5" />
      <rect x="15" y="3.5" width="6.5" height="5" rx="1.5" />
      <rect x="15" y="15.5" width="6.5" height="5" rx="1.5" />
      <path d="M9.5 12h3M12.5 6v12M12.5 6H15M12.5 18H15" />
    </>
  ),
  sibling: (
    <>
      <rect x="5" y="3" width="14" height="6.5" rx="1.5" />
      <rect x="5" y="14.5" width="14" height="6.5" rx="1.5" strokeDasharray="2.5 2" />
    </>
  ),
  trash: (
    <>
      <path d="M4 7h16" />
      <path d="M10 11v6M14 11v6" />
      <path d="M6 7l1 13h10l1-13" />
      <path d="M9 7V4h6v3" />
    </>
  ),
  plus: <path d="M12 5v14M5 12h14" />,
  minus: <path d="M5 12h14" />,
  fit: <path d="M4 9V4h5M20 9V4h-5M4 15v5h5M20 15v5h-5" />,
  download: (
    <>
      <path d="M12 4v11" />
      <path d="m7 10 5 5 5-5" />
      <path d="M5 20h14" />
    </>
  ),
  upload: (
    <>
      <path d="M12 15V4" />
      <path d="m7 9 5-5 5 5" />
      <path d="M5 20h14" />
    </>
  ),
  file: (
    <>
      <path d="M14 3H6v18h12V7z" />
      <path d="M14 3v4h4" />
      <path d="M12 11v6M9 14h6" />
    </>
  ),
  help: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.6.3-1 .8-1 1.5v.4" />
      <path d="M12 16.8h.01" />
    </>
  ),
  collapse: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8" />
    </>
  ),
  expand: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M8 12h8M12 8v8" />
    </>
  ),
  reset: (
    <>
      <circle cx="12" cy="12" r="8" />
      <path d="M6.5 17.5 17.5 6.5" />
    </>
  ),
  mindmap: (
    <>
      <circle cx="12" cy="12" r="2.6" />
      <circle cx="4.5" cy="6" r="1.8" />
      <circle cx="4.5" cy="18" r="1.8" />
      <circle cx="19.5" cy="6" r="1.8" />
      <circle cx="19.5" cy="18" r="1.8" />
      <path d="M9.6 11C8 9 7.5 7 6.2 6.4M9.6 13C8 15 7.5 17 6.2 17.6M14.4 11c1.6-2 2.1-4 3.4-4.6M14.4 13c1.6 2 2.1 4 3.4 4.6" />
    </>
  ),
  diagram: (
    <>
      <rect x="3" y="3" width="8" height="6" rx="1.5" />
      <rect x="13" y="15" width="8" height="6" rx="1.5" />
      <path d="M7 9v4.5a1.5 1.5 0 0 0 1.5 1.5H13" />
    </>
  ),
  cursor: <path d="M5 3.5 18.5 10l-6 1.8-2.3 6.2z" />,
  hand: (
    <>
      <path d="M8 13V5.5a1.5 1.5 0 0 1 3 0V11" />
      <path d="M11 10.5V4a1.5 1.5 0 0 1 3 0v6.5" />
      <path d="M14 10.5V6a1.5 1.5 0 0 1 3 0v8a6 6 0 0 1-6 6h-.6a6 6 0 0 1-4.7-2.3L3.4 15a1.5 1.5 0 0 1 2.3-1.9L8 15" />
    </>
  ),
  rect: <rect x="3.5" y="6" width="17" height="12" />,
  rounded: <rect x="3.5" y="6" width="17" height="12" rx="4" />,
  ellipse: <ellipse cx="12" cy="12" rx="9" ry="6.5" />,
  diamond: <path d="M12 3.5 20.5 12 12 20.5 3.5 12z" />,
  sticky: (
    <>
      <path d="M4 4h16v10l-6 6H4z" />
      <path d="M14 20v-6h6" />
    </>
  ),
  text: <path d="M5 6V4.5h14V6M12 4.5v15M9 19.5h6" />,
  connector: (
    <>
      <path d="M4 20 20 4" />
      <path d="M12 4h8v8" />
    </>
  ),
  elbow: (
    <>
      <path d="M4 6h8v12h8" />
    </>
  ),
  curve: <path d="M4 18C12 18 12 6 20 6" />,
  straight: <path d="M4 18 20 6" />,
  arrowEnd: (
    <>
      <path d="M3 12h16" />
      <path d="m14 7 5 5-5 5" />
    </>
  ),
  arrowStart: (
    <>
      <path d="M5 12h16" />
      <path d="m10 7-5 5 5 5" />
    </>
  ),
  front: (
    <>
      <rect x="9" y="9" width="11" height="11" rx="1.5" fill="currentColor" fillOpacity=".25" />
      <path d="M15 5V4.5A1.5 1.5 0 0 0 13.5 3h-9A1.5 1.5 0 0 0 3 4.5v9A1.5 1.5 0 0 0 4.5 15H5" />
    </>
  ),
  back: (
    <>
      <rect x="3" y="3" width="11" height="11" rx="1.5" fill="currentColor" fillOpacity=".25" />
      <path d="M17 9h1.5A1.5 1.5 0 0 1 20 10.5v8a1.5 1.5 0 0 1-1.5 1.5h-8A1.5 1.5 0 0 1 9 18.5V17" />
    </>
  ),
  sun: (
    <>
      <circle cx="12" cy="12" r="4" />
      <path d="M12 2.5v2M12 19.5v2M4.6 4.6 6 6M18 18l1.4 1.4M2.5 12h2M19.5 12h2M4.6 19.4 6 18M18 6l1.4-1.4" />
    </>
  ),
  moon: <path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" />,
  monitor: (
    <>
      <rect x="3" y="4" width="18" height="12" rx="2" />
      <path d="M8 20h8M12 16v4" />
    </>
  ),
  chevron: <path d="m6 9 6 6 6-6" />,
  close: <path d="M6 6l12 12M18 6 6 18" />,
};

export type IconName = keyof typeof PATHS;

export function Icon({ name, size = 18 }: { name: IconName; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth={1.8}
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden
    >
      {PATHS[name]}
    </svg>
  );
}

export function Logo({ size = 22 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden>
      <path d="M12 12C15 12 15 5 19 5M12 12c3 0 3 7 7 7M12 12C9 12 9 6 5 6M12 12c-3 0-3 6-7 6" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" opacity=".55" />
      <circle cx="12" cy="12" r="3.6" fill="currentColor" />
      <circle cx="19.5" cy="5" r="2" fill="#ec4899" />
      <circle cx="19.5" cy="19" r="2" fill="#10b981" />
      <circle cx="4.5" cy="6" r="2" fill="#6366f1" />
      <circle cx="4.5" cy="18" r="2" fill="#f59e0b" />
    </svg>
  );
}

export function IconButton({
  icon,
  label,
  onClick,
  disabled,
  active,
}: {
  icon: keyof typeof PATHS;
  label: string;
  onClick: () => void;
  disabled?: boolean;
  active?: boolean;
}) {
  return (
    <button className={`icon-btn${active ? ' active' : ''}`} title={label} aria-label={label} disabled={disabled} onClick={onClick}>
      <Icon name={icon} />
    </button>
  );
}
