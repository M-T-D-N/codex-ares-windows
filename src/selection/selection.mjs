// Selection comes from the authenticated native checkpoint, never a thread registry.
export const LUNA_ROUTE = 'luna-continuous-1';
const modelsByAlias = new Map([
  ['Astra 6.2-Ares', 'gpt-6.2-astra'],
  ['Sol 6.2-Ares', 'gpt-6.2-sol'],
  ['Terra 6.1-Ares', 'gpt-6.1-terra'],
  ['Astra 6.3-Ares', 'gpt-6.3-astra'],
]);
export const baseModels = Object.freeze([...new Set(modelsByAlias.values())]);

export function resolveSelection(checkpoint) {
  const alias = checkpoint?.selectionAlias;
  const model = modelsByAlias.get(alias);
  if (!model || checkpoint.project?.rootUser !== true
      || checkpoint.model !== model || checkpoint.route !== LUNA_ROUTE)
    throw new Error('Unsupported or mismatched native Ares selection');
  return {alias, model, route: LUNA_ROUTE};
}

export function assertSameSelection(checkpoint, selected) {
  const next = resolveSelection(checkpoint);
  if (next.alias !== selected.alias || next.model !== selected.model || next.route !== selected.route)
    throw new Error('Native selection changed within a controller connection');
}
