"use client";

import Link from "next/link";
import { memo, useEffect, useRef, useState, type Ref } from "react";
import { Printer } from "lucide-react";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatDate } from "@/lib/i18n/format";
import type { LegalBundle } from "@/lib/api/legal";
import LegalHolding, { type LegalHoldingDoc } from "./LegalHolding";

interface Heading { id: string; text: string; level: 2 | 3 }

// Arabic-safe slug: keep Unicode letters/digits, collapse everything else to "-".
const slugify = (s: string) => s.trim().toLowerCase().replace(/[^\p{L}\p{N}]+/gu, "-").replace(/^-+|-+$/g, "") || "section";

function TocLinks({ headings, active, onNavigate }: { headings: Heading[]; active: string; onNavigate?: () => void }) {
  return (
    <ul>
      {headings.map((h) => (
        <li key={h.id}>
          <a
            href={`#${h.id}`}
            onClick={onNavigate}
            aria-current={active === h.id ? "location" : undefined}
            className={`block py-1 hover:text-gray-950 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)] ${h.level === 3 ? "ps-3" : ""} ${active === h.id ? "font-semibold text-gray-950" : "text-gray-600"}`}
          >
            {h.text}
          </a>
        </li>
      ))}
    </ul>
  );
}

// Memoised so TOC/active-section state changes never re-render the article:
// a re-render would reset innerHTML and discard the ids/table wrappers added below.
const Prose = memo(function Prose({ html, dir, lang, artRef }: { html: string; dir: "rtl" | "ltr"; lang: string; artRef: Ref<HTMLElement> }) {
  // Safe: html is sanitised server-side by the backend allow-list sanitiser
  // (legal-sanitize.ts) on every save, and only admins can author it.
  return <article ref={artRef} dir={dir} lang={lang} className="legal-prose" dangerouslySetInnerHTML={{ __html: html }} />;
});

