import published from "./release.json";
import sample from "./release.sample.json";

const REPOSITORY = "VLingott/anderwald-releases";

export const command = "curl -fsSL https://some.engineer/install.sh | sh";

export const releasesPage = `https://github.com/${REPOSITORY}/releases`;

export const builds = [
  { id: "windows-x86_64-setup", system: "windows", label: "Windows", ending: "exe" },
  { id: "linux-x86_64", system: "linux", label: "Linux", ending: "tar.gz" },
] as const;

type File = { name: string; size: number };
export type Release = { version: string; date: string; files: Record<(typeof builds)[number]["id"], File> };

export const address = (release: Release, file: File) => `${releasesPage}/download/v${release.version}/${file.name}`;

function checked(release: Release): Release {
  if (!/^\d+\.\d+\.\d+$/.test(release.version)) throw new Error(`release.json: bad version ${release.version}`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(release.date) || Number.isNaN(Date.parse(release.date)))
    throw new Error(`release.json: bad date ${release.date}`);
  for (const { id, ending } of builds) {
    const file = release.files?.[id];
    const expected = `anderwald-${release.version}-${id}.${ending}`;
    if (file?.name !== expected && file?.name !== expected.replace("anderwald", "ziellos")) throw new Error(`release.json: ${file?.name} should be ${expected}`);
    if (!Number.isInteger(file.size) || file.size <= 0) throw new Error(`release.json: bad size of ${expected}`);
  }
  return release;
}

const sampled = import.meta.env.DEV && process.env.SAMPLE_RELEASE === "1";
const chosen = (sampled ? sample.release : published.release) as Release | null;

export const release = chosen && checked(chosen);
