# Purposes, plan 1: the purpose control and Scrambles — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A reader can pick "Scrambles" from a purpose control beside Filter; the panel becomes a flat, grade-ordered list for the region with a grade range, the map pins every match, a chip on the map says a purpose is on, and the address carries it.

**Architecture:** A purpose is read from the page address (`?for=`), exactly as the area is today. Pure functions in `app/src/lib/data/` decide what matches and in what order; `+page.svelte` feeds their result through the same `shown` / `pins` / `trailIds` paths filtering already uses, and swaps the area list for a flat list while a purpose is on. Multi-day hikes and Explore are later plans; this one builds the frame they plug into and ships one purpose end to end.

**Tech Stack:** SvelteKit, Svelte 5 runes, TypeScript, MapLibre (untouched here), Vitest + Testing Library, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md` (read "How it behaves" and "What would make this a failure" before any task).

## Global Constraints

- No server, no new dependency. Everything works offline from files the app already ships.
- The open map with everything is the default and is unchanged when no purpose is on.
- A purpose is never remembered between visits: no localStorage, no store that outlives the page address.
- While a purpose is on it must be plain on screen, including on a phone with the panel folded, and one tap must leave it.
- A purpose hides nothing safety-related: position, the emergency sheet, Navigate here, notes.
- A purpose that shows nothing says so; it never shows a blank list or a silently empty map.
- Search ignores the purpose. Picking a route the purpose would hide turns the purpose off.
- The existing Filter (done / to do, mapped / unmapped) applies on top of a purpose.
- Only the guide's own grades are scramble grades. OSM's SAC rating (`entry.difficulty`) never makes a route a scramble.
- Website and phone behave identically.
- Commit messages follow the repo's style (plain sentences, e.g. `feat: ...`). Never add a Co-Authored-By trailer.
- Run unit tests from `app/` with `npx vitest run <file>`; types with `npm run check`; e2e with `npx playwright test <file> --workers=2` (default parallelism flakes locally).
- Appearance follows the mockup the user approves in Task 1. Until then, components reuse `FilterControl.svelte`'s look (underlined text control, `#6b6258`).

## Review Focus

1. **Grades that are ranges** ("1/2", "3-4", "4/5", "2/3", "1-2" all occur): a route graded "3-4" must appear for a range of 4 only and for 3 only. Pinned in Task 2 and Task 3.
2. **Grades that are not a scramble number** ("B", "0", and the prose-inferred "No"): never a scramble, never a crash. Pinned in Task 2.
3. **A hand-edited or stale address** (`?for=nonsense`, `?grades=9-1`, `?grades=abc`, `?for=scrambles` with no grades): falls back to Everything or the full 1–5 range, never an error or an empty list. Pinned in Task 3.
4. **A purpose with nothing to show** (the Hex River has no graded guide routes; an area with none in range): the panel says so and offers the way out. Pinned in Task 6 and Task 8.
5. **A route picked by search that the purpose excludes** (an OSM trail while Scrambles is on): the purpose turns off and the route's preview opens over a map that shows it. Pinned in Task 7 and Task 8.

---

### Task 1: Mockups for the user's approval

The user settles visual questions from mockups. This task produces them and stops for an answer. Tasks 2 and 3 are pure logic and may proceed in parallel; Tasks 4 onward wait for the approval.

**Files:**
- Create: `.superpowers/brainstorm/purposes/index.html` (git-ignored; one self-contained page)

- [ ] **Step 1: Screenshot the real app as backdrops.** With `npm run dev` running in `app/`, use Playwright to capture the home page for Cape Town at 1440x900 and 390x844, light and dark, panel open, and at 390x844 with the sheet folded. Save beside `index.html`.

- [ ] **Step 2: Build `index.html`.** Over those backdrops, show, each at both sizes:
  - the panel header with the purpose control beside Filter, reading "Everything";
  - the open picker ("What are you here for?") with Everything and Scrambles, each with its one-line description and count, plus the greyed "none here yet; N in <region>" form;
  - Scrambles on: the control reading "Scrambles", the grade range (five toggles, 1 to 5), the "A step up" preset, the flat list with grade and stars leading each row, and the chip "Scrambles ×" on the map under the toolbar;
  - the same with an area entered (area name, back link, narrowed list);
  - the phone with the sheet folded, showing the chip alone carrying the state;
  - the empty state.
  Give two alternatives where a real choice exists: (A) control as underlined text beside Filter, (B) control as a pill; and chip placement under the toolbar's left versus centred. Use the copy in Task 4 and Task 6 verbatim.

