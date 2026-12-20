import { Gallery } from "@/components/gallery/gallery";
import { readCatalog } from "@/lib/catalog";
import { listProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const [items, states] = await Promise.all([readCatalog(), listProjects()]);
  const projects = states.filter((state) => state.montage.timeline !== null).map((state) => ({ id: state.project.id, title: state.project.title }));
  return <Gallery items={items} projects={projects} />;
}
