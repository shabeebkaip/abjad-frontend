import type { Metadata } from "next";
import { getLegalBundle } from "@/lib/api/legal";
import LegalDocument from "../../_components/LegalDocument";

// Cache comes from the fetch-level revalidate (60s) in lib/api/legal.ts.
export async function generateMetadata(): Promise<Metadata> {
  const { en } = await getLegalBundle("teacher-terms");
  return { title: `${en?.title ?? "Teacher Terms"} | Abjad`, description: "Terms for teachers using the Abjad recruitment platform." };
}

export default async function Page() {
  const bundle = await getLegalBundle("teacher-terms");
  return <LegalDocument bundle={bundle} holding="teacherTerms" otherTerms={{ href: "/terms/school", label: "schoolTerms" }} />;
}
