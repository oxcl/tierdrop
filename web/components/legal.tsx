import { useSite } from "@/lib/router";

export function Privacy() {
  const { contact } = useSite();
  return (
    <main className="page narrow prose">
      <h1>Privacy</h1>
      <p>Tierdrop works without an account, email or password.</p>
      <h2>What we store</h2>
      <ul>
        <li>A random ID that keeps you signed in on this device. On the web it's a cookie.</li>
        <li>The nickname you choose, if you choose one.</li>
        <li>Lists and pictures you publish. These are public. Pictures are turned into stickers on your device before they're sent, which also removes location data.</li>
        <li>Your answers and results. Anyone with a result link can see it. We combine answers into crowd rankings.</li>
        <li>Parties you join. The others see your nickname and what you picked. The group's ranking can be opened by anyone with its link.</li>
        <li>Reports and blocks you make.</li>
      </ul>
      <p>We use your IP address briefly to limit abuse. We don't store it in our database.</p>
      <h2>Deleting your data</h2>
      <p>Open <a href="/me">You</a> and choose "Delete all my data". That removes your profile, lists, pictures and results right away. Anonymous totals in crowd rankings stay.</p>
      {contact && <p>Questions: <a href={`mailto:${contact}`}>{contact}</a></p>}
    </main>
  );
}

export function Terms() {
  const { contact } = useSite();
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
      {contact && <p>Contact: <a href={`mailto:${contact}`}>{contact}</a></p>}
    </main>
  );
}
