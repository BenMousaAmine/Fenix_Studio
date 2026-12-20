import Link from "next/link";
import { Film, Plus } from "lucide-react";
import { Home } from "@/components/studio/home";
import { EmptyStrip } from "@/components/studio/strip";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { homeVideo } from "@/lib/home";
import { getMessages } from "@/lib/i18n/server";
import { listProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const [{ t, locale }, projects] = await Promise.all([getMessages(), listProjects()]);
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  if (projects.length > 0) return <Home videos={projects.map((state) => homeVideo(state, date.format(new Date(state.project.createdAt))))} />;
  return (
    <>
      <div className="grid flex-1 place-items-center px-5 py-10">
        <Empty>
          <EmptyHeader>
            <EmptyMedia>
              <Film />
            </EmptyMedia>
            <EmptyTitle>{t.projects.emptyTitle}</EmptyTitle>
            <EmptyDescription>{t.projects.emptyDescription}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/new" data-slot="button" data-variant="primary" className={buttonVariants({ size: "lg" })}>
              <Plus />
              {t.app.newVideo}
            </Link>
          </EmptyContent>
        </Empty>
      </div>
      <EmptyStrip duration={15} label={t.player.timeline} row={t.montage.tracks.shots} />
    </>
  );
}
