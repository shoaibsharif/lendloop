import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  ChevronDown,
  ArrowUpRight,
  ArrowRight,
  Drill,
  TentTree,
  Shovel,
  CookingPot,
  Hammer,
  House,
  LayoutGrid,
} from "lucide-react";
import { SignInButton } from "@clerk/nextjs";
import { categories, demoAccounts } from "@/lib/catalog";
import { clerk, demo, switchDemo } from "./providers";

export type Category = (typeof categories)[number];
export const icons = {
  "Power tools": Drill,
  Garden: Shovel,
  Kitchen: CookingPot,
  Camping: TentTree,
  "Hand tools": Hammer,
  Home: House,
};

export function Modal({
  title,
  children,
  close,
}: {
  title: string;
  children: ReactNode;
  close: () => void;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const el = ref.current!;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby="dialog-title"
      onCancel={close}
      onClick={(e) => {
        if (e.target === ref.current) close();
      }}
    >
      <section className="dialog-content">
        <div className="row spread">
          <h2 id="dialog-title">{title}</h2>
          <button className="icon" onClick={close} aria-label="Close">
            <X />
          </button>
        </div>
        {children}
      </section>
    </dialog>
  );
}

export function DemoPicker({
  close,
  signedIn = false,
}: {
  close: () => void;
  signedIn?: boolean;
}) {
  return (
    <Modal title="Choose a neighbor" close={close}>
      <p>
        This local demo uses sample accounts. Try two neighbors to see both
        sides of a loan.
      </p>
      {demoAccounts.map((a, i) => (
        <button
          key={a.subject}
          className="person"
          onClick={() => switchDemo(a.subject)}
        >
          <b>{a.name}</b>
          <span>{i === 2 ? "Admin" : "Member"}</span>
          <ArrowUpRight size={18} />
        </button>
      ))}
      {signedIn && (
        <button className="link" onClick={() => switchDemo(null)}>
          Sign out
        </button>
      )}
    </Modal>
  );
}

export function SignIn({ large = false }: { large?: boolean }) {
  const [open, setOpen] = useState(false);
  const cta = (
    <button
      onClick={clerk ? undefined : () => setOpen(true)}
      className={large ? "button primary large" : "button outline"}
    >
      {large ? (
        <>
          Sign in to lend or borrow <ArrowRight size={19} />
        </>
      ) : (
        "Sign in"
      )}
    </button>
  );
  return clerk ? (
    <SignInButton mode="modal">{cta}</SignInButton>
  ) : (
    <>
      {cta}
      {open &&
        (demo ? (
          <DemoPicker close={() => setOpen(false)} />
        ) : (
          <Modal title="Sign in unavailable" close={() => setOpen(false)}>
            <p>Clerk is not configured for this installation.</p>
          </Modal>
        ))}
    </>
  );
}

export function Brand() {
  return (
    <a className="brand" href="/" aria-label="LendLoop home">
      <svg
        width="38"
        height="38"
        viewBox="0 0 40 40"
        aria-hidden="true"
        stroke="currentColor"
        strokeWidth="4"
        fill="none"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        <path d="M16 27l-2 2a7.5 7.5 0 0 1-10-11l7-7a7.5 7.5 0 0 1 11 0l2.5 2.5M24.5 7.5v6h-6" />
        <path
          d="M24 13l2-2a7.5 7.5 0 0 1 10 11l-7 7a7.5 7.5 0 0 1-11 0l-2.5-2.5M15.5 32.5v-6h6"
          transform="translate(0 0)"
        />
      </svg>
      LendLoop
    </a>
  );
}

export function Filters({
  category,
  onChange,
}: {
  category?: Category;
  onChange: (category?: Category) => void;
}) {
  const all = [undefined, ...categories];
  return (
    <div className="filters" aria-label="Filter by category" role="group">
      {all.map((c) => {
        const Icon = c ? icons[c] : LayoutGrid;
        return (
          <button
            key={c ?? "any"}
            aria-pressed={category === c}
            onClick={() => onChange(c)}
          >
            <Icon size={16} />
            {c ?? "All tools"}
          </button>
        );
      })}
    </div>
  );
}

export function AccountButton({ name }: { name: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <button
        className="row account"
        onClick={() => setOpen(true)}
        aria-label={"Switch account, " + name}
      >
        <span className="avatar">
          {name
            .split(" ")
            .map((n) => n[0])
            .slice(0, 2)
            .join("")}
        </span>
        <span className="account-name">{name.split(" ")[0]}</span>
        <ChevronDown size={15} />
      </button>
      {open && <DemoPicker signedIn close={() => setOpen(false)} />}
    </>
  );
}

export function More({
  status,
  loadMore,
}: {
  status: string;
  loadMore: (n: number) => void;
}) {
  if (status === "LoadingFirstPage" || status === "LoadingMore")
    return (
      <p role="status" className="empty">
        Loading…
      </p>
    );
  return status === "CanLoadMore" ? (
    <button className="button outline more" onClick={() => loadMore(24)}>
      Show more
    </button>
  ) : null;
}
