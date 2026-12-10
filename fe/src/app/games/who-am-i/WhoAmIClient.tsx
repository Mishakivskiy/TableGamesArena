"use client";

import { useEffect } from "react";
import { WhoAmIGame } from "@/games/who-am-i/components/WhoAmIGame";
import { registerWhoAmIServiceWorker } from "@/games/who-am-i/runtime/registerSW";

export function WhoAmIClient() {
  useEffect(() => {
    registerWhoAmIServiceWorker();
  }, []);

  return (
    <section className="whoami whoami-standalone">
      <WhoAmIGame />
    </section>
  );
}
