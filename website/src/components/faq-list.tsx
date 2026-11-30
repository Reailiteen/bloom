"use client";

import { useEffect, useRef } from "react";
import { ChevronDown, Minus, Plus } from "lucide-react";
import { faqs } from "@/lib/site";
import { track } from "@/lib/analytics";

type FAQItem = { id: string; q: string; a: string };

export function FAQList({ items = faqs, indicator = "plus" }: { items?: readonly FAQItem[]; indicator?: "plus" | "chevron" }) {
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    let frame = 0;

    function openLinkedAnswer() {
      cancelAnimationFrame(frame);
      const answer = document.getElementById(window.location.hash.slice(1));
      if (!(answer instanceof HTMLDetailsElement) || !listRef.current?.contains(answer)) return;

      answer.open = true;
      frame = requestAnimationFrame(() => {
        answer.querySelector("summary")?.focus({ preventScroll: true });
        answer.scrollIntoView({ behavior: "instant", block: "start" });
      });
    }

    openLinkedAnswer();
    window.addEventListener("hashchange", openLinkedAnswer);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener("hashchange", openLinkedAnswer);
    };
  }, []);

  return (
    <div className="faq-list" ref={listRef}>
      {items.map((item, index) => (
        <details
          id={item.id}
          key={item.id}
          onToggle={(event) => {
            if (event.currentTarget.open) track("faq_opened", { item: String(index + 1) });
          }}
        >
          <summary>
            <span>{item.q}</span>
            {indicator === "chevron" ? <ChevronDown className="faq-chevron" aria-hidden="true" /> : (
              <>
                <Plus className="faq-expand-icon" aria-hidden="true" />
                <Minus className="faq-collapse-icon" aria-hidden="true" />
              </>
            )}
          </summary>
          <p>{item.a}</p>
        </details>
      ))}
    </div>
  );
}
