import type { Metadata } from "next";
import { getLegalBundle } from "@/lib/api/legal";
import LegalDocument from "../../_components/LegalDocument";

// Cache comes from the fetch-level revalidate (60s) in lib/api/legal.ts.
export async function generateMetadata(): Promise<Metadata> {
  const { en } = await getLegalBundle("school-terms");
  return { title: `${en?.title ?? "School Terms"} | Abjad`, description: "Terms for schools using the Abjad recruitment platform." };
}

export default async function Page() {
  const bundle = await getLegalBundle("school-terms");
  return <LegalDocument bundle={bundle} holding="schoolTerms" otherTerms={{ href: "/terms/teacher", label: "teacherTerms" }} />;
}
