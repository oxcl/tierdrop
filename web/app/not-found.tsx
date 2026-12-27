import Link from "next/link";
import { Drip } from "@/components/bits";

export default function NotFound() {
  return <main className="page narrow center empty"><Drip mood="cry" size={130} /><h1>This one's gone</h1><p>It may have been deleted, or the link is wrong.</p><Link className="btn" href="/">Find another list</Link></main>;
}
