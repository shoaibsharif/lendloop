"use client";
export default function ErrorPage({ reset }: { reset: () => void }) {
  return (
    <main className="shell empty">
      <h2>We couldn’t load the board.</h2>
      <p>Check your connection and try again.</p>
      <button className="button outline" onClick={reset}>
        Try again
      </button>
    </main>
  );
}
