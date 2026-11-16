<script lang="ts">
  /** An open eye, or a struck-through one when `off`. */
  let { off = false, class: cls = 'size-4' }: { off?: boolean; class?: string } = $props();
</script>

<svg viewBox="0 0 20 20" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round" class={cls} aria-hidden="true">
  <path d="M2 10s3-5.5 8-5.5S18 10 18 10s-3 5.5-8 5.5S2 10 2 10Z" />
  <circle cx="10" cy="10" r="2.5" />
  {#if off}<path d="M3.5 3.5l13 13" />{/if}
</svg>
