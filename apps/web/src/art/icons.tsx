const shapes = {
  aim: 'M2 19H22M4 19L19 4M14 19Q14 14 11 12',
  power: 'M14 2L4 14H11L10 22L20 9H13Z',
  wind: 'M2 9H13a3 3 0 1 0-3-3M4 13H19a2.5 2.5 0 1 0-2.5-2.5M2 17H12a2.5 2.5 0 1 1-2.5 2.5',
  settings:
    'M9 4L10 2H14L15 4L17 5L20 5L22 9L20 11V13L22 15L20 19L17 19L15 20L14 22H10L9 20L7 19H4L2 15L4 13V11L2 9L4 5H7ZM16 12A4 4 0 1 1 8 12A4 4 0 1 1 16 12',
  globe: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M2 12H22M12 2Q3 12 12 22Q21 12 12 2',
  sound: 'M3 9H7L12 5V19L7 15H3ZM16 8Q20 12 16 16M19 5Q26 12 19 19',
  mute: 'M3 9H7L12 5V19L7 15H3ZM16 9L22 15M16 15L22 9',
  fire: 'M20 12A8 8 0 1 1 4 12A8 8 0 1 1 20 12M12 1V7M12 17V23M1 12H7M17 12H23M13 12A1 1 0 1 1 11 12A1 1 0 1 1 13 12',
  hangar: 'M2 21V8L12 3L22 8V21H18V11H6V21ZM7 15H17M7 19H17',
  plus: 'M4 12H20M12 4V20',
  left: 'M14 5L7 12L14 19',
  right: 'M10 5L17 12L10 19',
  down: 'M6 9L12 15L18 9',
  flip: 'M3 8H21L16 3M21 16H3L8 21',
  shield: 'M12 2L21 6V12Q20 19 12 22Q4 19 3 12V6Z',
  heart: 'M12 21L3 12C-2 5 7 -1 12 6C17 -1 26 5 21 12Z',
  pin: 'M12 22Q1 12 5 6C8.5 0 16 0 19 6Q23 12 12 22ZM15 10A3 3 0 1 1 9 10A3 3 0 1 1 15 10',
  mouse: 'M5 9A7 7 0 1 1 19 9V15A7 7 0 1 1 5 15ZM12 6V10',
  fuel: 'M3 21H15M5 21V3H14V21M6 10H13M14 12H16Q18 12 18 15V17Q18 21 21 18V8L17 4',
  close: 'M5 5L19 19M5 19L19 5',
  back: 'M21 12H3M10 5L3 12L10 19',
  arrow: 'M3 12H21M14 5L21 12L14 19',
  help: 'M22 12A10 10 0 1 1 2 12A10 10 0 1 1 22 12M9 9Q9 5 13 6C18 8 12 11 12 13V14M12 17V17.25',
  reset: 'M4 11A8 8 0 1 1 5 17M4 4V11H11',
  download: 'M3 16V21H21V16M12 3V16M6 10L12 16L18 10',
  upload: 'M3 16V21H21V16M12 16V3M6 9L12 3L18 9',
  skip: 'M4 5L15 12L4 19ZM19 5V19',
  bot: 'M8 5H16Q21 5 21 10V18H3V10Q3 5 8 5ZM8 11V13M16 11V13M12 5V2M1 11V15M23 11V15',
  local:
    'M10 7A3 3 0 1 1 4 7A3 3 0 1 1 10 7M20 7A3 3 0 1 1 14 7A3 3 0 1 1 20 7M2 20V17Q7 10 12 17V20M14 14Q22 12 22 20',
};
export type IconName = keyof typeof shapes;
export function Icon({ name, size = 20 }: { name: IconName; size?: number }) {
  return (
    <svg
      aria-hidden="true"
      width={size}
      height={size}
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.85"
      strokeLinecap="round"
      strokeLinejoin="round"
    >
      <path d={shapes[name]} />
    </svg>
  );
}
export function Brand() {
  return (
    <span className="brand" dir="ltr">
      <svg width="40" height="36" viewBox="0 0 44 38" aria-hidden="true">
        <path
          fill="#77ead6"
          fillRule="evenodd"
          d="M12 8L29 8L37 19L28 32H10L3 21ZM15 14L10 21L14 26H25L30 19L26 14Z"
        />
        <path d="M18 20H26L40 36H31Z" fill="#77ead6" />
        <path d="M2 12Q18 -1 35 6" fill="none" stroke="#ffca64" strokeWidth="2" />
        <circle cx="39" cy="8" r="3" fill="#ffca64" />
      </svg>
      QOWS
    </span>
  );
}