- [ ] **Step 3: Show the user and stop.** Give them the page and ask which alternatives they want and what to change. Record the answer in the spec under "Picking a purpose" as a dated line, commit that, and only then start Task 4.

```bash
git add docs/superpowers/specs/2026-12-16-purposes-and-multi-day-design.md
git commit -m "docs: the purpose control's look, as the user chose it from mockups"
```

---

### Task 2: A scramble grade as a number range

**Files:**
- Modify: `app/src/lib/data/grade.ts`
- Test: `app/src/lib/data/grade.test.ts` (exists; add a `describe`)

**Interfaces:**
- Consumes: `summariseGrade(grade: string | null): GradeSummary` (same file).
- Produces: `export interface GradeRange { lo: number; hi: number }` and `export function scrambleRange(grade: string | null): GradeRange | null`.

- [ ] **Step 1: Write the failing tests**

```ts
describe('scrambleRange', () => {
  it.each([
    ['3 ***', { lo: 3, hi: 3 }],
    ['1', { lo: 1, hi: 1 }],
    ['1/2 ***', { lo: 1, hi: 2 }],
    ['3-4', { lo: 3, hi: 4 }],
    ['4/5', { lo: 4, hi: 5 }],
    ["5* Not recommended. Sustained & severe bundu-bashing.", { lo: 5, hi: 5 }],
    ['4 **** mostly easy going but exposed in places', { lo: 4, hi: 4 }]
  ])('%s', (grade, want) => expect(scrambleRange(grade)).toEqual(want));

  it.each([[null], [''], ['B'], ['No scrambling'], ['0'], ['6'], ['Moderate'], ['2/7']])(
    '%s is not a scramble grade',
    (grade) => expect(scrambleRange(grade)).toBeNull()
  );

  it('orders a range written high to low', () => expect(scrambleRange('4/3')).toEqual({ lo: 3, hi: 4 }));
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/data/grade.test.ts`. Expected: FAIL, `scrambleRange` is not exported.

- [ ] **Step 3: Implement `scrambleRange`** from `summariseGrade(grade).level`: one integer, or two joined by `/` or `-`; every number must be 1 to 5 or the result is null.

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat: a guide grade reads as a scramble range, 1 to 5"`

---

### Task 3: Purposes as data, and their address

**Files:**
- Create: `app/src/lib/data/purposes.ts`
- Test: `app/src/lib/data/purposes.test.ts`

**Interfaces:**
- Consumes: `scrambleRange`, `GradeRange` (Task 2); `RouteIndexEntry` from `./types`.
- Produces:

```ts
export type PurposeId = 'scrambles';            // later plans add 'multi-day' | 'explore'
export interface PurposeDef { id: PurposeId; label: string; blurb: string }
export const PURPOSES: PurposeDef[];            // [{ id: 'scrambles', label: 'Scrambles', blurb: 'Graded routes, by how hard you want' }]
export const EVERYTHING = { label: 'Everything', blurb: 'The whole map' };
export const FULL_RANGE: GradeRange;            // { lo: 1, hi: 5 }

export interface PurposeState { id: PurposeId | null; grades: GradeRange }
export function purposeFromUrl(url: URL): PurposeState;
export function homeHref(base: string, at: { area: string | null; purpose: PurposeState }): string;

export function isScramble(e: Pick<RouteIndexEntry, 'grade' | 'source'>, grades: GradeRange): boolean;
export function purposeRows(entries: RouteIndexEntry[], p: PurposeState): RouteIndexEntry[];
export function purposeCount(entries: RouteIndexEntry[], id: PurposeId): number;
export function toggleGrade(range: GradeRange, g: number): GradeRange;
export function stepUp(done: RouteIndexEntry[]): GradeRange | null;
```

- [ ] **Step 1: Write the failing tests.** Fixtures: a helper `r(id, grade, source = 'mountain-meanders', title = id)` returning a `RouteIndexEntry` (spread a full fixture from `area-fixtures.test-helpers.ts` if one fits, else cast).

