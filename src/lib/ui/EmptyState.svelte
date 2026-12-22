<script lang="ts">
  interface Props {
    message: string;
    action: string;
    onadd: () => void;
  }
  let { message, action, onadd }: Props = $props();
</script>

<div class="flex flex-col items-start gap-2 rounded-md bg-paper p-4 text-sm print:hidden">
  <p class="italic opacity-70">{message}</p>
  <button type="button" class="add-btn" onclick={onadd}>+ {action}</button>
</div>
