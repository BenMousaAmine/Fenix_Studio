import { StylesHome } from "@/components/styles/styles-home";
import { getMessages } from "@/lib/i18n/server";
import { listStyles } from "@/lib/styles";
import { readTaste } from "@/lib/taste";

export const dynamic = "force-dynamic";

export default async function StylesPage() {
  const { t } = await getMessages();
  const [styles, taste] = await Promise.all([listStyles(), readTaste()]);
  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-6 px-6 pt-8 pb-16">
      <div className="flex flex-col gap-1">
        <h1 className="text-title-lg">{t.styles.title}</h1>
        <p className="max-w-2xl text-body-sm text-muted-foreground">{t.styles.subtitle}</p>
      </div>
      <StylesHome styles={styles} taste={taste} />
    </div>
  );
}