```ts
describe('the address', () => {
  const at = (q: string) => purposeFromUrl(new URL(`https://x.test/${q}`));
  it('reads no purpose as Everything with the full range', () =>
    expect(at('')).toEqual({ id: null, grades: { lo: 1, hi: 5 } }));
  it('reads a purpose and its grades', () =>
    expect(at('?for=scrambles&grades=2-4')).toEqual({ id: 'scrambles', grades: { lo: 2, hi: 4 } }));
  it('reads a single grade', () =>
    expect(at('?for=scrambles&grades=3').grades).toEqual({ lo: 3, hi: 3 }));
  it.each(['?for=nonsense', '?for=', '?for=SCRAMBLES'])('%s is Everything', (q) => expect(at(q).id).toBeNull());
  it.each(['?for=scrambles', '?for=scrambles&grades=abc', '?for=scrambles&grades=9-1', '?for=scrambles&grades=0-3', '?for=scrambles&grades=4-2'])(
    '%s falls back to the full range', (q) => expect(at(q)).toEqual({ id: 'scrambles', grades: { lo: 1, hi: 5 } }));

  it('writes only what is not the default, area first', () => {
    const none = { id: null, grades: FULL_RANGE };
    expect(homeHref('', { area: null, purpose: none })).toBe('/');
    expect(homeHref('/KaapSpoor', { area: 'table-mountain--lions-head', purpose: none })).toBe('/KaapSpoor/?area=table-mountain--lions-head');
    expect(homeHref('', { area: null, purpose: { id: 'scrambles', grades: FULL_RANGE } })).toBe('/?for=scrambles');
    expect(homeHref('', { area: 'table-mountain--lions-head', purpose: { id: 'scrambles', grades: { lo: 2, hi: 4 } } }))
      .toBe('/?area=table-mountain--lions-head&for=scrambles&grades=2-4');
    expect(homeHref('', { area: null, purpose: { id: 'scrambles', grades: { lo: 3, hi: 3 } } })).toBe('/?for=scrambles&grades=3');
  });
  it('round-trips', () => {
    const p = { id: 'scrambles' as const, grades: { lo: 2, hi: 3 } };
    expect(purposeFromUrl(new URL('https://x.test' + homeHref('', { area: null, purpose: p })))).toEqual(p);
  });
});

describe('scrambles', () => {
  it('counts a ranged grade when the ranges overlap', () => {
    expect(isScramble(r('a', '3-4'), { lo: 4, hi: 4 })).toBe(true);
    expect(isScramble(r('a', '3-4'), { lo: 3, hi: 3 })).toBe(true);
    expect(isScramble(r('a', '3-4'), { lo: 1, hi: 2 })).toBe(false);
    expect(isScramble(r('a', '3-4'), { lo: 5, hi: 5 })).toBe(false);
  });
  it('never counts a route with no scramble grade, whatever OSM says of it', () => {
    expect(isScramble({ ...r('a', null, 'openstreetmap'), difficulty: 'Demanding alpine hiking (SAC T5)' }, FULL_RANGE)).toBe(false);
    expect(isScramble(r('a', 'B'), FULL_RANGE)).toBe(false);
  });
  it('lists easiest first, a range by its low end then its high end, then by title', () => {
    const rows = purposeRows(
      [r('d', '3'), r('c', '1/2', undefined, 'Zebra'), r('b', '1', undefined, 'Yak'), r('a', '1', undefined, 'Ant'), r('x', null)],
      { id: 'scrambles', grades: FULL_RANGE });
    expect(rows.map((e) => e.id)).toEqual(['a', 'b', 'c', 'd']);
  });
  it('with no purpose, returns the entries as they came', () => {
    const es = [r('b', '3'), r('a', null)];
    expect(purposeRows(es, { id: null, grades: FULL_RANGE })).toBe(es);
  });
  it('counts over the full range', () =>
    expect(purposeCount([r('a', '1'), r('b', null), r('c', '4/5')], 'scrambles')).toBe(2));
});

