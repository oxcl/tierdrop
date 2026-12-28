import { useSite } from "@/lib/router";

export function Privacy() {
  const { contact } = useSite();
  return (
    <main className="page prose">
      <h1>Privacy</h1>
      <p>ZuzuPick works without an account, email or password.</p>
      <h2>What we store</h2>
      <ul>
        <li>A random ID that keeps you signed in on this device. On the web it's a cookie.</li>
        <li>The nickname you choose, if you choose one.</li>
        <li>Sets and photos you make a link for. Anyone with the link can open them, and if you choose so they're on the home page. Photos are made smaller on your device before they're sent, which also removes location data. Photos you only play with never leave your device.</li>
        <li>How your games ended. Anyone with the link to a result can see it. We count them all together to show how many people picked the same.</li>
        <li>Who you vote for when it's one or the other, so you have one vote each time. Others only see the totals.</li>
        <li>Reports and blocks you make.</li>
      </ul>
      <p>We use your IP address briefly to limit abuse. We don't store it in our database.</p>
      <h2>Ads</h2>
      <p>There are no ads yet. Once there are, they come from Google and keep ZuzuPick free: AdSense on the website, AdMob in the app. Google and other companies it works with use cookies, your phone's advertising ID or similar storage on your device to show ads based on your earlier visits to this and other websites and apps. They also use them to count how often an ad was seen, and to stop fraud. They get your IP address, and which page or app you're on.</p>
      <p>You can turn personalized ads off in Google's <a href="https://www.google.com/settings/ads" rel="noreferrer">Ads Settings</a> or in your phone's settings, and those of other companies at <a href="https://www.aboutads.info" rel="noreferrer">aboutads.info</a>. In some countries you're asked first, and you can change your answer later. Google explains <a href="https://policies.google.com/technologies/partner-sites" rel="noreferrer">what it does with this data</a>.</p>
      <h2>Deleting your data</h2>
      <p>Open <a href="/me">You</a> and choose "Delete all my data". That removes your name, sets, photos, results and votes right away. Anonymous totals stay.</p>
      {contact && <p>Questions: <a href={`mailto:${contact}`}>{contact}</a></p>}
    </main>
  );
}

export function Terms() {
  const { contact } = useSite();
  return (
    <main className="page prose">
      <h1>Terms</h1>
      <p>Anyone with the link to your set can play it and share it. You keep ownership of what you post and let us show it on ZuzuPick.</p>
      <h2>Don't post</h2>
      <ul>
        <li>Hate, harassment or threats, including sets made to hurt private people.</li>
        <li>Sexual or graphic violent content, or anything that sexualises minors.</li>
        <li>Photos you don't have the right to use, or of people who haven't agreed to it.</li>
        <li>Spam, scams or anything illegal.</li>
      </ul>
      <p>Use "Report or block" on any set to flag it. Sets reported by several people are hidden until we review them. We remove content and people that break these rules.</p>
      {contact && <p>Contact: <a href={`mailto:${contact}`}>{contact}</a></p>}
    </main>
  );
}
