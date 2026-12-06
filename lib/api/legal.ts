// Public legal documents. Backed by GET /api/legal/:slug?locale=ar|en and
// GET /api/legal/current-versions in abjad-backend (no auth).

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? "http://localhost:5001";

export type LegalSlug = "teacher-terms" | "school-terms" | "privacy" | "cookies";
export type LegalLocale = "ar" | "en";

export interface LegalDoc {
  slug: LegalSlug;
  locale: LegalLocale;
  title: string;
  /** Sanitised server-side (allow-list) before it is stored. */
  html: string;
  dir: "rtl" | "ltr";
  label: string;
  versionNumber: number;
  effectiveDate: string;
  publishedAt: string;
  changeNote?: string;
}

export type LegalBundle = Record<LegalLocale, LegalDoc | null>;

// Server-only. 404 = never published -> null (holding page). Network errors and
// non-404 failures THROW on purpose: during ISR revalidation Next then keeps
// serving the last good page instead of caching a holding page over a published
// document; on a cold cache the route's error.tsx renders the holding fallback.
// `next.revalidate` is the Next 16 per-request fetch cache (ISR-style, 60s).
async function getLegalDoc(slug: LegalSlug, locale: LegalLocale): Promise<LegalDoc | null> {
  try {
    const res = await fetch(`${API_URL}/api/legal/${slug}?locale=${locale}`, { next: { revalidate: 60 } });
    if (res.status === 404) return null;
    if (!res.ok) throw new Error(`Legal API ${res.status} for ${slug}/${locale}`);
    const json = await res.json();
    return json?.success && json.data?.html ? (json.data as LegalDoc) : null;
  } catch (e) {
    // A deploy build must not fail because the API is momentarily down: prerender
    // the holding page; it is revalidated (60s) on the first request after boot.
    if (process.env.NEXT_PHASE === "phase-production-build") return null;
    throw e;
  }
}

export async function getLegalBundle(slug: LegalSlug): Promise<LegalBundle> {
  const [ar, en] = await Promise.all([getLegalDoc(slug, "ar"), getLegalDoc(slug, "en")]);
  return { ar, en };
}

/** Browser-side: label of the currently published Terms for a signup role, or undefined. */
export async function getCurrentTermsLabel(role: string): Promise<string | undefined> {
  const slug: LegalSlug | null = role === "teacher" ? "teacher-terms" : role === "school" ? "school-terms" : null;
  if (!slug) return undefined;
  try {
    const res = await fetch(`${API_URL}/api/legal/current-versions`, { cache: "no-store" });
    if (!res.ok) return undefined;
    const json = await res.json();
    return json?.data?.[slug] || undefined;
  } catch {
    return undefined;
  }
}
