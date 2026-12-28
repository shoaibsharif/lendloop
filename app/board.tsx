import { useState, type FormEvent, type ReactNode } from "react";
import { useMutation, usePaginatedQuery, useQuery } from "convex/react";
import type { FunctionReturnType } from "convex/server";
import { ConvexError } from "convex/values";
import { UserButton } from "@clerk/nextjs";
import {
  Bell,
  Plus,
  BadgeCheck,
  CalendarDays,
  Check,
  ClipboardList,
  ArrowUpRight,
  Inbox,
  Clock3,
} from "lucide-react";
import { api } from "@/convex/_generated/api";
import { categories, conditions, day } from "@/lib/catalog";
import {
  AccountButton,
  Brand,
  Filters,
  Modal,
  More,
  type Category,
} from "./ui";
import { ToolArt } from "./tool-art";
import { demo } from "./providers";

type Tool = FunctionReturnType<typeof api.tools.board>["page"][number];
type Loan = FunctionReturnType<typeof api.loans.list>["page"][number];
type Me = FunctionReturnType<typeof api.members.me>;
const sections = {
  board: "All tools",
  mine: "My listings",
  requests: "My requests",
  incoming: "Incoming requests",
  admin: "All loans",
  audit: "Audit log",
};
type View = keyof typeof sections;
type Dialog =
  | { kind: "edit"; tool?: Tool }
  | { kind: "remove" | "borrow" | "trust"; tool: Tool }
  | { kind: "alerts" };
const notices = {
  pending: "New borrow request",
  approved: "Request approved",
  declined: "Request declined",
  returned: "Tool returned",
  withdrawn: "Request withdrawn",
  reminder: "Overdue reminder",
};
const date = (value: string | number) =>
  new Date(value).toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    timeZone: "UTC",
    year: "numeric",
  });
function message(error: unknown) {
  return error instanceof ConvexError
    ? String(error.data)
    : "Couldn’t save that change. Please try again.";
}

function Form({
  submit,
  action,
  children,
  danger = false,
}: {
  submit: (data: FormData) => Promise<unknown>;
  action: string;
  children: ReactNode;
  danger?: boolean;
}) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  async function onSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    setError("");
    setBusy(true);
    try {
      await submit(new FormData(e.currentTarget));
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  return (
    <form onSubmit={onSubmit}>
      {children}
      {error && <p role="alert">{error}</p>}
      <button
        className={"button " + (danger ? "danger" : "primary")}
        disabled={busy}
      >
        {busy ? "Saving…" : action}
      </button>
    </form>
  );
}

