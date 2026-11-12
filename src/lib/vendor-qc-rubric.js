// New rounds use contextual names; corrections always retain their original snapshot.
export function sampleQCRubric(sample, options, editing) {
  if (editing) return editing.parameter_snapshot;
  return options.parameters
    .filter(p => p.is_active && (!p.category_id || p.category_id === sample.category_id))
    .sort((a, b) => a.display_order - b.display_order || a.id.localeCompare(b.id))
    .map(p => {
      const guide = (options.parameterGuides || []).find(g => g.is_active && g.parameter_id === p.id && g.category_id === sample.category_id && g.material_source === sample.material_source);
      return { id: p.id, name: guide?.parameter_name || p.parameter_name, weight: p.weight, ...(guide ? { guidance: guide.guidance } : {}) };
    });
}