describe('toggleGrade', () => {
  it('a grade outside the range stretches it', () => {
    expect(toggleGrade({ lo: 2, hi: 3 }, 5)).toEqual({ lo: 2, hi: 5 });
    expect(toggleGrade({ lo: 3, hi: 4 }, 1)).toEqual({ lo: 1, hi: 4 });
  });
  it('an end grade pulls that end in', () => {
    expect(toggleGrade({ lo: 2, hi: 4 }, 2)).toEqual({ lo: 3, hi: 4 });
    expect(toggleGrade({ lo: 2, hi: 4 }, 4)).toEqual({ lo: 2, hi: 3 });
  });
  it('a grade inside the range becomes the whole range', () =>
    expect(toggleGrade({ lo: 1, hi: 5 }, 3)).toEqual({ lo: 3, hi: 3 }));
  it('the only grade left cannot be turned off', () =>
    expect(toggleGrade({ lo: 3, hi: 3 }, 3)).toEqual({ lo: 3, hi: 3 }));
});

describe('stepUp', () => {
  it('is one grade above the hardest route done', () =>
    expect(stepUp([r('a', '2'), r('b', '3-4'), r('c', null)])).toEqual({ lo: 5, hi: 5 }));
  it('is nothing with nothing graded done, or when the hardest is already 5', () => {
    expect(stepUp([])).toBeNull();
    expect(stepUp([r('a', null)])).toBeNull();
    expect(stepUp([r('a', '5')])).toBeNull();
  });
});
```

- [ ] **Step 2: Run** `npx vitest run src/lib/data/purposes.test.ts`. Expected: FAIL, module not found.

- [ ] **Step 3: Implement `purposes.ts`** to the Interfaces block. `homeHref` builds the query with `URLSearchParams` in the order `area`, `for`, `grades`, omitting `grades` when it equals `FULL_RANGE` and writing a one-grade range as a single number. The "hardest" in `stepUp` is the highest `hi` among the done routes that have a scramble range.

- [ ] **Step 4: Run** the same command. Expected: PASS. Then `npm run check`: 0 errors.

- [ ] **Step 5: Commit** `git commit -m "feat: purposes as data: Scrambles, its grade range and its address"`

---

### Task 4: The purpose control

**Files:**
- Create: `app/src/lib/components/PurposeControl.svelte`
- Test: `app/src/lib/components/PurposeControl.svelte.test.ts`

**Interfaces:**
- Consumes: `PURPOSES`, `EVERYTHING`, `PurposeId` (Task 3).
- Produces: a component with props

```ts
{
  value: PurposeId | null;
  /** Count of matches in the open region, per purpose. */
  counts: Record<PurposeId, number>;
  /** For a purpose with none here: the nearest other region that has some. */
  elsewhere: Partial<Record<PurposeId, { regionId: string; regionName: string; count: number }>>;
  regionName: string;
  onchoose: (id: PurposeId | null) => void;
  onregion: (regionId: string, id: PurposeId) => void;
}
```

Behaviour and exact copy:
- Closed: one button, `aria-expanded`, text `Everything` or the purpose's label.
- Open: heading `What are you here for?`, then a list of buttons (`role="menuitemradio"`, `aria-checked` on the chosen one): `Everything` / `The whole map`; then each purpose as label, blurb and count.
- A purpose whose count is 0: `aria-disabled="true"`, greyed, text `<Label> - none in <regionName> yet`, and when `elsewhere[id]` exists a button `<count> in <regionName>` that calls `onregion`. With no `elsewhere` entry it is plain text only.
- Choosing a row calls `onchoose` and closes. Escape closes. Clicking the open control closes.

- [ ] **Step 1: Write the failing tests** (Testing Library, as `FilterControl.svelte.test.ts` does):
  - closed it shows "Everything" and no list; with `value: 'scrambles'` it shows "Scrambles";
  - opening shows the heading, "The whole map", "Graded routes, by how hard you want" and the count `97` for `counts: { scrambles: 97 }`;
  - clicking "Scrambles" calls `onchoose('scrambles')` once and closes the list; clicking "Everything" calls `onchoose(null)`;
  - with `counts: { scrambles: 0 }`, `regionName: 'Hex River'`, `elsewhere: { scrambles: { regionId: 'cape-town', regionName: 'Cape Town', count: 97 } }`: the text "Scrambles - none in Hex River yet" is present, clicking it does not call `onchoose`, and the button "97 in Cape Town" calls `onregion('cape-town', 'scrambles')`;
  - with a zero count and no `elsewhere`, there is no region button;
  - Escape closes the open list.

- [ ] **Step 2: Run** `npx vitest run src/lib/components/PurposeControl.svelte.test.ts`. Expected: FAIL, component not found.

- [ ] **Step 3: Implement the component** in the look approved in Task 1. Touch targets at least 44 px under `(pointer: coarse)`.

- [ ] **Step 4: Run** the same command. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat: a purpose control: Everything, or what you came for"`

