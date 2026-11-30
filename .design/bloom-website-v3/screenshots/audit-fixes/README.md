# Homepage audit fixes

## Comparisons

- [Reference, before, and after · entire desktop page](comparison-full-desktop.png)
- [Header, hero, problem, and Meet Bloom](comparison-01-hero-to-solution.png)
- [Pillars, blocking, families, devices, and pricing](comparison-02-pillars-to-pricing.png)
- [Privacy, FAQ, sunrise, and footer](comparison-03-privacy-to-footer.png)
- Full page at [1440](1440.png), [1280](1280.png), [1024](1024.png), [768](768.png), and [375 px](375.png).

## Browser checks

| Check | Result |
| --- | --- |
| Desktop height | 3,582 px at 1440 px with four closed FAQ questions, down from 4,096 px before the fixes |
| Responsive rendering | Images loaded at all five widths. No document-level horizontal overflow or visible controls under 44 × 44 px across the checked widths. |
| Mobile menu | Enter opens it. Tab reaches all seven links, Shift+Tab returns to the trigger, and Escape closes it and restores focus. |
| Homepage FAQ | Space expands an answer. The complete focus ring fits inside the summary. |
| Pillar links | All four answers opened and received focus below the fixed header, including fresh fragment loads. Back returned to the homepage. |
| CTAs | Hero and closing Get Bloom links reached the top of Downloads. The pricing and closing updates links exposed the signup section below the fixed header. |
| Photo contrast | Across sampled widths, the lowest sampled ratios were 6.42:1 on pillar content, 5.41:1 in the sunrise CTA, and 10.32:1 on footer attribution. |
| Local performance | LCP 444 ms and CLS 0.003 at 1440 px on an unthrottled production build. Field INP has a 200 ms target and awaits interaction data. |

[Viewport readings](viewport-checks.json) · [Menu and keyboard observations](review-observations.json) · [CTA and pillar clicks](link-clicks.json) · [Direct FAQ loads](faq-direct-loads.json) · [Contrast samples](photo-contrast-samples.json) · [Performance reading](performance-checks.json) · [Artwork exports and prompts](artwork.md)

Website typecheck, lint, all eight unit tests, and the production build passed. The footer keeps the legal draft labels pending approval. The reference’s social and vision links still need approved public destinations.
