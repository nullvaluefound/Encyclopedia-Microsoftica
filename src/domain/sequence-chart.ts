import type { Atlas, Component } from './atlas.ts';

// One lane per identity in order of first appearance. Returning to an
// earlier lane says nothing about whether a call is synchronous.
export function sequenceChart(atlas: Atlas) {
  const lanes: Component[] = [];
  const positions = new Map<string, number>();
  function lane(id: string) {
    const known = positions.get(id);
    if (known !== undefined) return known;
    const index = lanes.push(atlas.node(id)) - 1;
    positions.set(id, index);
    return index;
  }

  const rows = atlas.events.map((event, index) => {
    const edge = event.relationshipId ? atlas.edge(event.relationshipId) : null;
    const start = lane(event.componentId);
    const end = edge ? lane(edge.toId) : start;
    return {
      event, edge, index, start, end,
      column: Math.min(start, end) + 1,
      span: Math.abs(end - start) + 1,
      direction: !edge ? 'end' : end < start ? 'left' : end > start ? 'right' : 'self',
    } as const;
  });
  return { lanes, rows };
}