---

### Task 5: The grade range and the chip

**Files:**
- Create: `app/src/lib/components/GradeRangeControl.svelte`, `app/src/lib/components/PurposeChip.svelte`
- Test: `app/src/lib/components/GradeRangeControl.svelte.test.ts`, `app/src/lib/components/PurposeChip.test.ts`

**Interfaces:**
- Consumes: `GradeRange`, `toggleGrade` (Tasks 2, 3).
- Produces:
  - `GradeRangeControl` props `{ value: GradeRange; stepUp: GradeRange | null; onchange: (r: GradeRange) => void }`. A group labelled `Grade` of five buttons `1`..`5`, `aria-pressed` true inside the range; clicking one calls `onchange(toggleGrade(value, n))`. When `stepUp` is non-null and differs from `value`, a button `A step up` calls `onchange(stepUp)`; otherwise it is absent.
  - `PurposeChip` props `{ label: string; onclear: () => void }`. Renders `<label>` and a button with `aria-label="Leave <label>, show everything"` and visible text `×`.

- [ ] **Step 1: Write the failing tests:**
  - range `{ lo: 2, hi: 4 }`: buttons 2, 3, 4 are pressed and 1, 5 are not;
  - clicking `5` calls `onchange({ lo: 2, hi: 5 })`; clicking `3` calls `onchange({ lo: 3, hi: 3 })`;
  - `stepUp: { lo: 4, hi: 4 }` shows "A step up" and clicking it calls `onchange({ lo: 4, hi: 4 })`; `stepUp: null` shows none; `stepUp` equal to `value` shows none;
  - the chip shows its label, and its button, found by the accessible name "Leave Scrambles, show everything", calls `onclear`.

- [ ] **Step 2: Run** both test files. Expected: FAIL, components not found.

- [ ] **Step 3: Implement both** in the approved look. The chip is absolutely positioned by its parent, not by itself.

- [ ] **Step 4: Run** both. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat: a grade range for scrambles, and a chip that says a purpose is on"`

---

### Task 6: The flat list under a purpose

**Files:**
- Create: `app/src/lib/components/PurposeList.svelte`
- Modify: `app/src/lib/components/RouteRow.svelte` (one optional prop)
- Test: `app/src/lib/components/PurposeList.test.ts`, `app/src/lib/components/RouteRow.test.ts` (exists)

**Interfaces:**
- Consumes: `RouteIndexEntry`; `summariseGrade` (existing); `AreaDef` from `../data/area-map`.
- Produces:
  - `RouteRow` gains `lead?: 'grade'`. With it, the row starts with the grade level and stars from `summariseGrade(route.grade)` (e.g. `3 ***`) in a fixed-width leading cell, and the trailing grade cell is not rendered. Without it the row is unchanged.
  - `PurposeList` props `{ label: string; rows: RouteIndexEntry[]; doneIds: Set<string>; area: AreaDef | null; regionName: string; onback: () => void; onclear: () => void }`.

Behaviour and exact copy:
- Heading: `<label> in <area.name>` when `area` is set, else `<label> in <regionName>`, followed by the count as `· N`.
- With `area` set, a back button above the heading: `← All of <regionName>`, calling `onback`.
- Rows: `RouteRow` with `lead="grade"`, keyed by id.
- No rows, with an area: `No scrambles at this grade in <area.name>.` and the same back button.
- No rows, no area: `No scrambles at this grade in <regionName>.` and a button `Show everything` calling `onclear`.

- [ ] **Step 1: Write the failing tests:**
  - `RouteRow` with `lead: 'grade'` and grade `'3 *** Mainly Grade 2 with a few Grade 3 moves'` shows `3 ***` once and none of the prose; without `lead` the existing assertions still hold;
  - `PurposeList` with three rows and no area: heading "Scrambles in Cape Town · 3", three `route-link` rows in the order given;
  - with an area named "Lion's Head": heading "Scrambles in Lion's Head · 3", and "← All of Cape Town" calls `onback`;
  - no rows, no area: "No scrambles at this grade in Cape Town." and "Show everything" calls `onclear`;
  - no rows, with an area: "No scrambles at this grade in Lion's Head." and the back button, and no "Show everything".

