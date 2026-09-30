export function continuesLeft(issue) {
  return issue === "left_may_continue" || issue === "both_sides_may_continue";
}

export function continuesRight(issue) {
  return issue === "right_may_continue" || issue === "both_sides_may_continue";
}

export function continuationAdjacentBoundaries(navigationSlices) {
  const findings = [];
  const boundaries = new Map();
  const add = (leftIndex, rightIndex, sourceIndex, side, issue) => {
    const left = navigationSlices[leftIndex];
    const right = navigationSlices[rightIndex];
    const key = `${left.end_id}\n${right.start_id}`;
    const finding = { source_slice_index: sourceIndex, side, signal: issue };
    findings.push({ boundary_key: key, ...finding });
    if (!boundaries.has(key)) {
      boundaries.set(key, {
        left_slice: { index: leftIndex, start_id: left.start_id, end_id: left.end_id },
        right_slice: { index: rightIndex, start_id: right.start_id, end_id: right.end_id },
        exact_boundary: { after_id: left.end_id, before_id: right.start_id },
        signals: [],
      });
    }
    boundaries.get(key).signals.push(finding);
  };

  navigationSlices.forEach((slice, index) => {
    if (index > 0 && continuesLeft(slice.boundary_issue)) add(index - 1, index, index, "right_slice", slice.boundary_issue);
    if (index < navigationSlices.length - 1 && continuesRight(slice.boundary_issue)) add(index, index + 1, index, "left_slice", slice.boundary_issue);
  });
  return { findings, boundaries: [...boundaries.values()] };
}
