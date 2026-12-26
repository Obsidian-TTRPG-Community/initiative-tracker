<script lang="ts">
    import type { Creature } from "src/utils/creature";
    import { tracker } from "src/tracker/stores/tracker";
    import MiniColourPicker from "src/ui/MiniColourPicker.svelte";
    interface Props {
        creature: Creature;
    }

    let { creature }: Props = $props();
</script>

<MiniColourPicker colour={creature.baseColor}
    onChange={(baseColor) => tracker.updateCreatures({ creature, change: { baseColor } })} />
