import "server-only";
import path from "node:path";

export const ROOT = process.env["FENIX_ROOT"] ?? path.resolve(process.cwd(), "..");
export const PROJECTS = path.join(ROOT, "projects");
export const KIT_CLI = path.join(ROOT, "kit", "cli.ts");

const ID = /^[a-z0-9][a-z0-9-]{0,80}$/;

export function projectDir(id: string): string {
  if (!ID.test(id)) throw new Error(`invalid project id: ${id}`);
  return path.join(PROJECTS, id);
}

export function insideProject(id: string, relative: string): string {
  const dir = projectDir(id);
  const file = path.resolve(dir, relative);
  if (file !== dir && !file.startsWith(`${dir}${path.sep}`)) throw new Error(`outside the project: ${relative}`);
  return file;
}
