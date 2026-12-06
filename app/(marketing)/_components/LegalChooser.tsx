"use client";

import Link from "next/link";
import { ArrowRight } from "lucide-react";
import { useTranslation } from "@/lib/i18n/useTranslation";
import { formatDate } from "@/lib/i18n/format";
import type { LegalBundle } from "@/lib/api/legal";

export default function LegalChooser({ teacher, school }: { teacher: LegalBundle; school: LegalBundle }) {
  const { t, lang } = useTranslation();
  const l = t.legal;
  const cards = [
    { href: "/terms/teacher", title: l.teacherTerms, desc: l.teacherTermsDesc, doc: teacher[lang] ?? teacher.en ?? teacher.ar },
    { href: "/terms/school", title: l.schoolTerms, desc: l.schoolTermsDesc, doc: school[lang] ?? school.en ?? school.ar },
  ];
  return (
    <section className="legal-page mx-auto max-w-3xl px-5 sm:px-6 pt-28 sm:pt-36 pb-24 min-h-[70vh]">
      <h1 className="text-3xl sm:text-4xl font-extrabold text-gray-950 tracking-tight">{l.terms}</h1>
      <p className="mt-3 mb-8 text-gray-600">{l.chooseTerms}</p>
      <div className="grid gap-4 sm:grid-cols-2">
        {cards.map((c) => (
          <Link key={c.href} href={c.href} className="group flex flex-col rounded-2xl border border-gray-200 bg-white p-6 min-h-[44px] hover:border-[var(--brand-primary)] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[var(--brand-primary)]">
            <span className="font-semibold text-gray-950">{c.title}</span>
            <span className="mt-1 text-gray-600">{c.desc}</span>
            {c.doc && (
              <span className="mt-3 text-sm text-gray-500">
                {l.versionLabel} {c.doc.versionNumber} · {l.effectiveDateLabel} {formatDate(c.doc.effectiveDate, lang, { dateStyle: "long", timeZone: "UTC" })}
              </span>
            )}
            <ArrowRight className="mt-4 h-5 w-5 rtl:-scale-x-100" style={{ color: "var(--brand-primary)" }} aria-hidden="true" />
          </Link>
        ))}
      </div>
    </section>
  );
}
