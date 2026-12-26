declare const app: import("obsidian").App;
declare type DndEventInfo = import("svelte-dnd-action").DndEventInfo;
declare interface GenericDndEvent<T = Record<string, unknown>[]> {
    items: T;
    info: DndEventInfo;
}
declare namespace svelteHTML {
    interface HTMLAttributes<T> {
        onconsider?(event: CustomEvent<GenericDndEvent<unknown[]>>): void;
        onfinalize?(event: CustomEvent<GenericDndEvent<unknown[]>>): void;
    }
}