- [ ] **Step 2: Run** both test files. Expected: FAIL.

- [ ] **Step 3: Implement.**

- [ ] **Step 4: Run** both. Expected: PASS.

- [ ] **Step 5: Commit** `git commit -m "feat: under a purpose the panel is one list for the region, or for the area entered"`

---

### Task 7: Wire the purpose into the home page

**Files:**
- Modify: `app/src/routes/+page.svelte`
- Modify: `app/src/lib/components/MapToolbar.svelte` (the search pick, around lines 99-125)
- Modify: `app/src/lib/data/area-map.ts` (one argument to `offeredArea`)
- Test: `app/src/lib/data/area-map.test.ts` (exists), `app/src/lib/components/MapToolbar.test.ts` (exists)

**Interfaces:**
- Consumes: everything Tasks 2 to 6 produce; existing `areaFromUrl`, `entriesInRegion`, `REGIONS`, `currentRegion`, `doneRouteIds`, `pinEntries`, `trailRouteIds`, `isFiltering`.
- Produces: no new exports beyond a store, `export const purposeState: Readable<PurposeState>` in a new `app/src/lib/map/purpose-state.ts` with `setPurposeState(p: PurposeState): void`, so `MapToolbar` can read the purpose without props (the pattern `area-state.ts` uses).

What changes in `+page.svelte`:

1. **Read.** In the existing browser-only effect that reads the area from `page.url`, also `setPurposeState(purposeFromUrl(page.url))`. `let purpose = $derived($purposeState)`.
2. **Write.** One function replaces the three `goto(areaHref(...))` calls: `go(at: { area: string | null; purpose: PurposeState }, opts)` calling `goto(homeHref(base, at), ...)`. `enter`, `leaveTo` and the region-change effect keep the current purpose. Choosing or clearing a purpose, and changing grades, push with `noScroll` and `keepFocus`; a grade change uses `replaceState: true` so Back leaves the purpose in one step, not once per toggle.
3. **What matches.** `let purposeShown = $derived(purposeRows(shown, purpose))`. `pins`, `trailIds` and `faintIds` take `purposeShown` in place of `shown`. `filtering` becomes `isFiltering(opts) || purpose.id !== null`, so a purpose pins every match as a filter does. `pathVocabulary` and `openingEntries` stay on `regional`.
4. **Panel.** In the `{:else}` branch, `PurposeControl` sits on one line with `FilterControl`. With `purpose.id === 'scrambles'`: `GradeRangeControl` below them, then `PurposeList` with `rows = insideArea ? routesInArea(purposeShown, insideArea.id) : purposeShown`, in place of the whole `{#if level.kind === ...}` block. The "offered area" row is not shown under a purpose (pass `filtering` as it now stands to `offeredArea`, which already returns null when filtering; add the test).
5. **Chip.** `PurposeChip` renders inside `.map-pane` after `MapToolbar` whenever `purpose.id !== null`, including while a route is selected and while the sheet is folded.
6. **Counts.** `counts.scrambles = purposeCount(regional, 'scrambles')`. `elsewhere.scrambles` is the other region with the highest `purposeCount(entriesInRegion(data.entries, region), 'scrambles')`, absent when every other region has none. `onregion` switches region the way the toolbar's region chip does, keeping the purpose.
7. **Step up.** `stepUp(regional.filter((e) => doneIds.has(e.id)))`.
8. **Folded sheet.** `sheetLabel` reads `Scrambles · N` while the purpose is on.

What changes in `MapToolbar.svelte`: a route pick clears the purpose when `purposeRows([entry], purpose).length === 0`, by navigating with `homeHref` and a purpose of `{ id: null, grades: FULL_RANGE }`; an area pick, a place pick and a region pick keep it. Its `areaHref` calls become `homeHref` with the purpose it decided on.

- [ ] **Step 1: Write the failing unit tests.**
  - `area-map.test.ts`: `offeredArea` returns null when `filtering` is true with every other argument set to offer an area (add only if not already covered).
  - `MapToolbar.test.ts`: with `purposeState` set to scrambles and a search pick of a route entry graded `null`, `goto` is called with a URL without `for=`; with a pick of a route graded `'3 ***'`, the URL keeps `for=scrambles`.

- [ ] **Step 2: Run** `npx vitest run src/lib/data/area-map.test.ts src/lib/components/MapToolbar.test.ts`. Expected: the new cases FAIL.

