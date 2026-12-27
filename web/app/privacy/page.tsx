import { CONTACT } from "@/lib/site";
export const metadata = { title: "Privacy" };

export default function Privacy() {
  return (
    <main className="page narrow prose">
      <h1>Privacy</h1>
      <p>Tierdrop works without an account, email or password.</p>
      <h2>What we store</h2>
      <ul>
        <li>A random ID that keeps you signed in on this device. On the web it's a cookie.</li>
        <li>The nickname you choose, if you choose one.</li>
        <li>Lists and pictures you publish. These are public. Pictures are resized on your device first, which removes location data. Our own server then cuts them out. They aren't sent to an AI service.</li>
        <li>Your answers and results. Anyone with a result link can see it. We combine answers into crowd rankings.</li>
        <li>Parties you join. The others see your nickname and what you picked. The group's ranking can be opened by anyone with its link.</li>
        <li>Reports and blocks you make.</li>
      </ul>
      <p>We use your IP address briefly to limit abuse. We don't store it in our database.</p>
      <h2>Deleting your data</h2>
      <p>Open <a href="/me">You</a> and choose "Delete all my data". That removes your profile, lists, pictures and results right away. Anonymous totals in crowd rankings stay.</p>
      {CONTACT && <p>Questions: <a href={`mailto:${CONTACT}`}>{CONTACT}</a></p>}
    </main>
  );
}
