import { notFound } from "next/navigation";
import { StyleView } from "@/components/styles/style-view";
import { readCatalog } from "@/lib/catalog";
import { styleState } from "@/lib/styles";

export const dynamic = "force-dynamic";

export default async function StylePage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await styleState(id).catch(() => null);
  if (!state) notFound();
  const blocks = (await readCatalog()).filter((item) => item.source === "fenix");
  return <StyleView initial={state} blocks={blocks} />;
}
