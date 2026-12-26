export class ConditionSuggestionModal {
    items: string[];
    onSelect(_callback: unknown) {}
    constructor(_app: unknown, _input: unknown, items: string[]) { this.items = items; }
    close() {}
}
export class SRDMonsterSuggestionModal extends ConditionSuggestionModal {}
