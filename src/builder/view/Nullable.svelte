<script lang="ts">
    import { DEFAULT_UNDEFINED } from "src/utils";

    interface Props {
        str?: string | number;
    }

    let { str = DEFAULT_UNDEFINED }: Props = $props();
</script>

{str}
