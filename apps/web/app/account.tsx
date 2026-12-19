"use client";

import { useEffect, useState } from "react";
import {
  ArrowRightIcon,
  LockClosedIcon,
  CalendarIcon,
  CheckIcon,
} from "@radix-ui/react-icons";
import type { Interview } from "../../../packages/contracts/interview";
import { Encounter } from "./artwork";
import {
  type Home,
  type Setup,
  Confirm,
  Next,
  request,
  useApp,
  focusHeading,
} from "./shared";
import { ReportStatus } from "./reflection";

export function Welcome({ login }: { login: (actor: string) => void }) {
  const [actor, setActor] = useState("J");
  return (
    <article className="welcome">
      <Encounter />
      <div className="kicker">Washington, DC · By invitation</div>
      <h1>
        One introduction
        <br />
        <em>at a time.</em>
      </h1>
      <p>
        I’m Shero, your AI matchmaker. Type for about eight minutes, see what I
        heard, and choose what to share. A person reviews every proposed
        introduction.
      </p>
      <Next onClick={() => login("A")}>Start as member A</Next>
      <details>
        <summary>Try another local account</summary>
        <label>
          Fictional session
          <select value={actor} onChange={(e) => setActor(e.target.value)}>
            <option value="J">Member J · Waiting for a match</option>
            <option value="I">Member I · Waitlist only</option>
            {Array.from("BCDEFGH").map((name) => (
              <option key={name} value={name}>
                Member {name} · Invited
              </option>
            ))}
            {["reviewer", "organizer", "support", "safety"].map((role) => (
              <option key={role} value={role}>
                Staff · {role}
              </option>
            ))}
          </select>
        </label>
        <button type="button" onClick={() => login(actor)}>
          Open session
        </button>
      </details>
      <p className="small">
        Use fictional answers only. Local sessions can’t make real introductions
        or verify anyone.
      </p>
    </article>
  );
}

export function Join({ actor }: { actor: string }) {
  const { run, write } = useApp();
  const [code, setCode] = useState(actor === "I" ? "WAIT-LOCAL" : "DC-LOCAL");
  return (
    <>
      <p className="kicker">Washington, DC · Member {actor}</p>
      <h1 tabIndex={-1}>Your invitation</h1>
      <p>
        {actor === "I"
          ? "Local places are full. This invitation lets you request an update only."
          : "You have a place in the DC rehearsal. A match isn’t guaranteed."}{" "}
        Your invitation won’t join a group or give you priority.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            await write("invitations/redeem", { code });
            location.assign("/setup");
          });
        }}
      >
        <label>
          Invitation code
          <input
            autoComplete="off"
            value={code}
            required
            onChange={(event) => setCode(event.target.value)}
          />
        </label>
        <Next type="submit">Redeem invitation</Next>
      </form>
      <a className="text" href="/setup">
        No invitation? Request an update
      </a>
    </>
  );
}

