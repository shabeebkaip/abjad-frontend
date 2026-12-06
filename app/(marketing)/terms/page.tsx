import type { Metadata } from "next";
import { getLegalBundle } from "@/lib/api/legal";
import LegalChooser from "../_components/LegalChooser";

export const metadata: Metadata = {
  title: "Terms of Service | Abjad",
  description: "Terms of Service for the Abjad teacher and school recruitment platform.",
};

// Always shows both cards (links stay valid even before publishing: each
// target falls back to the holding page); version captions appear when published.
export default async function Page() {
  const [teacher, school] = await Promise.all([getLegalBundle("teacher-terms"), getLegalBundle("school-terms")]);
  return <LegalChooser teacher={teacher} school={school} />;
}
