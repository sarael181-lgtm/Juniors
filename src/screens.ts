// Discovers screens from the screens/ folders, so nobody edits a shared route list.
//   screens/<folder>/index.tsx   -> the screen, rendered at #/screens/<folder>
//   screens/<folder>/README.md   -> title (first "# " line) and Status row
// A folder without index.tsx is listed as "not built yet".
import type { ComponentType } from "react";

const readmes = import.meta.glob("../screens/*/README.md", {
  query: "?raw",
  import: "default",
  eager: true,
}) as Record<string, string>;

type ScreenModule = { default: ComponentType };
const components = import.meta.glob("../screens/*/index.tsx") as Record<
  string,
  () => Promise<ScreenModule>
>;

export type ScreenInfo = {
  id: string;
  path: string;
  title: string;
  status: string;
  load?: () => Promise<ScreenModule>;
};

const folderOf = (p: string) => p.split("/")[2];

function parseReadme(text: string, fallback: string) {
  const title = text.split("\n").find((l) => l.startsWith("# "))?.slice(2).trim() ?? fallback;
  const status = text.match(/\|\s*Status\s*\|\s*([^|]+?)\s*\|/)?.[1] ?? "—";
  return { title, status };
}

const ids = new Set([...Object.keys(readmes), ...Object.keys(components)].map(folderOf));

export const screens: ScreenInfo[] = [...ids].sort().map((id) => {
  const readme = readmes[`../screens/${id}/README.md`] ?? "";
  return {
    id,
    path: `/screens/${id}`,
    ...parseReadme(readme, id),
    load: components[`../screens/${id}/index.tsx`],
  };
});
