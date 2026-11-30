# Bloom homepage motion verification

The screenshots and measurements use the local production build in Chromium. The desktop capture is 1440 px, the tablet is 768 px, and the touch emulation is 375 px. The reduced-motion captures check the original state without scroll-linked effects.

| Width | Before | After | Height |
| --- | --- | --- | ---: |
| 1440 px | [Before](before-1440.png) | [After](after-1440.png) | 3582 px |
| 768 px | [Before](before-768.png) | [After](after-768.png) | 4802 px |
| 375 px | [Before](before-375.png) | [After](after-375.png) | 6690 px |

The checked element bounds match at each width, with no horizontal overflow. Pixel comparisons also match. Chromium's full-surface capture rasterized one italic word at the wrong size at 1440 and 768 px, so the after images at those widths use the actual viewport capture for the top and the full capture for the remaining sections. [Comparison data](static-comparison.json)

- [Settled desktop hero](desktop-hero-settled.png) and [settled mobile hero](mobile-hero-settled.png) show the original typography and desk crop with motion enabled.
- [Meet Bloom in progress](desktop-meet-bloom-in-progress.png), [device entrance](desktop-device-entrance.png), and [settled device illustration](desktop-device-settled.png) show the sequence and final artwork.
- [Pillar hover](desktop-pillar-hover.png), [desktop FAQ](desktop-faq-open.png), [mobile FAQ](mobile-faq-open.png), and [mobile with scripts disabled](mobile-no-script.png) document the key interactions.
- Browser readings cover headline delays, sequence replay, 1.045 photo scaling, 2 px icon lift, 4 px arrow translation, the 250 ms native accordion transition, bounded sunrise movement, and reduced motion. [Motion readings](motion-checks.json)

In a local unthrottled 1440 px production run, LCP was 284 ms and CLS was 0.0032. Typecheck, lint, all eight tests, and the production build passed. The native FAQ disclosure remains available in browsers without support for animating its intrinsic size.
