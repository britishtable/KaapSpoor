# Show details sooner, and names that find room (short design)

The user, on the phone: "landmarks and trails should pop-up sooner than currently (we can make a setting) as I have to zoom quite far before anything comes up. Also the text under an icon only shows for some." Approved: "your ideas sound right".

## What
- **A "Show details" setting** in the Layers sheet: Standard (today) or Sooner. It defaults to Standard and is remembered.
  - Sooner brings landmarks (icons and names), trail lines and their names, peak dots and labels (all but the headline peaks), described places and network labels in 2 zoom levels earlier, a view about four times wider.
- **The tiles carry that data early:**
  - pois at `tippecanoe.minzoom = MINZOOM[kind] - 2`;
  - Planetiler paths from z10 (was 11).
  - Standard looks as before because the style's own minzooms still gate it.
- **Names try below, above, right, then left** of their icon (`text-variable-anchor`) before being dropped.
  - Hut names are placed first, then history, then the rest.

## Approaches
1. **Chosen: `setLayerZoomRange` per layer, at runtime.** The style is unchanged, it applies at once, and it works for every style load.
2. Rebuild the style with an offset. This reloads the map on a toggle, and the hiker loses the frame.
3. Always show everything sooner, with no setting. This crowds the overview for people who like it as it is, and the user asked for a setting.

## Not now
"Modes" (explore landmarks, scramble routes, viewpoints) come after the current to-do list, per the user.

## Revision, same day: a slider
The user tried Sooner and found it better, but wanted the hiker to choose the zoom level. "Show details" is now a slider: Standard, then 1, 2 or 3 zoom levels sooner. An old stored "sooner" reads as 2.
- The tiles carry landmarks 3 levels early, and paths from z9. The trails archives are now 6.44 MB for Cape Town and 9.44 MB for the Hex.
- The cap is 3: beyond it, a whole region's paths draw at once.
- Cape Town's bounds clamp stops the camera near z9.5 in a desktop viewport, so the deepest step shows paths at the furthest zoom the map allows.
