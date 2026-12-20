import { Gallery } from "@/components/gallery/gallery";
import { readCatalog } from "@/lib/catalog";
import { listProjects } from "@/lib/projects";
import { getMessages } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function ExplorePage() {
  const { t } = await getMessages();
  const items = await readCatalog();
  const projects = (await listProjects())
    .filter((state) => state.montage.timeline !== null)
    .map((state) => ({ id: state.project.id, title: state.project.title }));
  return (
    <div className="mx-auto flex w-full max-w-7xl flex-col gap-6 px-6 pt-8 pb-16">
      <div className="flex flex-col gap-1">
        <h1 className="text-title-lg">{t.explore.title}</h1>
        <p className="max-w-2xl text-body-sm text-muted-foreground">{t.explore.subtitle}</p>
      </div>
      <Gallery items={items} projects={projects} />
    </div>
  );
}
