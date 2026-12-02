// Selection comes from the authenticated native checkpoint, never a thread registry.
const selections = Object.freeze({
  'Astra 6.2-Ares': ['gpt-6.2-astra', 'luna-continuous-1'],
  'Sol 6.2-Ares': ['gpt-6.2-sol', 'luna-continuous-1'],
  'Terra 6.1-Ares': ['gpt-6.1-terra', 'luna-continuous-1'],
});

export function resolveSelection(checkpoint) {
  const pair = Object.hasOwn(selections, checkpoint?.selectionAlias ?? '')
    ? selections[checkpoint.selectionAlias] : null;
  if (!pair || checkpoint.project?.rootUser !== true
      || checkpoint.model !== pair[0] || checkpoint.route !== pair[1])
    throw new Error('Unsupported or mismatched native Ares selection');
  return {alias: checkpoint.selectionAlias, model: pair[0], route: pair[1]};
}

export function assertSameSelection(checkpoint, selected) {
  const next = resolveSelection(checkpoint);
  if (next.alias !== selected.alias || next.model !== selected.model || next.route !== selected.route)
    throw new Error('Native selection changed within a controller connection');
}

export const baseModels = Object.freeze([...new Set(Object.values(selections).map(([model]) => model))]);
