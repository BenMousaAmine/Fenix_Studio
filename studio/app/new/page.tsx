import { NewProjectForm } from "@/components/new-project-form";
import { getMessages } from "@/lib/i18n/server";

export const dynamic = "force-dynamic";

export default async function NewVideoPage() {
  const { t } = await getMessages();
  return (
    <div className="mx-auto flex w-full max-w-2xl flex-col gap-8 px-6 pt-8 pb-16">
      <div className="flex flex-col gap-1">
        <h1 className="text-title-lg">{t.newVideo.title}</h1>
        <p className="text-body-sm text-muted-foreground">{t.newVideo.subtitle}</p>
      </div>
      <NewProjectForm />
    </div>
  );
}
