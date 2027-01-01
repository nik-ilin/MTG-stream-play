import { useEffect, useMemo, useState } from "react";
import type { Card } from "./model";
import { printKey, type PrintData } from "./prints";
import { englishPriceIdentifier, englishPriceReferences, useJob } from "./scry";

export function useEnglishPrices(cards: Card[], enabled = true) {
  const { running } = useJob();
  const [result, setResult] = useState({
    targets: "[]",
    references: new Map<string, PrintData>(),
  });
  const targets = useMemo(() => {
    if (!enabled) return "[]";
    const ids = new Map<
      string,
      NonNullable<ReturnType<typeof englishPriceIdentifier>>
    >();
    for (const card of cards) {
      const id = englishPriceIdentifier(card);
      if (id) ids.set(printKey(id, "en"), id);
    }
    return JSON.stringify(
      [...ids.entries()]
        .sort(([a], [b]) => a.localeCompare(b))
        .map(([, id]) => id),
    );
  }, [cards, enabled]);

  useEffect(() => {
    if (running || targets === "[]") return;
    const controller = new AbortController();
    const timeout = window.setTimeout(async () => {
      try {
        const references = await englishPriceReferences(
          JSON.parse(targets),
          controller.signal,
        );
        if (!controller.signal.aborted) setResult({ targets, references });
      } catch {
        if (!controller.signal.aborted)
          setResult({ targets, references: new Map() });
      }
    }, 350);
    return () => {
      window.clearTimeout(timeout);
      controller.abort();
    };
  }, [running, targets]);

  return {
    references: result.references,
    loading: targets !== "[]" && targets !== result.targets,
  };
}
