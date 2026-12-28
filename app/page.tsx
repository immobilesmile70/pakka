import Workspace from "./workspace";
import { voiceConfig } from "../lib/mediator";
export const dynamic = "force-dynamic";

export async function generateMetadata({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | string[] | undefined>>;
}) {
  const invite = (await searchParams).room !== undefined;
  return { robots: { index: !invite, follow: !invite } };
}

export default function Home() {
  return <Workspace configured={!!voiceConfig()} />;
}
