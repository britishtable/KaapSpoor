<script lang="ts">
  /** Scrambles: the grade range, then the routes easiest first, grade leading each row. */
  import type { PurposeViewProps } from './purpose-views';
  import GradeRangeControl from './GradeRangeControl.svelte';
  import PurposeList from './PurposeList.svelte';

  let { purpose, routes, area, regionName, doneIds, stepUp, onchange, onback, onclear }: PurposeViewProps = $props();
</script>

<GradeRangeControl value={purpose.grades} {stepUp} onchange={(grades) => onchange({ ...purpose, grades })} />
<PurposeList label="Scrambles" rows={routes} {doneIds} {area} {regionName} {onback} {onclear} />
