# JUDGMENT — Senja GP (best-racing-game-20261202-2000)

Judge simulation before submit, 3 Des 2026 ~04:40 WIB. Criteria: RULES.txt
(pairwise AI judge on screenshots + source outline) and the proven top-entry
pattern from heist/stealth (density, rich side panel, narrative/character,
atmosphere, cover shows gameplay). Board at build time was hidden/empty
(0 entries visible); at judgment time 2,512 submissions, sources withheld,
so no top entry could be read — pattern applied from the heist/stealth study,
not from this board's entries.

## Verdict: LOLOS, submit as-is

The entry satisfies all five patterns at a good level and every RULES.txt
deliverable requirement. No iteration: the concrete weaknesses below have no
single testable fix with a proven gain; the only candidate (denser off-track
scenery) is a multi-file render rework + full screenshot re-verification with
regression risk on an already verified entry, for a speculative pairwise gain.

## Per criterion

1. **Density — ADEQUATE, weakest point.** Shot 1 (race) and shot 2 (start)
   read as a real race: HUD, cars, kerbs, buildings, trees, grandstand dots.
   But off-track areas are large flat dark-green fields with a few repeated
   rectangles/circles. A top entry's frame is full of readable detail; ours
   has empty quadrants, worst in shot 3 where the top half is mostly empty
   grass. Concrete, not fixed: see verdict.
2. **Rich side panel — STRONG.** 280px live panel on every shot: circuit name
   + description, live standings P1-P6 with car, gap in metres, lap and live
   states (Leader, DRIFTING, OFF TRACK, FINISHED, WINNER), race notes
   (boost pads, grass, handbrake, points rules), controls legend, minimap
   with live dots. This is the heist-v2 pattern that jumped rank 3999 -> 640.
3. **Narrative / character — STRONG.** Named world (Pelabuhan Senja harbour
   town), 3 named circuits (Pelabuhan Loop, Pasar Senja Street, Tanjung
   Hairpin), 3 named cars (Kancil R-1, Elang GT, Banteng V8), 6 named drivers
   (Rara Kilat, Bimo Tanjung, Sinta Laras, Dewi Ombak, Agus Pelita, Arya).
   Original names, no commercial copy.
4. **Atmosphere — GOOD.** Night harbour, dusk navy/teal palette, headlight
   cones, orange accent, chequered start line, red/white kerbs. Specific and
   consistent across all 4 shots. Weaker than a top entry's palette only in
   that the grass green is flat and dark; the road and HUD carry the look.
5. **Cover shows gameplay — YES.** Shot 1 is live racing (LAP 2/3, P5/6,
   257 km/h, 4 PTS, minimap, standings). No title screen wastes a slot;
   shot 2 is the countdown start, shot 3 drift with skid marks, shot 4 the
   full results screen (P4, 28 PTS, 8 overtakes, best lap, RACE AGAIN).

## RULES.txt deliverable check (verified, not assumed)

- Track recognisable from one screenshot: yes, Pelabuhan Loop shape in the
  minimap + kerbs + "Pasar Senja" / "Tikungan J..." labels on track.
- Car on track, lap counter, speed readout, finish line that means
  something: yes on all 4 shots (LAP 2/3, 257 km/h, chequered line in
  shot 2, results screen in shot 4).
- main.ts regenerates dossier.json deterministically: re-ran
  `MAKEFUN_OUTPUT_DIR=/tmp/racing-out node main.ts`, dossier.json sha256
  915481176a1dcc0a78ad805d5fbd45a78208c66e43e2451ed8c109bdeccb8924,
  identical to the builder's reported 91548117... Dossier.json is a
  GENERATED output (written to /output at grade time), not a repo file,
  and must NOT be committed.
- Screenshots are real renders of the game's own code (shots.json maps each
  to a ?shot= URL), 4 files, each under 256 KiB, sha256 verified:
  1-race 83a94528..., 2-start bb58a2b9..., 3-drift 6103640d...,
  4-finish a42fad4f...

## Weaknesses NOT fixed (deliberate)

- Off-track emptiness (see 1). One testable hypothesis would be "add
  harbour props (containers, cranes, boats, market stalls) to fill the
  grass", but it touches render.js + track.js scenery + all 4 screenshots
  + playthrough re-verification, and the pairwise gain is unmeasurable
  before submit. Not a single-hypothesis iteration; skipped.
- Shot 3 shows two rivals OFF TRACK, which reads as AI error rather than
  racing. Cosmetic; the drift + DRIFTING state still read clearly.
- Lap times ~13.5 s feel arcade-fast; consistent with the points/timing
  systems and the 3-lap structure, not a judging defect.