export function SetupForm({ setup }: { setup: Setup }) {
  const { write, run, signOut } = useApp();
  const [locked, setLocked] = useState(setup.adult === false);
  const [adult, setAdult] = useState(setup.adult);
  const [area, setArea] = useState(setup.area);
  const [account, setAccount] = useState(setup.account_control);
  const [processing, setProcessing] = useState(setup.processing);
  const [research, setResearch] = useState(setup.research);
  const [waitlisted, setWaitlisted] = useState(setup.waitlisted);
  const [update, setUpdate] = useState(false);
  const available = setup.admitted && area === "dc";
  if (locked)
    return (
      <>
        <h1 tabIndex={-1}>Shero is for adults only</h1>
        <p>You can’t start an interview or join the waitlist.</p>
        <button type="button" onClick={signOut}>
          Sign out
        </button>
      </>
    );
  if (waitlisted)
    return (
      <>
        <p className="kicker">Local waitlist</p>
        <h1>Request saved</h1>
        <p>
          Your fictional account is on the list for a capacity update. No date
          is scheduled. No real message will be sent.
        </p>
      </>
    );
  return (
    <>
      <p className="kicker">Before we start · Member {setup.actor}</p>
      <h1>Let’s check the basics.</h1>
      <p className="small">
        This rehearsal is for adults in Washington, DC. The checks here are
        simulated.
      </p>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            const result = await write<Setup>("me/consents", {
              area,
              adult,
              account_control: account,
              processing: available && processing,
              research: available && research,
            });
            if (result.can_interview) {
              const interview = await write<Interview>("interviews", {});
              location.assign(
                interview.status === "finished" ? "/review" : "/interview",
              );
            } else if (result.can_waitlist && update) {
              await write("waitlist", { opt_in: true });
              setWaitlisted(true);
            } else location.reload();
          });
        }}
      >
        <label>
          <input
            type="checkbox"
            required
            checked={account}
            onChange={(e) => setAccount(e.target.checked)}
          />
          I control this local account
        </label>
        <fieldset>
          <legend>Where do you live?</legend>
          <label>
            <input
              type="radio"
              name="area"
              required
              checked={area === "dc"}
              onChange={() => setArea("dc")}
            />
            Washington, DC
          </label>
          <label>
            <input
              type="radio"
              name="area"
              checked={area === "outside"}
              onChange={() => setArea("outside")}
            />
            Outside DC
          </label>
        </fieldset>
        <fieldset>
          <legend>How old are you?</legend>
          <label>
            <input
              type="radio"
              name="adult"
              required
              checked={adult === true}
              onChange={() => setAdult(true)}
            />
            18 or older
          </label>
          <label>
            <input
              type="radio"
              name="adult"
              checked={adult === false}
              onChange={() => setAdult(false)}
            />
            Under 18
          </label>
        </fieldset>
        {adult === false ? (
          <>
            <p role="status" className="note">
              Shero is for adults only. Confirming this will lock this account
              out of the interview and waitlist.
            </p>
            <Next
              onClick={() =>
                run(async () => {
                  await write("me/consents", { adult: false });
                  setLocked(true);
                  focusHeading();
                })
              }
            >
              Confirm under 18
            </Next>
          </>
        ) : (
          adult &&
          area &&
          (available ? (
            <section>
              <h2>Your choices</h2>
              <p>
                Local software simulates Shero’s AI. It saves typed answers for
                review for up to 90 days. Human reviewers would see only
                permitted details. No audio, alerts or training. You can
                withdraw in Help.
              </p>
              <a
                className="text"
                href="/privacy"
                target="_blank"
                rel="noreferrer"
              >
                Read the privacy policy (new tab)
              </a>
              <label>
                <input
                  type="checkbox"
                  required
                  checked={processing}
                  onChange={(e) => setProcessing(e.target.checked)}
                />
                I agree to service processing
              </label>
              <label>
                <input
                  type="checkbox"
                  checked={research}
                  onChange={(e) => setResearch(e.target.checked)}
                />
                Allow research on fictional responses (optional)
              </label>
              <Next type="submit">Start typing</Next>
            </section>
          ) : (
            <section>
              <h2>
                {area === "outside" ? "We’re only in DC" : "No place reserved"}
              </h2>
              <p>
                We don’t have a date for more places. You can request an update
                using just this local account. No message will be sent.
              </p>
              <label>
                <input
                  type="checkbox"
                  required
                  checked={update}
                  onChange={(e) => setUpdate(e.target.checked)}
                />
                Let me know when a place opens
              </label>
              <Next type="submit">Join waitlist</Next>
            </section>
          ))
        )}
      </form>
      {setup.can_interview && <a href="/home">Come back later</a>}
    </>
  );
}

export function Dashboard({ initial }: { initial: Home }) {
  const [home, setHome] = useState(initial);
  const { write, run } = useApp();
  const { search, waiting_fixture, interview } = home;
  const paused = search === "paused";
  const finished = interview?.status === "finished";
  const date =
    home.next_review_at &&
    new Intl.DateTimeFormat("en-US", {
      weekday: "long",
      month: "long",
      day: "numeric",
      timeZone: home.time_zone,
    }).format(new Date(home.next_review_at));
  const change = (path: string, body = {}) =>
    run(
      async () => setHome(await write<Home>(path, body)),
      "Search status updated",
    );
  return (
    <>
      <div className="kicker">Home · Washington, DC</div>
      <h1>
        {paused
          ? "Search paused"
          : search === "looking"
            ? "Still looking"
            : search === "reconfirm"
              ? "Ready to meet?"
              : "Finish setup"}
      </h1>
      {paused ? (
        <>
          <p>
            Nothing starts when you sign back in. Return to setup first, then
            decide if you’re ready.
          </p>
          <Next onClick={() => change("me/resume")}>Return to setup</Next>
        </>
      ) : waiting_fixture ? (
        <>
          <p>
            We haven’t found someone who meets your requirements and can meet
            soon. You can update your details or pause.
          </p>
          <p className="note">
            <CalendarIcon aria-hidden />{" "}
            {date ? `Next DC review on ${date}` : "There’s no review date yet."}
          </p>
          <p className="small">
            Your account, age and photo checks are simulated.
          </p>
          {search === "reconfirm" && (
            <Next
              onClick={() =>
                change("me/readiness", { intent_current: true, can_meet: true })
              }
            >
              My intent is current and I can meet within 14 days
            </Next>
          )}
        </>
      ) : (
        <p>
          {finished
            ? "Your review is saved."
            : "Tell Shero what matters to you."}{" "}
          You’re outside the search until you complete setup and verification.
          These aren’t available in the rehearsal. No review date is scheduled.
        </p>
      )}
      <a
        className={paused || search === "reconfirm" ? "text" : "primary"}
        href={finished ? "/review" : "/interview"}
      >
        {finished
          ? "Review my details"
          : interview
            ? "Resume interview"
            : "Start typing"}{" "}
        <ArrowRightIcon aria-hidden />
      </a>
      {!paused && (
        <button
          type="button"
          className="text"
          onClick={() => change("me/pause")}
        >
          Pause search
        </button>
      )}
      <ReportStatus initial={home.report} />
    </>
  );
}

