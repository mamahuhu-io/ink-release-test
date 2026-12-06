let pending = false
export function setDocumentExitPending(value: boolean): void { pending = value }
export function isDocumentExitPending(): boolean { return pending }
