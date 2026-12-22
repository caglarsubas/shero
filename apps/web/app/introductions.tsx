"use client";

export { useCurrent } from "./use-current";
import type { Card } from "../../../packages/contracts/candidates";
import { Portrait } from "./setup";

import "./introductions.css";

const localDate = new Intl.DateTimeFormat("en-US", {
  timeZone: "America/New_York",
  weekday: "short",
  month: "short",
  day: "numeric",
  hour: "numeric",
  minute: "2-digit",
  timeZoneName: "short",
});

export function LocalTime({ instant }: { instant: string }) {
  return <time dateTime={instant}>{localDate.format(new Date(instant))}</time>;
}

export function Presentation({ card }: { card: Card }) {
  return (
    <article
      aria-label={`Member ${card.actor}’s card`}
      className="introduction-card"
    >
      <div className="introduction-portrait">
        <div className="introduction-photos">
          {card.photos.map((fixture, index) => (
            <figure key={fixture}>
              <Portrait fixture={fixture} />
              <figcaption>
                {index === 0 && "Lead · "}
                {fixture}
              </figcaption>
            </figure>
          ))}
        </div>
        <div>
          <h2>Member {card.actor}</h2>
          {card.portrait.map((text) => (
            <p key={text}>{text}</p>
          ))}
        </div>
      </div>
      <div className="introduction-reasons">
        <h3>What you share</h3>
        <ul>
          {card.reasons.map((reason) => (
            <li key={reason}>{reason}</li>
          ))}
        </ul>
        {card.difference && (
          <>
            <h3>One thing to consider</h3>
            <p>{card.difference}</p>
          </>
        )}
      </div>
    </article>
  );
}