export function Privacy() {
  return (
    <>
      <p className="kicker">
        <LockClosedIcon aria-hidden /> Local privacy policy
      </p>
      <h1>Who sees what?</h1>
      <p>
        Use fictional answers. Anyone at this computer can switch demo accounts.
        This rehearsal uses a local database and simulated AI. It sends nothing
        to real members or external providers.
      </p>
      <section>
        <h2>Interview and review</h2>
        <p>
          We keep accepted text and corrections for up to 90 days for review.
          The local worker clears expired evidence when running. There’s no
          voice recording, training or external verification. Use Forget to
          remove a detail. You can withdraw processing in Help.
        </p>
        <h2>Matching and sharing</h2>
        <p>
          You choose each separately. Reviewers would see only permitted
          information. Your private reflection never enters a search or
          portrait. You can delete it at any time.
        </p>
        <h2>Local records</h2>
        <p>
          Changes to consent are recorded. The local database persists between
          sessions until its operator removes it. Signing out ends your session
          only.
        </p>
      </section>
      <a href="/join">Return to Shero</a>
    </>
  );
}

export function Help({
  setup,
  about = false,
}: {
  setup?: Setup;
  about?: boolean;
}) {
  const { run, write } = useApp();
  const [ticket, setTicket] = useState("");
  const withdraw = (purpose: "processing" | "report" | "research") =>
    run(async () => {
      await write("me/consents", { [purpose]: false });
      location.replace(purpose === "processing" ? "/setup" : "/help");
    });
  return (
    <>
      <p className="kicker">Member {setup?.actor}</p>
      <h1>{about ? "About me" : "Help and privacy"}</h1>
      {about && (
        <>
          <p>
            Finish the interview to review and correct your answers. You control
            what you share.
          </p>
          <a href="/interview">Continue by text</a>
        </>
      )}
      <section>
        <h2>Your permissions</h2>
        <p>
          Service processing {setup?.processing ? "on" : "off"}. Research{" "}
          {setup?.research ? "on" : "off"}. Training, voice and alerts off.
        </p>
        <a className="text" href="/privacy">
          Privacy policy
        </a>
        {setup?.research && (
          <button
            type="button"
            className="text"
            onClick={() => withdraw("research")}
          >
            Withdraw research permission
          </button>
        )}
        {setup?.report && (
          <Confirm
            label="Withdraw reflection permission"
            title="Stop the private report?"
            detail="Any current report will be hidden. Your matching choices stay the same."
            action={() => withdraw("report")}
          />
        )}
        {setup?.processing && (
          <Confirm
            label="Withdraw service processing"
            title="Stop processing?"
            detail="Interview and review access will stop. Your report will be withdrawn. Your saved details remain on this device’s local server."
            action={() => withdraw("processing")}
          />
        )}
      </section>
      {!about && (
        <section>
          <h2>Ask for help</h2>
          <p>
            This demo records a local ticket with the topic only. Nobody
            monitors these requests or responds to emergencies.
          </p>
          <div className="actions">
            {(["support", "bug", "safety"] as const).map((category) => (
              <button
                key={category}
                type="button"
                onClick={() =>
                  run(async () => {
                    const result = await write<{ ticket_id: string }>("help", {
                      category,
                    });
                    setTicket(result.ticket_id);
                  })
                }
              >
                {category === "support"
                  ? "Contact support"
                  : category === "bug"
                    ? "Report a bug"
                    : "Safety concern"}
              </button>
            ))}
          </div>
          {ticket && (
            <p className="note" role="status">
              <CheckIcon aria-hidden /> Ticket saved locally ·{" "}
              {ticket.slice(0, 8)}
            </p>
          )}
        </section>
      )}
    </>
  );
}

export function Staff({ role }: { role: string | null }) {
  const [waits, setWaits] = useState<{ actor: string; days: number }[]>();
  const [error, setError] = useState(false);
  useEffect(() => {
    if (role === "reviewer")
      request<{ waits: { actor: string; days: number }[] }>("reviews")
        .then((result) => setWaits(result.waits))
        .catch(() => setError(true));
  }, [role]);
  return (
    <>
      <p className="kicker">Local {role}</p>
      <h1>{role === "reviewer" ? "Extended waits" : "Restricted session"}</h1>
      {role === "reviewer" ? (
        <>
          <p>Follow up on waits of 14 days or longer.</p>
          {error ? (
            <p role="alert">
              Couldn’t open the queue. <a href="/join">Try again</a>
            </p>
          ) : !waits ? (
            <p>Opening queue…</p>
          ) : waits.length === 0 ? (
            <p>No extended waits.</p>
          ) : (
            waits.map((row) => (
              <p className="note" key={row.actor}>
                Member {row.actor} · {row.days} days
              </p>
            ))
          )}
        </>
      ) : (
        <p>
          Member data and review queues are unavailable for this role. Sign out
          to try a member session.
        </p>
      )}
    </>
  );
}
