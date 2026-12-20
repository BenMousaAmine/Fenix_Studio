import { notFound } from "next/navigation";
import { Editor } from "@/components/editor/editor";
import { readCatalog } from "@/lib/catalog";
import { projectShelf, projectState } from "@/lib/projects";
import { listStyles } from "@/lib/styles";

export const dynamic = "force-dynamic";

export default async function ProjectPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const state = await projectState(id).catch(() => null);
  if (!state) notFound();
  const [catalog, known, shelf] = await Promise.all([readCatalog(), listStyles(), projectShelf()]);
  const blocks = catalog.filter((item) => item.source === "fenix");
  const styles = known.filter((style) => style.status === "ready").map((style) => ({ id: style.id, name: style.card?.name || style.title }));
  return <Editor key={id} initial={state} blocks={blocks} styles={styles} shelf={shelf} />;
}
