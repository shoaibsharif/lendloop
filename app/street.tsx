const ink = "#174737",
  paper = "#fff9e8",
  green = "#43885f",
  shade = "#215e49",
  mint = "#a6ce9a",
  gold = "#f6c55f",
  orange = "#e88c58";
function WindowPane({
  x,
  y,
  w = 28,
  h = 34,
}: {
  x: number;
  y: number;
  w?: number;
  h?: number;
}) {
  return (
    <g transform={"translate(" + x + " " + y + ")"}>
      <rect x="-3" y="-3" width={w + 6} height={h + 6} fill={paper} />
      <rect width={w} height={h} fill="#acd8ca" />
      <path
        d={"M0 " + h + " L" + w + " 0V" + h + "Z"}
        fill="#7ab09d"
        stroke="none"
      />
      <path d={"M" + w / 2 + " 0v" + h + "M0 " + h / 2 + "h" + w} />
      <rect x="-6" y={h + 3} width={w + 12} height="4" fill={paper} />
    </g>
  );
}

function Tree({
  x,
  y,
  scale = 1,
  fill = green,
}: {
  x: number;
  y: number;
  scale?: number;
  fill?: string;
}) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + scale + ")"}>
      <path
        fill={fill}
        d="M-5-24C-56-21-57-69-34-85C-45-107-27-128-19-129C-20-166 19-182 25-129Q46-117 36-89C64-57 43-15-5-24Z"
      />
      <path d="M-4 0L0-119 4 0Z" fill={ink} />
      <path
        d="M0-46L-23-73M0-68L21-98M0-89L-11-104"
        fill="none"
        strokeWidth="3"
      />
      <path
        d="M-30-57l3-4m12-65 3-4m32 63l4-4M8-144l3 5M-24-96l4 5M5-33l5-3"
        stroke={paper}
      />
    </g>
  );
}
function Bush({ x, y, s = 1 }: { x: number; y: number; s?: number }) {
  return (
    <g transform={"translate(" + x + " " + y + ") scale(" + s + ")"}>
      <path
        d="M0 0C-9-18 4-32 15-26C19-55 53-53 56-28C81-39 83-11 80 0Z"
        fill={green}
      />
      <path d="M14-5l-4-6m18-9 4-4m4-9 3 4m12 16 4-4m12 8 3-5" stroke={mint} />
    </g>
  );
}

