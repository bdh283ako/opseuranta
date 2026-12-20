---
trigger: always_on
---

# Modern Web UI- ja responsiivisuusstandardit (Baseline-first)

1. **Baseline-first:** Suosi natiiveja web-standardeja (`dvh`, `@container`, `text-wrap`, `tabular-nums`, `<dialog>`, Popover API, CSS Grid, `overscroll-behavior`) ennen JS-kiertoteitä tai uusia npm-paketteja.
2. **Responsiivisuus (360 px → 768 px → 1280 px):**
   - Ei vaakaylivuotoa millään ruutukoolla; lisää `min-w-0` CSS Grid -kaaviokortteihin.
   - Älä käytä kiinteitä leveitä akselimarginaaleja (`YAxis`), jotka syövät puhelinruudun.
   - Täysi vaakavalikko vasta, kun kaikki linkit mahtuvat leikkaantumatta (`xl:flex`).
3. **Kosketus & iOS:**
   - Mobiilin kosketuskohteet vähintään `44×44 px` (`min-h-11`).
   - Syötekentille (`<input>`, `<select>`, `<textarea>`) vähintään `16px` mobiilissa (`text-base sm:text-sm` / `text-base sm:text-xs`), jotta iOS Safari ei pakkozoomaa.
   - Ei `text-[11px]`-kokoisia interaktiivisia kontrolleja.
4. **Taulukot:** Yli 4 sarakkeen taulukoille vaaditaan mobiilissa (`md:hidden`) oma korttinäkymä.
5. **Saavutettavuus & katselmointi:** Varmista jokaisessa UI-muutoksessa `:focus-visible`, `aria-current="page"`, `aria-live="polite"`, `aria-expanded`, `prefers-reduced-motion`, `viewport`-export ja `safe-area-inset`.