- [ ] **Step 3: Implement** `purpose-state.ts`, the `+page.svelte` changes 1 to 8 and the `MapToolbar` change.

- [ ] **Step 4: Run** `npx vitest run` (whole suite) and `npm run check`. Expected: all pass, 0 errors.

- [ ] **Step 5: Look at it.** `npm run dev`, open `/?for=scrambles&grades=3-4` in a visible browser tab, and confirm against the approved mockup at 1440x900 and 390x844, light and dark. Fix what differs.

- [ ] **Step 6: Commit** `git commit -m "feat: pick Scrambles and the map and list show graded routes at your level"`

---

### Task 8: End to end

**Files:**
- Create: `app/e2e/purposes.spec.ts`

**Interfaces:**
- Consumes: the running app. Follow `e2e/search.spec.ts` and `e2e/areas.spec.ts` for setup, the "map is settled" helper, and how a hike is logged to mark a route done.

- [ ] **Step 1: Write the tests** (each starts from `/` unless it says otherwise):
  1. *Everything is the default.* No chip; the control reads "Everything"; the area list is present.
  2. *Picking Scrambles.* Open the control, pick Scrambles: the address has `for=scrambles`; the chip "Scrambles" is visible; the panel heading starts "Scrambles in Cape Town"; the first row's leading grade is `1`; the "Hiking areas" heading is gone; at least one route pin is on the map at the opening zoom.
  3. *The grade range narrows.* Click `4`, then `5`: the address has `grades=4-5`; every row's leading grade begins with 4 or 5 (a ranged "3-4" or "4/5" row may be present and must begin with 3 or 4); the count in the heading equals the number of rows.
  4. *Back leaves in one step.* After test 3's clicks, one `page.goBack()` returns to no `for=` and the area list.
  5. *The chip leaves.* Click the chip's button: no `for=` in the address, area list back, chip gone.
  6. *It is not remembered.* With Scrambles on, `page.goto('/')`: Everything.
  7. *An area narrows it.* `/?area=table-mountain--lions-head&for=scrambles`: heading "Scrambles in Lion's Head", every row is a Lion's Head route, "← All of Cape Town" returns to `/?for=scrambles`.
  8. *A hand-edited address.* `/?for=nonsense` shows Everything with no error; `/?for=scrambles&grades=9-1` shows Scrambles with all five grades pressed.
  9. *Nothing to show says so.* Switch to the Hex River: the picker shows "Scrambles - none in Hex River yet" and "N in Cape Town"; clicking the latter lands in Cape Town with Scrambles on. (If the Hex has graded routes by the time this runs, assert the count instead and cover the empty case with `/?area=<an area with none>&for=scrambles&grades=5`.)
  10. *Search wins over the purpose.* With Scrambles on, search for an OSM-only trail ("Pipe Track"), pick it: the chip is gone, the address has no `for=`, the route preview is open.
  11. *A step up.* Log a past hike on a grade-2 route (as `areas.spec.ts` does), reload with `?for=scrambles`: "A step up" is visible and clicking it leaves only `3` pressed.
  12. *Phone, folded.* At 390x844 with the sheet folded and `?for=scrambles`: the chip is visible and tappable, and the folded bar reads "Scrambles ·".
  13. *Filter still applies.* With Scrambles on, set Filter to "Done" with nothing logged: the panel reads "No scrambles at this grade in Cape Town."

- [ ] **Step 2: Run** `npx playwright test e2e/purposes.spec.ts --workers=2`. Expected: all pass. If one fails, fix the app, not the test, unless the test asserted something this plan does not promise.

- [ ] **Step 3: Run the whole suite** `npx playwright test --workers=2` and `npx playwright test --config=playwright.subpath.config.ts --workers=2`. Expected: pass, apart from the known local flakes named in the project notes (map.spec "deselecting clears the line", areas.spec "a done route keeps its done styling", areas.spec "back link" camera test).

- [ ] **Step 4: Commit** `git commit -m "test: purposes end to end: picking, narrowing, leaving, and what search and Back do"`

---

## Not in this plan

Multi-day hikes (plan 2) and Explore (plan 3), the Hex traverse data and the network correction, and any change to MapLibre layers: Scrambles plays up nothing on the map beyond pinning its matches, which the existing pin and line rules already do.
