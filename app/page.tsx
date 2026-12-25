import Workspace from "./workspace";
import { voiceConfig } from "../lib/mediator";
export const dynamic = "force-dynamic";
export default function Home() {
  return <Workspace configured={!!voiceConfig()} />;
}
