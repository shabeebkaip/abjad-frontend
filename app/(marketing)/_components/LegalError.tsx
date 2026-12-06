"use client";

import { usePathname } from "next/navigation";
import LegalHolding, { type LegalHoldingDoc } from "./LegalHolding";

// Route error fallback for legal pages (cold cache + API down): the holding page,
// never a blank/crashing screen. Warm ISR cache keeps the last good page instead.
export default function LegalError() {
  const p = usePathname() ?? "";
  const doc: LegalHoldingDoc = p.startsWith("/terms/teacher") ? "teacherTerms" : p.startsWith("/terms/school") ? "schoolTerms" : p.startsWith("/privacy") ? "privacy" : p.startsWith("/cookies") ? "cookies" : "terms";
  return <LegalHolding doc={doc} />;
}
