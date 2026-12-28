"use client";
import type { FunctionReturnType } from "convex/server";
import { useEffect, useState } from "react";
import { useConvexAuth, useAction } from "convex/react";
import { ArrowRight, Handshake, CalendarDays, Search } from "lucide-react";
import { api } from "@/convex/_generated/api";
import { Brand, Filters, Modal, SignIn, More, type Category } from "./ui";
import { clerk, demo } from "./providers";
import { ToolArt } from "./tool-art";
import { Board } from "./board";
import { Street } from "./street";

type CatalogPage = FunctionReturnType<typeof api.tools.available>;
function Catalog({ category }: { category?: Category }) {
  const available = useAction(api.tools.available);
  const [results, setResults] = useState<CatalogPage["page"]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [status, setStatus] = useState<
    "Loading" | "Exhausted" | "CanLoadMore" | "Error"
  >("Loading");
  useEffect(() => {
    if (status !== "Loading") return;
    let current = true;
    const timer = setTimeout(async () => {
      try {
        const result = await available({
          category,
          paginationOpts: { cursor, numItems: 24 },
        });
        if (!current) return;
        setResults((prev) => prev.concat(result.page));
        setCursor(result.continueCursor);
        setStatus(result.isDone ? "Exhausted" : "CanLoadMore");
      } catch {
        if (current) setStatus("Error");
      }
    }, 0);
    return () => {
      current = false;
      clearTimeout(timer);
    };
  }, [available, category, cursor, status]);
  return (
    <>
      <div className="grid public">
        {results.map((t, i) => (
          <article key={t.name + i} className="row tile">
            <ToolArt {...t} />
            <div>
              <h3>{t.name}</h3>
              <p>{t.category}</p>
            </div>
          </article>
        ))}
      </div>
      {!results.length && status === "Exhausted" && (
        <p className="empty" role="status">
          No tools available {category ? "in this category " : ""}today.
        </p>
      )}
      {status === "Error" ? (
        <p className="empty" role="alert">
          Couldn’t load the tools.{" "}
          <button className="link" onClick={() => setStatus("Loading")}>
            Try again
          </button>
        </p>
      ) : (
        <More
          status={status === "Loading" ? "LoadingMore" : status}
          loadMore={() => setStatus("Loading")}
        />
      )}
    </>
  );
}
function PublicBoard() {
  const [category, setCategory] = useState<Category>();
  const [help, setHelp] = useState(false);

  return (
    <>
      <header>
        <div className="shell spread row">
          <Brand />
          <div className="row header-actions">
            <button className="plain" onClick={() => setHelp(true)}>
              How it works
            </button>
            <SignIn />
          </div>
        </div>
      </header>
      <main>
        <div className="hero">
          <div className="shell hero-inner">
            <div className="intro">
              <h1>
                Borrow what you need.
                <br />
                <span>Lend what you don’t.</span>
              </h1>
              <p>
                A neighborhood tool library. Share what’s in your shed and find
                what’s missing from yours.
              </p>
              <SignIn large />
            </div>
            <Street />
          </div>
        </div>
        <section className="shell catalog" aria-labelledby="available">
          <h2 id="available">Available tools</h2>
          <Filters category={category} onChange={setCategory} />
          <Catalog key={category ?? "all"} category={category} />
        </section>
      </main>
      {help && (
        <Modal title="How it works" close={() => setHelp(false)}>
          <div className="step">
            <Search />
            <div>
              <h3>Find a tool</h3>
              <p>
                Browse what’s available today. Sign in for details and lender
                names.
              </p>
            </div>
          </div>
          <div className="step">
            <CalendarDays />
            <div>
              <h3>Ask for dates</h3>
              <p>
                Choose when you’ll need the tool. Its owner can approve or
                decline your request.
              </p>
            </div>
          </div>
          <div className="step">
            <Handshake />
            <div>
              <h3>Share and return</h3>
              <p>
                Arrange a handoff with your neighbor. The owner marks the tool
                returned when it’s back.
              </p>
            </div>
          </div>
          <button className="button primary" onClick={() => setHelp(false)}>
            Browse tools <ArrowRight size={18} />
          </button>
        </Modal>
      )}
    </>
  );
}

function SignedBoard() {
  const { isAuthenticated, isLoading } = useConvexAuth();
  if (isLoading)
    return (
      <main className="shell empty" role="status">
        Opening LendLoop…
      </main>
    );
  return isAuthenticated ? <Board /> : <PublicBoard />;
}
export default function Home() {
  return clerk || demo ? <SignedBoard /> : <PublicBoard />;
}
