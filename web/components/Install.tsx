import { useState } from "react";
import { install, useInstall } from "@/lib/install";

/** Offers to put the site on the home screen, where that's possible and hasn't happened yet. */
export function Install() {
  const how = useInstall();
  const [steps, setSteps] = useState(false);
  if (!how) return null;
  return (
    <div className="h-app">
      <img src="/icons/192.png" alt="" width={56} height={56} />
      <span role="status">{steps ? <small>Tap your browser's <b>Share</b> button, then <b>Add to Home Screen</b>.</small> : <><strong>Get the app</strong><small>Full screen, right on your home screen.</small></>}</span>
      {!steps && <button className="a-btn" onClick={() => { if (how === "ios") setSteps(true); else void install(); }}>Install</button>}
    </div>
  );
}
