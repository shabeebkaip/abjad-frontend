import type { Metadata } from "next";
import { getLegalBundle } from "@/lib/api/legal";
import LegalDocument from "../_components/LegalDocument";

// Cache comes from the fetch-level revalidate (60s) in lib/api/legal.ts.
export async function generateMetadata(): Promise<Metadata> {
  const { en } = await getLegalBundle("cookies");
  return { title: `${en?.title ?? "Cookie Notice"} | Abjad`, description: "Cookie Notice for the Abjad teacher and school recruitment platform." };
}

export default async function Page() {
  const bundle = await getLegalBundle("cookies");
  return <LegalDocument bundle={bundle} holding="cookies" />;
}
