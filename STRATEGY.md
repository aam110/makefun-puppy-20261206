# STRATEGY — Draw the Cutest Puppy

Slug: `u-aff-the-assassin-draw-the-cutest-puppy-7b1e50d8`
Pot: $2 winner-takes-all, FREE, deadline Mon 7 Dec 2026 03:35 WIB.
Judge: pairwise image judge (z-ai/glm-5.3-flash), 3 Swiss rounds + 4 house
images + playoff top 3. Criteria in order: cute at first glance > craft >
originality > fit. No dev-score screen (final = top 500 + unrated entries).
Hard gate: PNG ≤1 MiB, ≤1024×1024.

## Concept (one sentence)
A puppy's huge face fills the frame, looking straight at you from inside a
warm woven basket — big eyes, shiny nose, red bow, one paw on the rim.

## Field-gap read (sibling instance, 7 entries)
5/7 sibling entries use the SAME angle: puppy in a meadow / golden-hour
outdoor wide shot ("Sunny Meadow Puppy", "Golden-Hour Fluffy Cream Puppy",
"Golden puppy waving a paw on a spring lawn", "Sunlit Meadow Daisy Puppy",
"Floppy-Eared Puppy"). GAP: close-up face + warm INDOOR (basket + blanket).
No sibling entry uses indoor / basket / close-up.

## Leader to beat
The meadow/golden-hour cluster (5/7) + 4 fixed house images (unseen).
Our edge: face filling the frame = instant "aww" at first glance, not a
small puppy in a field. Eyes lock immediately; the indoor-basket scene is
the one angle the field does not have.

## Density (measured, PIL webp quality 80)
- v1 (flat fills): PNG 232,185 B, webp 58,612 B — too empty, redesign.
- v2 (fur + grain + weave + knit): PNG 474,256 B, webp 94,254 B.
- v3 (framed picture + denser fur + muzzle fur): PNG 546,430 B, webp 106,990 B.
- Final (window clouds + ear contrast): PNG 550,908 B, webp 108,320 B.
- Verdict: above the 100 KB "too empty" floor, below the 150 KB poster
  target. The 150 KB target was calibrated for posters (people/buildings/
  sky, winners 173–366 KB); a puppy close-up has large smooth fur areas
  by design, and every quadrant now carries structured texture (wood
  grain, framed portrait, sunny window + clouds, fur, wicker weave, knit
  blanket). 108 KB = 3.6x the VELMORA failure (29.7 KB). Further density
  chasing would clutter the face — the actual scoring surface — for a
  proxy metric. Ship it.

## Verification
- Determinism: two runs from CWD=/ byte-identical (cmp clean), re-checked
  after every edit.
- PNG 1024×1024 RGB, 550,908 B (<1 MiB).
- Benign: node:fs, node:path, node:zlib only; no rmSync/exec/fetch/network/
  random/Date (grep clean — the only match is a comment).
- Own PNG encoder, adaptive per-row filter, zlib level 9.
- Render viewed by the builder: face reads as a puppy in <2 seconds;
  eyes/nose/blush/bow all legible; basket + blanket + paw read clearly.