export function Street() {
  return (
    <svg
      aria-hidden="true"
      className="street"
      viewBox="0 0 610 355"
      fill="none"
      stroke={ink}
      strokeWidth="2.3"
      strokeLinejoin="round"
      strokeLinecap="round"
    >
      <circle cx="421" cy="97" r="65" stroke="none" fill="#ffda7e" />
      <path
        fill="#fffdf4"
        stroke="none"
        d="M86 70c5-9 13-12 23-11 4-14 23-17 33-5 14-29 53-17 55 4 15-2 25 3 31 12ZM402 116q9-17 25-14c6-17 23-20 37-14 13-28 56-24 62 8q29-6 37 20Z"
      />
      <path d="M296 60q12-2 17 8 2-12 13-14m11 24q9 0 12 7 2-9 10-10M248 91q9 0 12 7 2-8 10-11" />
      <path
        d="M29 281Q92 184 203 232L416 229Q558 177 590 282"
        fill="#c8ddac"
        stroke="none"
      />
      <Tree x={97} y={292} scale={1.11} fill={mint} />
      <Tree x={509} y={293} scale={1.4} fill={mint} />
      <Tree x={556} y={294} scale={0.89} />
      <g>
        <path fill="#f5cd8a" d="M356 289V182l73-49 70 63v93Z" />
        <path fill={shade} d="M321 191l56-64h54l-57 64Z" />
        <path fill={paper} d="M370 190l60-66 80 70h-13l-67-56-51 56h-9Z" />
        <WindowPane x={430} y={170} w={18} h={20} />
        <WindowPane x={449} y={219} />
        <WindowPane x={399} y={219} />
      </g>
      <path fill={orange} d="M303 86h25v62h-25Z" />
      <path fill={paper} d="M299 82h33v8h-33Z" />
      <path fill={paper} d="M133 294V175l91-80 90 84v115Z" />
      <path fill="#acd3ac" d="M305 178h99v116h-99Z" />
      {Array.from({ length: 10 }, (_, i) => (
        <path
          key={i}
          d={"M309 " + (191 + i * 10) + "h93"}
          stroke={green}
          strokeWidth="1"
        />
      ))}
      <path fill={shade} d="M215 92h118l85 97H301Z" />
      {Array.from({ length: 8 }, (_, i) => (
        <path
          key={i}
          d={"M" + (237 + i * 12) + " 97l74 86"}
          stroke={green}
          strokeWidth="1.6"
        />
      ))}
      <path d="M117 184l102-96 96 98h-16l-80-81-88 79Z" fill={orange} />
      <path
        fill="#f9e6b6"
        d="M135 181l84-75 83 83v9l-83-78-84 72Z"
        stroke="none"
      />
      <circle cx="220" cy="153" r="17" fill="#b3dace" />
      <path d="M203 153h34m-17-17v34" />
      <WindowPane x={154} y={219} w={32} h={39} />
      <WindowPane x={332} y={211} w={41} h={41} />
      <rect x="220" y="207" width="47" height="82" fill={green} />
      <rect x="227" y="215" width="33" height="31" fill="#cfebdb" />
      <path d="M243 215v31m-16-16h32m-32 27h32v24h-32Z" />
      <circle cx={259} cy={252} r={3} fill={gold} />
      <path fill={shade} d="M192 209l20-24h66l13 24Z" />
      <path d="M197 209h89v5h-89Z" fill={paper} />
      <path d="M203 214h7v75h-7Zm72 0h7v75h-7Z" fill={paper} />
      <path d="M198 284h89v8h-89Zm-7 8h104v6H191Z" fill="#f3d4ac" />
      <Bush x={110} y={297} s={0.96} />
      <Bush x={40} y={295} s={0.82} />
      <Bush x={469} y={296} s={1.35} />
      <path d="M23 298h567M74 306h88m256 0h153m-356 4h78m31 11h67m-318 5h20M8 298h6" />
      <g fill={paper}>
        <path d="M377 272h126v9H377Z" />
        {Array.from({ length: 8 }, (_, i) => (
          <path
            key={i}
            transform={"translate(" + (380 + i * 16) + " 0)"}
            d="M0 298v-37l5-6 5 6v37Z"
          />
        ))}
      </g>
      <g transform="translate(339 286)">
        <circle r="28" cx="-15" fill="#f3f6e8" />
        <circle r="28" cx="65" fill="#f3f6e8" />
        <circle r="23" cx="-15" />
        <circle r="23" cx="65" />
        <path
          d="M51-42H-2L-15 0h37l29-42Zm-53 0 24 42M65 0 47-59h-9M-2-42l-7-13"
          strokeWidth="5"
        />
        <path
          d="M51-42H-2L-15 0h37l29-42Zm-53 0 24 42M65 0 47-59h-9M-2-42l-7-13"
          stroke={orange}
          strokeWidth="2.5"
        />
        <path d="M-17-58H2q-2 9-17 5Z" fill={ink} />
        <path d="M54-51h29l-4 18H58Z" fill={gold} />
        <path d="M61-50l2 16m5-16v17m8-17-2 17" />
        <circle cx="22" r="6" fill={paper} />
        <path d="M22 0l7 9h7" />
      </g>
      <g transform="translate(109 278)">
        <path fill={orange} d="M-13 0h26l-4 26H-9Z" />
        <path fill={gold} d="M-16 0v-7h32v7Z" />
        <path
          fill={shade}
          d="M0-7Q-23-11-23-34q21 3 23 27Q-12-36 4-47q15 13-4 40Q4-31 23-29Q21-10 0-7Z"
        />
      </g>
      <path
        d="M162 312l-2-5m6 5 3-4m329 10-2-5m7 5 3-4m-63-9-3-4m-406-7-4-8m11 8 2-5"
        stroke={green}
      />
    </svg>
  );
}
