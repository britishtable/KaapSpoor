<script lang="ts">
  /**
   * Multi-day hikes: the region's hikes (or the area's), each row saying its days, distance and
   * nights. A row opens the hike in the preview, as any route row does; there the days are chosen.
   * With none here, the region that has some is offered, as the picker offers it.
   */
  import type { PurposeViewProps } from './purpose-views';
  import { purposeDef } from '../data/purposes';
  import { closureLabel, hikeLine } from '../data/multi-day';
  import PurposeList from './PurposeList.svelte';
  import RouteRow from './RouteRow.svelte';

  let { purpose, routes, area, regionName, doneIds, elsewhere, onregion, onback, onclear }: PurposeViewProps = $props();
  let where = $derived(area ? area.name : regionName);
</script>

<PurposeList label="Multi-day hikes" count={routes.length} empty={purposeDef('multi-day')!.empty(where, purpose)}
  {area} {regionName} {onback} {onclear} {elsewhere} {onregion}>
  {#each routes as route (route.id)}
    <RouteRow {route} done={doneIds.has(route.id)} detail={route.multiDay ? hikeLine(route.multiDay) : undefined}
      caveat={route.multiDay?.closure ? closureLabel(route.multiDay.closure) : undefined} />
  {/each}
</PurposeList>
