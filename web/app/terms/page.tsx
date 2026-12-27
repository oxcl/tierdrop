import { CONTACT } from "@/lib/site";
export const metadata = { title: "Terms" };

export default function Terms() {
  return (
    <main className="page narrow prose">
      <h1>Terms</h1>
      <p>Lists you publish are public, and anyone can play and share them. You keep ownership of what you post and let us show it on Tierdrop.</p>
      <h2>Don't post</h2>
      <ul>
        <li>Hate, harassment or threats, including lists that rank private people.</li>
        <li>Sexual or graphic violent content, or anything that sexualises minors.</li>
        <li>Photos you don't have the right to use, or of people who haven't agreed to it.</li>
        <li>Spam, scams or anything illegal.</li>
      </ul>
      <p>Use "Report or block" on any list to flag it. Lists reported by several people are hidden until we review them. We remove content and people that break these rules.</p>
      {CONTACT && <p>Contact: <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>}
    </main>
  );
}