export default function LegalDocument({
  bundle, holding, otherTerms,
}: {
  bundle: LegalBundle;
  holding: LegalHoldingDoc;
  /** Cross-link shown under the header (teacher <-> school terms). */
  otherTerms?: { href: string; label: "teacherTerms" | "schoolTerms" };
}) {
  const { t, lang } = useTranslation();
  const l = t.legal;
  const doc = bundle[lang] ?? bundle[lang === "ar" ? "en" : "ar"];
  const articleRef = useRef<HTMLElement>(null);
  const tocRef = useRef<HTMLDetailsElement>(null);
  const [headings, setHeadings] = useState<Heading[]>([]);
  const [active, setActive] = useState("");

  // Runs after the stored HTML is in the DOM: give h2/h3 ids (for the TOC) and
  // wrap tables in a focusable scroll region. Both are DOM-only tweaks to
  // already-sanitised markup; they never touch the HTML string React renders.
  useEffect(() => {
    const el = articleRef.current;
    if (!el) return;
    const seen = new Set<string>();
    const found: Heading[] = [];
    el.querySelectorAll<HTMLHeadingElement>("h2, h3").forEach((h) => {
      const text = h.textContent?.trim() ?? "";
      if (!text) return;
      let id = slugify(text), n = 2;
      while (seen.has(id) || (document.getElementById(id) && document.getElementById(id) !== h)) id = `${slugify(text)}-${n++}`;
      seen.add(id);
      h.id = id;
      found.push({ id, text, level: h.tagName === "H2" ? 2 : 3 });
    });
    el.querySelectorAll("table").forEach((tb) => {
      if (tb.parentElement?.dataset.tableWrap) return;
      const w = document.createElement("div");
      w.dataset.tableWrap = "1";
      w.className = "overflow-x-auto";
      w.tabIndex = 0;
      w.setAttribute("role", "region");
      w.setAttribute("aria-label", l.tableLabel);
      tb.replaceWith(w);
      w.appendChild(tb);
      tb.style.display = "table"; // wrapper scrolls; neutralise the no-JS fallback
    });
    // eslint-disable-next-line react-hooks/set-state-in-effect -- headings only exist after the HTML is mounted
    setHeadings((prev) => (prev.map((h) => h.id).join() === found.map((h) => h.id).join() ? prev : found));
    if (found.length < 3) return;
    const io = new IntersectionObserver(
      (entries) => { const v = entries.find((e) => e.isIntersecting); if (v) setActive(v.target.id); },
      { rootMargin: "-10% 0px -75% 0px" },
    );
    el.querySelectorAll("h2[id], h3[id]").forEach((h) => io.observe(h));
    return () => io.disconnect();
  }, [doc?.locale, doc?.versionNumber, doc?.html, l.tableLabel]);

  if (!doc) return <LegalHolding doc={holding} />;

  const showToc = headings.length >= 3;
  // Fixed zones keep server and client output identical (no hydration drift) and
  // stop the date-only effective date (stored midnight UTC) showing a day early.
  const fmtEffective = (d: string) => formatDate(d, lang, { dateStyle: "long", timeZone: "UTC" });
  const fmt = (d: string) => formatDate(d, lang, { dateStyle: "long", timeZone: "Asia/Riyadh" });

  return (
    <section className="legal-page mx-auto max-w-3xl lg:max-w-5xl px-5 sm:px-6 pt-28 sm:pt-36 pb-24 min-h-[70vh]">
      <header className="legal-head mb-10 pb-6 border-b border-gray-200 lg:max-w-3xl">
        <div className="flex items-start justify-between gap-4">
          <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-950 tracking-tight">{doc.title}</h1>
          <button type="button" onClick={() => window.print()} className="legal-print-hide hidden sm:inline-flex shrink-0 items-center gap-1.5 text-sm font-semibold min-h-[44px] px-2 rounded focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]" style={{ color: "var(--brand-primary)" }}>
            <Printer className="h-4 w-4" aria-hidden="true" />
            {l.printPage}
          </button>
        </div>
        <p className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-gray-500">
          <span className="inline-flex rounded-full bg-gray-100 px-2.5 py-0.5 font-semibold text-gray-700">{l.versionLabel} {doc.versionNumber}</span>
          <span>{l.effectiveDateLabel} <time dateTime={doc.effectiveDate}>{fmtEffective(doc.effectiveDate)}</time></span>
          <span>{l.lastUpdatedLabel} <time dateTime={doc.publishedAt}>{fmt(doc.publishedAt)}</time></span>
        </p>
        {otherTerms && (
          <p className="legal-print-hide mt-3 text-sm text-gray-600">
            {l.otherTermsPrefix} {l[otherTerms.label]}?{" "}
            <Link href={otherTerms.href} className="font-semibold underline" style={{ color: "var(--brand-primary)" }}>{l[otherTerms.label]}</Link>
          </p>
        )}
      </header>

      {showToc && (
        <details ref={tocRef} className="legal-toc lg:hidden mb-8 rounded-xl border border-gray-200 bg-gray-50 p-4">
          <summary className="cursor-pointer font-semibold text-gray-950 min-h-[44px] flex items-center">{l.onThisPage}</summary>
          <div className="mt-2 text-sm"><TocLinks headings={headings} active={active} onNavigate={() => tocRef.current?.removeAttribute("open")} /></div>
        </details>
      )}

      <div className={showToc ? "lg:grid lg:grid-cols-[minmax(0,1fr)_14rem] lg:gap-12" : "lg:max-w-3xl"}>
        <Prose key={`${doc.locale}-${doc.versionNumber}`} artRef={articleRef} html={doc.html} dir={doc.dir} lang={doc.locale} />
        {showToc && (
          <nav aria-labelledby="toc-h" className="legal-toc hidden lg:block sticky top-28 self-start max-h-[calc(100vh-8rem)] overflow-y-auto border-s border-gray-200 ps-4 text-sm">
            <p id="toc-h" className="mb-2 text-xs font-bold uppercase tracking-wide text-gray-500 rtl:normal-case rtl:tracking-normal">{l.onThisPage}</p>
            <TocLinks headings={headings} active={active} />
          </nav>
        )}
      </div>

      <p className="hidden print:block mt-8 text-xs text-gray-500" dir="ltr">abjad.sa</p>
      <a href="#top" onClick={(e) => { e.preventDefault(); window.scrollTo({ top: 0 }); }} className="legal-print-hide mt-12 inline-block text-sm font-semibold" style={{ color: "var(--brand-primary)" }}>
        {l.backToTop}
      </a>
    </section>
  );
}
