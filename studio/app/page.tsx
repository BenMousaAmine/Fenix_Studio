import Link from "next/link";
import { Film, Plus } from "lucide-react";
import { StatusBadge } from "@/components/status-badge";
import { buttonVariants } from "@/components/ui/button";
import { Empty, EmptyContent, EmptyDescription, EmptyHeader, EmptyMedia, EmptyTitle } from "@/components/ui/empty";
import { getMessages } from "@/lib/i18n/server";
import { format } from "@/lib/i18n/messages";
import { listProjects } from "@/lib/projects";

export const dynamic = "force-dynamic";

export default async function ProjectsPage() {
  const { t, locale } = await getMessages();
  const projects = await listProjects();
  const date = new Intl.DateTimeFormat(locale, { dateStyle: "medium", timeStyle: "short" });
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-8 px-6 pt-8 pb-16">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div className="flex flex-col gap-1">
          <h1 className="text-title-lg">{t.projects.title}</h1>
          <p className="text-body-sm text-muted-foreground">{t.projects.subtitle}</p>
        </div>
        <Link href="/new" data-slot="button" data-variant="primary" className={buttonVariants()}>
          <Plus />
          {t.app.newVideo}
        </Link>
      </div>
      {projects.length === 0 ? (
        <Empty className="rounded-2xl border border-dashed border-border py-16">
          <EmptyHeader>
            <EmptyMedia>
              <Film />
            </EmptyMedia>
            <EmptyTitle>{t.projects.emptyTitle}</EmptyTitle>
            <EmptyDescription>{t.projects.emptyDescription}</EmptyDescription>
          </EmptyHeader>
          <EmptyContent>
            <Link href="/new" data-slot="button" data-variant="primary" className={buttonVariants()}>
              <Plus />
              {t.app.newVideo}
            </Link>
          </EmptyContent>
        </Empty>
      ) : (
        <ul className="grid grid-cols-2 gap-5 sm:grid-cols-3 lg:grid-cols-4">
          {projects.map(({ project, status, thumb }) => (
            <li key={project.id}>
              <Link
                href={`/projects/${project.id}`}
                className="group flex flex-col overflow-hidden rounded-2xl border border-border bg-card transition-shadow hover:shadow-md"
              >
                <div className="relative aspect-[9/16] bg-muted">
                  {thumb ? (
                    <img
                      src={`/api/projects/${project.id}/files/thumb.jpg`}
                      alt=""
                      className="absolute inset-0 size-full object-cover transition-transform duration-300 group-hover:scale-[1.02]"
                    />
                  ) : (
                    <Film className="absolute top-1/2 left-1/2 size-8 -translate-x-1/2 -translate-y-1/2 text-muted-foreground" />
                  )}
                  <div className="absolute top-3 left-3">
                    <StatusBadge status={status} t={t} glass />
                  </div>
                </div>
                <div className="flex flex-col gap-0.5 p-3">
                  <span className="truncate text-body-sm font-medium">{project.title}</span>
                  <span className="text-caption text-muted-foreground">
                    {format(t.projects.created, { date: date.format(new Date(project.createdAt)) })}
                  </span>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
