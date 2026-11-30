// PROTOTYPE, throwaway. Where the discovery tutorial starts.
import { useState } from "react";
import { Link } from "react-router";

import type { Route } from "./+types/discover";
import {
  startDiscovery,
  leaveDiscovery,
} from "../discovery/discovery-engine";
import { DiscoveryHouse } from "../discovery/discovery-house";
import { Mist } from "../discovery/discovery-hud";
import { isDiscovering } from "../discovery/discovery-mode";

export const meta: Route.MetaFunction = () => [
  { title: "Discover - Abodeo" },
  { name: "description", content: "Your home, sorted." },
];

export default function Discover() {
  const [isLeaving, setIsLeaving] = useState(false);
  const begin = () => {
    setIsLeaving(true);
    setTimeout(() => startDiscovery(), 900);
  };
  return (
    <main className={isLeaving ? "discovery-start is-leaving" : "discovery-start"}>
      <Mist />
      <div className="discovery-start-words">
        <DiscoveryHouse level={4} />
        <h1>There is a home out there somewhere.</h1>
        <p>No instructions. Look around, try things, and the mist will lift.</p>
        <button type="button" className="button-main" onClick={begin}>
          Begin
        </button>
        <Link
          to="/dashboard"
          reloadDocument
          onClick={(event) => {
            if (!isDiscovering()) return;
            event.preventDefault();
            leaveDiscovery("/dashboard");
          }}
        >
          I know my way around
        </Link>
      </div>
    </main>
  );
}
