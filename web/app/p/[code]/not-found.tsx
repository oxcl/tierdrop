import { Drip } from "@/components/bits";
import { PartyBar } from "@/components/JoinParty";

export default function NoParty() {
  return (
    <main className="page narrow">
      <div className="empty"><Drip mood="cry" size={120} /><h1>No party here</h1><p>Check the code. Rooms also close when nobody has played for a while.</p></div>
      <PartyBar />
    </main>
  );
}
