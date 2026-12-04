// Match one named action from the active Classic motor map.
function movementLabel(value) {
  return typeof value === 'string' ? value.toLowerCase().replace(/[.!?]+$/, '')
    .replace(/\b(?:my|the)\b/g, ' ').trim().replace(/\s+/g, ' ') : '';
}

export function resolveClassicCommand(text, bodyMap) {
  const label = movementLabel(typeof text === 'string' ? text.trim() : '');
  if (!label || !Array.isArray(bodyMap?.regions)) return null;
  let match = null;
  for (const region of bodyMap.regions) {
    for (const action of region.actions ?? []) {
      const angles = Object.values(action.joints ?? {});
      if (angles.length !== 1 || !Number.isFinite(angles[0])) continue;
      if (![action.label, action.plainLabel].some(name => movementLabel(name) === label)) continue;
      if (match) return null;
      match = { type: 'muscle', regionId: region.id, actionId: action.id };
    }
  }
  return match;
}
