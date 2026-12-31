import type { SVGProps } from "react";

const paths = {
  dashboard: "M3 13h8V3H3v10Zm0 8h8v-6H3v6Zm10 0h8V11h-8v10Zm0-18v6h8V3h-8Z",
  customers:
    "M16 11a4 4 0 1 0-4-4 4 4 0 0 0 4 4Zm-8 0a3 3 0 1 0-3-3 3 3 0 0 0 3 3Zm0 2c-2.7 0-8 1.3-8 4v3h6v-3c0-1.1.5-2.1 1.4-2.9A11 11 0 0 0 8 13Zm8 0c-2.7 0-8 1.3-8 4v3h16v-3c0-2.7-5.3-4-8-4Z",
  ruler: "M3 17.5 17.5 3 21 6.5 6.5 21 3 17.5Zm4-1 1.5 1.5M9.5 14l2.5 2.5M12 11.5l1.5 1.5M14.5 9l2.5 2.5M17 6.5 18.5 8",
  template: "M5 3h14v18H5V3Zm4 4h6M9 11h6M9 15h4",
  staff: "M12 12a5 5 0 1 0-5-5 5 5 0 0 0 5 5Zm0 2c-4 0-9 2-9 5v2h18v-2c0-3-5-5-9-5Z",
  shield: "M12 2 4 5v6c0 5 3.4 9.7 8 11 4.6-1.3 8-6 8-11V5l-8-3Z",
  history: "M13 3a9 9 0 1 0 9 9h-2a7 7 0 1 1-2.05-4.95L15 10h7V3l-2.64 2.64A9 9 0 0 0 13 3Zm-1 5v5l4 2",
  search: "m21 21-4.35-4.35M11 18a7 7 0 1 1 0-14 7 7 0 0 1 0 14Z",
  menu: "M3 6h18M3 12h18M3 18h18",
  close: "M6 6l12 12M18 6 6 18",
  plus: "M12 5v14M5 12h14",
  chevronLeft: "m15 18-6-6 6-6",
  chevronRight: "m9 18 6-6-6-6",
  chevronDown: "m6 9 6 6 6-6",
  check: "m5 12 5 5L20 7",
  alert: "M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0Z",
  info: "M12 16v-4m0-4h.01M22 12a10 10 0 1 1-20 0 10 10 0 0 1 20 0Z",
  logout: "M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4m7 14 5-5-5-5m5 5H9",
  user: "M20 21v-2a4 4 0 0 0-4-4H8a4 4 0 0 0-4 4v2m8-10a4 4 0 1 0 0-8 4 4 0 0 0 0 8Z",
  edit: "M12 20h9M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5Z",
  trash: "M3 6h18M8 6V4h8v2m-9 0 1 14h8l1-14",
  compare: "M8 3v18M16 3v18M3 8h5M16 16h5",
  sidebar: "M4 4h16v16H4V4Zm5 0v16",
  scissors: "M6 9a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm0 12a3 3 0 1 0 0-6 3 3 0 0 0 0 6Zm2.1-13.9L20 19M14.5 12.5 20 5M8.1 16.9 12 13",
  orders: "M6 7h12l-1 13H7L6 7Zm3 0V5a3 3 0 0 1 6 0v2",
  print: "M6 9V3h12v6M6 18H4v-7h16v7h-2M8 14h8v7H8v-7Z",
  upload: "M12 16V4m0 0-4 4m4-4 4 4M4 16v4h16v-4",
  paperclip: "m21 11-8.5 8.5a5 5 0 0 1-7-7L14 4a3.5 3.5 0 0 1 5 5l-8.5 8.5a2 2 0 0 1-3-3L15 7",
  rupee: "M6 4h12M6 9h12M9 4c6 0 6 10 0 10H6l9 7",
  board: "M4 4h4v16H4V4Zm6 0h4v10h-4V4Zm6 0h4v13h-4V4Z",
  calendar: "M7 3v3m10-3v3M4 9h16M5 5h14v15H5V5Z",
  clipboard: "M9 3h6v3H9V3ZM7 4.5H5V21h14V4.5h-2M8 11h8M8 15h5",
  play: "M7 4v16l13-8L7 4Z",
  pause: "M8 5v14M16 5v14",
  bell: "M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9m4.3 13a2 2 0 0 0 3.4 0",
  box: "M21 8 12 3 3 8v8l9 5 9-5V8ZM3 8l9 5 9-5m-9 5v8",
} as const;

export type IconName = keyof typeof paths;

export function Icon({ name, size = 20, ...rest }: { name: IconName; size?: number } & SVGProps<SVGSVGElement>) {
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
      aria-hidden="true"
      focusable="false"
      {...rest}
    >
      <path d={paths[name]} />
    </svg>
  );
}
