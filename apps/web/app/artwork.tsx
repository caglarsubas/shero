function Sphere({ id }: { id: string }) {
  return (
    <>
      <defs>
        <radialGradient id={id} cx=".35" cy=".25" r=".86">
          <stop stopColor="#ffc78c" />
          <stop offset=".38" stopColor="#ff915f" />
          <stop offset=".76" stopColor="#f56642" />
          <stop offset="1" stopColor="var(--accent)" />
        </radialGradient>
      </defs>
      <circle cx="261" cy="96" r="42" fill={`url(#${id})`} stroke="none" />
    </>
  );
}

export function WordmarkOrb() {
  return (
    <span className="logo-orb">
      <span>o</span>
      <svg aria-hidden="true" viewBox="210 54 110 84">
        <Sphere id="logo-sun" />
        <path
          d="M223 84C187 128 248 139 296 103C314 89 320 64 295 70"
          fill="none"
          stroke="#2a211b"
          strokeWidth="3.7"
          strokeLinecap="round"
        />
      </svg>
    </span>
  );
}

/** A continuous line between two profiles, meeting at a paper sun. */
export function Encounter() {
  return (
    <svg
      aria-hidden="true"
      viewBox="0 0 520 222"
      className="encounter"
      fill="none"
    >
      <g
        stroke="#2a211b"
        strokeLinecap="round"
        strokeLinejoin="round"
        strokeWidth="2.2"
      >
        <path
          strokeWidth="1.6"
          d="M37 189c-10-24 16-41 10-66C38 87 59 47 87 44M32 200c-9-20 6-33 4-50-4-32-11-62 14-88M412 40c28-19 75 14 68 48"
        />
        <path
          fill="#f4dfcc"
          stroke="none"
          d="M22 211q80-66 119-86l15 55-38 30M389 157l40-21 60 75h-84"
        />
        <path d="M4 210c28-14 60-20 80-47 14-18 18-30 13-43C78 55 135 8 180 46c17 13 11 30 14 45 2 10 13 19 14 23 1 5-8 5-10 8-2 5 4 9-4 10-8 1-19-7-20-4-2 4 19 6 19 11-6 2-3 13-8 16-8 7-32-4-44-14-7-6-7-9-5-10 6-1 12 23 7 37-6 15-13 21-8 28l40 14" />
        <path
          fill="#2a211b"
          d="M151 34c-14 35-25 49-48 58 17-1 24-3 34-11-8 18-36 25-56 38-26 18 13 44-34 71 25-48-15-95 22-139 15-19 53-32 82-17Z"
        />
        <path d="M143 35q-2 27-26 39m-2-46Q86 16 63 51M156 78q14-8 28-1m-9 15q9 4 14-3m-8 3v4m-62 96c-4-7 9-10 7-33M80 176c7 0 18 20 24 31" />
        <path d="M515 210c-55-31-94-40-90-66 1-8 18-26 19-45 2-33-9-74-60-67-54 8-51 37-54 57-1 9-4 15-14 23-7 6 10 9 11 11s-2 6 4 7c9 1 18-6 20-4 5 5-24 9-20 13 5 3 0 12 9 16 8 4 33-4 41-14q-2 16 15 41l-45 28" />
        <path
          fill="#2a211b"
          d="M394 78c-9-10-11-20-21-23-13-4-30 11-52 3-15-5-12-28-2-29-3 17 28-6 48-9 38-6 47-2 63 18 24-3 31 27 27 41-6 25-18 23-32 57-1-15 0-20-10-24 14-13 1-36-17-16Z"
        />
        <path d="M330 44c-6 2-16-8-8-24m19 59q16-10 31 0m-37 11q9 5 17 0m-13 3v3m63 6q7-12 11-1m-15 81 29-29 48 54m-48-54-2 57m-13-11v2" />
        <path
          strokeWidth="1.6"
          d="M261 106c12 42-15 71-55 58m65-62c5 45 22 70 56 70 13 0 23-3 31-7"
        />
        <Sphere id="sun" />
        <path
          strokeWidth="1.4"
          d="M223 88c-35 43 27 52 73 15 16-14 21-28 11-33M253 34l-3-19m-22 30-11-13m57 4 5-13"
        />
        <path
          fill="#f16644"
          stroke="none"
          d="M292 148q2 12 11 12-11 2-11 13-3-12-12-13 10-2 12-12Zm-74-99q1 9 7 9-7 1-7 8-2-7-7-8 6-1 7-9Z"
        />
      </g>
    </svg>
  );
}
