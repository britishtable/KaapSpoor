<script lang="ts">
  /** Says a purpose is on, and leaves it. Positioned by its parent, not by itself. */
  let { label, onclear }: { label: string; onclear: () => void } = $props();
</script>

<span class="chip">
  <span class="text">{label}</span>
  <button type="button" class="clear" aria-label="Leave {label}, show everything" onclick={onclear}>×</button>
</span>

<style>
  .chip {
    display: inline-flex; align-items: center; gap: 0.15rem; padding: 0 0.25rem 0 0.6rem;
    border-radius: 999px; font-size: 0.85rem; color: CanvasText;
    background: Canvas; box-shadow: 0 1px 4px color-mix(in srgb, currentColor 30%, transparent);
  }
  .clear {
    background: none; border: 0; padding: 0.3rem 0.4rem; font: inherit; font-size: 1.1rem; line-height: 1;
    color: color-mix(in srgb, CanvasText 70%, transparent); cursor: pointer;
  }
  .clear:hover { opacity: 0.7; }
  @media (pointer: coarse) { .clear { min-width: 44px; min-height: 44px; } }
</style>
