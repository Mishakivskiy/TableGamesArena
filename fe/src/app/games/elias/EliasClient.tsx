"use client";

import { useEffect } from "react";
import { EliasGame } from "@/games/elias/components/EliasGame";
import { registerEliasServiceWorker } from "@/games/elias/runtime/registerSW";

export function EliasClient() {
  useEffect(() => {
    registerEliasServiceWorker();
  }, []);

  return (
    <section className="elias">
      <EliasGame />
    </section>
  );
}