function ListingDialog({
  dialog: d,
  close,
  done,
}: {
  dialog: Dialog;
  close: () => void;
  done: (message: string, view?: View) => void;
}) {
  const save = useMutation(api.tools.save),
    remove = useMutation(api.tools.remove),
    borrow = useMutation(api.loans.request),
    trust = useMutation(api.members.trust);
  if (d.kind === "alerts")
    return (
      <Modal title="Notifications" close={close}>
        <Notifications />
      </Modal>
    );
  if (d.kind === "edit") {
    const t = d.tool;
    return (
      <Modal title={t ? "Edit listing" : "List a tool"} close={close}>
        <Form
          action={t ? "Save changes" : "List tool"}
          submit={async (data) => {
            await save({
              id: t?._id,
              name: String(data.get("name")),
              category: data.get("category") as Category,
              condition: data.get("condition") as (typeof conditions)[number],
              description: String(data.get("description")),
            });
            done(t ? "Listing updated" : "Tool listed", "mine");
          }}
        >
          <label>
            Tool name
            <input
              name="name"
              required
              maxLength={70}
              placeholder="e.g. Cordless drill"
              defaultValue={t?.name}
            />
          </label>
          <div className="fields">
            <label>
              Category
              <select name="category" defaultValue={t?.category}>
                {categories.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
            <label>
              Condition
              <select name="condition" defaultValue={t?.condition ?? "Good"}>
                {conditions.map((c) => (
                  <option key={c}>{c}</option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Short description
            <textarea
              name="description"
              required
              maxLength={320}
              rows={4}
              defaultValue={t?.description}
              placeholder="What’s included? Any quirks?"
            />
          </label>
        </Form>
      </Modal>
    );
  }
  const t = d.tool;
  if (d.kind === "trust")
    return (
      <Modal
        title={
          t.trusted ? "Remove trusted badge?" : "Mark as a trusted lender?"
        }
        close={close}
      >
        <Form
          action={t.trusted ? "Remove badge" : "Mark as trusted"}
          submit={async () => {
            await trust({ id: t.owner, trusted: !t.trusted });
            done("Lender updated");
          }}
        >
          <p>This changes the badge on all listings by {t.lender}.</p>
        </Form>
      </Modal>
    );
  if (d.kind === "remove")
    return (
      <Modal title="Remove listing?" close={close}>
        <Form
          danger
          action="Remove listing"
          submit={async () => {
            await remove({ id: t._id });
            done("Listing removed");
          }}
        >
          <p>
            Remove <b>{t.name}</b> from the board and decline pending requests?
            Approved loans will stay in your records.
          </p>
        </Form>
      </Modal>
    );
  return (
    <Modal title="Request to borrow" close={close}>
      <Form
        action="Send request"
        submit={async (data) => {
          await borrow({
            tool: t._id,
            start: String(data.get("start")),
            end: String(data.get("end")),
          });
          done("Request sent", "requests");
        }}
      >
        <div className="row">
          <ToolArt {...t} />
          <div>
            <h3>{t.name}</h3>
            <p>
              {t.lender} · {t.condition}
            </p>
          </div>
        </div>
        <p>{t.description}</p>
        {t.due && <p>On loan through {date(t.due)}. Choose a later date.</p>}
        <Dates due={t.due} />
        <p className="fine">
          Dates include the pickup and return days. All dates use UTC.
        </p>
      </Form>
    </Modal>
  );
}

function Dates({ due }: { due: string | null }) {
  const first = due
    ? new Date(Date.parse(due) + 86400000).toISOString().slice(0, 10)
    : day();
  const [start, setStart] = useState(first);
  return (
    <div className="fields">
      <label>
        Pickup date
        <input
          name="start"
          type="date"
          min={first}
          value={start}
          required
          onChange={(e) => setStart(e.target.value)}
        />
      </label>
      <label>
        Return date
        <input name="end" type="date" min={start || first} required />
      </label>
    </div>
  );
}

function Notifications() {
  const data = useQuery(api.automation.inbox);
  if (!data) return <p>Loading…</p>;
  if (!data.length) return <p>New requests and reminders will appear here.</p>;
  return (
    <ul className="notices">
      {data.map((e) => (
        <li key={e.id}>
          <h3>{notices[e.kind]}</h3>
          <p>
            {e.name} · {date(e.at)}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Listings({
  me,
  mine,
  open,
}: {
  me: Me;
  mine: boolean;
  open: (d: Dialog) => void;
}) {
  const [category, setCategory] = useState<Category>();
  const { results, status, loadMore } = usePaginatedQuery(
    api.tools.board,
    { mine, category },
    { initialNumItems: 24 },
  );
  return (
    <>
      <Filters category={category} onChange={setCategory} />
      <div className="grid">
        {results.map((t) => {
          const own = t.owner === me.id;
          const late = t.due && t.due < day();
          return (
            <article key={t._id} className="card">
              <div className="row">
                <ToolArt {...t} />
                <div>
                  <h3>{t.name}</h3>
                  <p className="fine">
                    {t.category} · {t.condition}
                  </p>
                </div>
              </div>
              <p className="description">{t.description}</p>
              <div className="lender">
                {own ? "Your listing" : t.lender}
                {t.trusted && (
                  <span className="trusted">
                    <BadgeCheck size={16} />
                    Trusted Lender
                  </span>
                )}
              </div>
              <div className="row spread card-foot">
                <span className={"status " + (t.due ? "busy" : "good")}>
                  {late
                    ? "Overdue"
                    : t.due
                      ? "On loan until " + date(t.due)
                      : "Available"}
                </span>
                {own ? (
                  <button
                    className="button outline"
                    onClick={() => open({ kind: "edit", tool: t })}
                  >
                    Edit
                  </button>
                ) : (
                  <button
                    disabled={Boolean(late)}
                    className="button outline"
                    onClick={() => open({ kind: "borrow", tool: t })}
                  >
                    Request <ArrowUpRight size={15} />
                  </button>
                )}
              </div>
              {(own || me.admin) && (
                <div className="management">
                  {me.admin && (
                    <button
                      className="link"
                      onClick={() => open({ kind: "trust", tool: t })}
                    >
                      {t.trusted ? "Remove badge" : "Mark trusted"}
                    </button>
                  )}
                  <button
                    className="link red"
                    onClick={() => open({ kind: "remove", tool: t })}
                  >
                    Remove
                  </button>
                </div>
              )}
            </article>
          );
        })}
      </div>
      {status === "Exhausted" && !results.length && (
        <div className="empty">
          <ClipboardList />
          <h3>
            {category
              ? "No tools in this category"
              : mine
                ? "You haven’t listed a tool yet"
                : "The board is empty"}
          </h3>
          {category ? (
            <button className="link" onClick={() => setCategory(undefined)}>
              Clear filter
            </button>
          ) : (
            <button className="link" onClick={() => open({ kind: "edit" })}>
              List a tool
            </button>
          )}
        </div>
      )}
      <More status={status} loadMore={loadMore} />
    </>
  );
}

function LoanRow({ loan: l, view }: { loan: Loan; view: View }) {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const change = useMutation(api.loans.change);
  const overdue = l.status === "approved" && l.end < day();
  async function update(status: Exclude<Loan["status"], "pending">) {
    setBusy(true);
    setError("");
    try {
      await change({ id: l._id, status });
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }
  const event = l.events[0];
  const pending = l.status === "pending";
  return (
    <article className="loan">
      <div className="row">
        <ToolArt {...l} />
        <div>
          <h3>{l.name}</h3>
          <p>
            {view === "admin"
              ? l.lender + " → " + l.requester
              : view === "requests"
                ? "From " + l.lender
                : "For " + l.requester}
          </p>
        </div>
      </div>
      <div className="timeline">
        <span className="row">
          <CalendarDays size={16} />
          {date(l.start)} – {date(l.end)}
        </span>
        {event && (
          <span className="row fine">
            <Clock3 size={15} />
            {event.kind === "reminder" ? "Reminder" : "Notification"}{" "}
            {event.state} · {date(event.at)}
          </span>
        )}
      </div>
      <span
        className={
          "status " +
          (overdue
            ? "red"
            : pending
              ? "busy"
              : l.status === "approved"
                ? "good"
                : "")
        }
      >
        {overdue ? "Overdue" : l.status}
      </span>
      <div className="row actions">
        {view === "incoming" && pending && (
          <>
            <button
              className="button outline"
              disabled={busy}
              onClick={() => update("declined")}
            >
              Decline
            </button>
            <button
              className="button primary"
              disabled={busy || l.start < day()}
              onClick={() => update("approved")}
            >
              Approve
            </button>
          </>
        )}
        {view === "requests" && pending && (
          <button
            className="button outline"
            disabled={busy}
            onClick={() => update("withdrawn")}
          >
            Withdraw
          </button>
        )}
        {view === "incoming" && l.status === "approved" && l.start <= day() && (
          <button
            className="button primary"
            disabled={busy}
            onClick={() => update("returned")}
          >
            Mark returned
          </button>
        )}
      </div>
      {error && <p role="alert">{error}</p>}
    </article>
  );
}

function Loans({ view }: { view: "requests" | "incoming" | "admin" }) {
  const personal = usePaginatedQuery(
    api.loans.list,
    view === "admin" ? "skip" : { view },
    { initialNumItems: 24 },
  );
  const all = usePaginatedQuery(api.loans.all, view === "admin" ? {} : "skip", {
    initialNumItems: 24,
  });
  const { results, status, loadMore } = view === "admin" ? all : personal;
  return (
    <>
      {results.map((l) => (
        <LoanRow view={view} loan={l} key={l._id} />
      ))}
      {status === "Exhausted" && !results.length && (
        <div className="empty">
          <Inbox />
          <h3>
            {view === "incoming"
              ? "No incoming requests"
              : view === "requests"
                ? "You haven’t requested any tools yet"
                : "No loans yet"}
          </h3>
        </div>
      )}
      <More status={status} loadMore={loadMore} />
    </>
  );
}

function AuditLog() {
  const missed = useQuery(api.automation.missedLookup);
  const { results, status, loadMore } = usePaginatedQuery(
    api.audit.list,
    {},
    { initialNumItems: 24 },
  );
  const verbs = {
    trusted: "granted a trusted badge to",
    untrusted: "removed the trusted badge from",
    removed: "removed the listing",
  };
  return (
    <>
      {missed && (
        <p role="alert">
          The daily reminder workflow missed its {date(missed)} check. Check n8n
          and rerun the overdue workflow.
        </p>
      )}
      <ul className="notices">
        {results.map((entry) => (
          <li key={entry.id}>
            <h3>
              {entry.actor} {verbs[entry.kind]} {entry.target}
            </h3>
            <time className="fine" dateTime={new Date(entry.at).toISOString()}>
              {new Date(entry.at).toLocaleString("en-US", { timeZone: "UTC" })}{" "}
              UTC
            </time>
          </li>
        ))}
      </ul>
      {status === "Exhausted" && !results.length && (
        <p className="empty">No admin changes yet.</p>
      )}
      <More status={status} loadMore={loadMore} />
    </>
  );
}

function isAdminView(view: View) {
  return view === "admin" || view === "audit";
}
export function Board() {
  const me = useQuery(api.members.me);
  const [view, setView] = useState<View>("board");
  const [dialog, setDialog] = useState<Dialog | null>(null);
  const [success, setSuccess] = useState("");
  const [version, setVersion] = useState(0);
  if (!me)
    return (
      <p className="empty" role="status">
        Loading your board…
      </p>
    );
  function done(text: string, target?: View) {
    setDialog(null);
    setSuccess(text);
    if (target) {
      setView(target);
      setVersion((v) => v + 1);
    }
  }
  const active = isAdminView(view) && !me.admin ? "board" : view;
  return (
    <>
      <header>
        <div className="shell spread row">
          <Brand />
          <div className="row header-actions">
            {demo && <span className="demo">Local demo</span>}
            <button
              className="icon"
              aria-label="Notifications"
              onClick={() => setDialog({ kind: "alerts" })}
            >
              <Bell size={21} />
            </button>
            {demo ? <AccountButton name={me.name} /> : <UserButton />}
          </div>
        </div>
      </header>
      <main className="shell dashboard">
        <nav aria-label="Board">
          {(Object.keys(sections) as View[])
            .filter((key) => !isAdminView(key) || me.admin)
            .map((key) => (
              <button
                key={key}
                aria-current={active === key ? "page" : undefined}
                onClick={() => {
                  setView(key);
                  setSuccess("");
                }}
              >
                {sections[key]}
              </button>
            ))}
        </nav>
        <div className="row spread heading">
          <h1>{active === "board" ? "Tool board" : sections[active]}</h1>
          <button
            className="button primary"
            onClick={() => setDialog({ kind: "edit" })}
          >
            <Plus size={18} />
            List a tool
          </button>
        </div>
        {success && (
          <div className="row success" role="status">
            <Check size={17} />
            {success}
            <button className="link" onClick={() => setSuccess("")}>
              Dismiss
            </button>
          </div>
        )}
        {active === "mine" || active === "board" ? (
          <Listings
            key={active + version}
            mine={active === "mine"}
            me={me}
            open={setDialog}
          />
        ) : active === "audit" ? (
          <AuditLog />
        ) : (
          <Loans key={active} view={active} />
        )}
      </main>
      {dialog && (
        <ListingDialog
          dialog={dialog}
          close={() => setDialog(null)}
          done={done}
        />
      )}
    </>
  );
}
