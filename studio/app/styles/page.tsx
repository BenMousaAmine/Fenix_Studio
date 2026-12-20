import { StylesHome } from "@/components/styles/styles-home";
import { listStyles } from "@/lib/styles";
import { readTaste } from "@/lib/taste";

export const dynamic = "force-dynamic";

export default async function StylesPage() {
  const [styles, taste] = await Promise.all([listStyles(), readTaste()]);
  return <StylesHome styles={styles} taste={taste} />;
}
