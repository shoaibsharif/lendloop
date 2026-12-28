import type { Category } from "./ui";
import { icons } from "./ui";

const ink = "#243e34",
  mint = "#72b991",
  orange = "#ee975d",
  gold = "#ffcf64",
  white = "#fff9e9";
function Drawing({ name, category }: { name: string; category: Category }) {
  const Icon = icons[category];
  if (/drill/i.test(name))
    return (
      <g transform="rotate(-14 32 32)">
        <path d="M26 26h14l-4 22H23l5-16Z" fill={ink} />
        <path d="M21 43h18l3 10H18v-7Z" fill={gold} />
        <path d="M18 50h24v4H18Z" fill={ink} />
        <path d="M13 12h27l6 5v9l-7 4H15q-6-3-4-12Z" fill={gold} />
        <path d="M40 13h7v14h-7Zm7 3h6v8h-6Z" fill={ink} />
        <path d="M53 20h8M18 17h6m-6 5h6M36 32h6v4h-6" />
      </g>
    );
  if (/tent/i.test(name))
    return (
      <g>
        <path d="M5 49 25 14l18 2 17 33Z" fill={mint} />
        <path d="M5 49l20-35 20 35Z" fill={gold} />
        <path d="M16 49l9-24 10 24Z" fill={ink} />
        <path d="M22 10l5 7m2-7-6 8M8 51H4m52 0h5M44 17l11 11" />
      </g>
    );
  if (/stove/i.test(name))
    return (
      <g>
        <rect x="9" y="14" width="46" height="25" rx="4" fill={mint} />
        <path d="M10 34h44l5 12H5Z" fill={white} />
        <path d="M5 46h54v7H5Z" fill={mint} />
        <ellipse cx={21} cy={40} rx={8} ry={3} />
        <ellipse cx={43} cy={40} rx={8} ry={3} />
        <path d="M18 49h3m20 0h3M27 19h9" />
      </g>
    );
  if (/mixer/i.test(name))
    return (
      <g>
        <path
          d="M13 46V19q0-8 9-8h24q10 1 8 13H25l1 25h20l4 6H10v-6Z"
          fill={orange}
        />
        <path d="M43 25v12m-7-3q7-14 13 0" />
        <path d="M27 32h29q-1 16-14 16T27 32Z" fill={white} />
        <circle cx="19" cy="18" r="3" fill={white} />
        <path d="M30 18h17" />
      </g>
    );
  if (/wheelbarrow/i.test(name))
    return (
      <g>
        <circle cx={48} cy={45} r={8} fill={ink} />
        <circle cx={48} cy={45} r={3} fill={white} />
        <path d="m3 16 14 3 9 18h20l9-15-38-3" fill={mint} />
        <path d="m7 16 7 5 7 28h5l8-12 14 8" />
      </g>
    );
  if (/ladder/i.test(name))
    return (
      <g strokeWidth="3">
        <path d="M10 54 25 11h15l14 43M26 54l14-43M20 22h16M17 32h16M14 43h15" />
        <path d="M22 9h21v6H22Z" fill={orange} />
      </g>
    );
  if (/hammer/i.test(name))
    return (
      <g transform="rotate(34 32 32)">
        <rect x="28" y="14" width="9" height="46" rx="3" fill={orange} />
        <path
          d="M13 12h8v3h5v-4h9q14 0 18 14-11-8-17-2H25v-3h-4v4h-8Z"
          fill={mint}
        />
      </g>
    );
  if (/roller/i.test(name))
    return (
      <g>
        <path d="M9 18h35v31H9Z" fill={orange} />
        <rect x="6" y="10" width="41" height="14" rx="6" fill={white} />
        <path d="M15 27v15h22V27m-16 3v11m6-11v11m5-11v11M47 18h6v15h6" />
        <path d="M6 49h41v5H6Z" fill={white} />
      </g>
    );
  if (/saw/i.test(name))
    return (
      <g>
        <path
          d="M7 46h50M17 36 10 20h18l5 11m-8-9q1-18 24-7l-3 8H34l-2 6"
          fill={orange}
        />
        <circle cx={36} cy={39} r={15} fill={white} />
        <path d="M16 39a20 20 0 0 1 40 0Z" fill={gold} />
        <circle cx={36} cy={40} r={4} fill={mint} />
      </g>
    );
  if (/trimmer/i.test(name))
    return (
      <g transform="rotate(-35 32 32)">
        <path
          d="M2 29h36v7H2ZM39 30Q27 10 45 16l6 9M47 27q24-8 12 10l-7 2"
          fill={white}
        />
        <rect x="32" y="24" width="22" height="17" rx="5" fill={mint} />
        <path d="M7 26v13m6-13v13m6-13v13m6-13v13" />
      </g>
    );
  if (/socket/i.test(name))
    return (
      <g transform="rotate(-15 32 32)">
        <path d="M16 15v-5h32v5" />
        <rect x="8" y="15" width="48" height="38" rx="4" fill={mint} />
        <path d="M9 24h46M17 33h31m-28 9h24" strokeWidth="4" />
        <circle cx="19" cy="33" r="5" fill={white} />
        <path d="M17 20v7m30-7v7" stroke={white} />
      </g>
    );
  return (
    <Icon x={11} y={11} width={42} height={42} fill={mint} strokeWidth={1.5} />
  );
}
export function ToolArt({
  name,
  category,
}: {
  name: string;
  category: Category;
}) {
  return (
    <div className={"art art-" + category.split(" ")[0]}>
      <svg
        aria-hidden="true"
        viewBox="0 0 64 64"
        stroke={ink}
        strokeWidth="2.4"
        strokeLinejoin="round"
        strokeLinecap="round"
        fill="none"
      >
        <Drawing name={name} category={category} />
      </svg>
    </div>
  );
}
