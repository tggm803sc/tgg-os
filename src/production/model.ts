export const gateLabels = [
  'Canonical source', 'Exact-revision build and tests', 'Primary workflow acceptance',
  'Revision-linked deployment', 'Target-device or distribution acceptance and recovery',
];

export function score(gates: readonly string[]) {
  const passed = gateLabels.filter((_, index) => Boolean(gates[index])).length;
  return passed ? passed * 20 : null;
}

export type Assignment = {
  id: string;
  repository: string;
  files: string[];
  active: boolean;
};

export function overlaps(assignments: Assignment[]) {
  const owners = new Map<string, string[]>();
  for (const assignment of assignments.filter(({ active }) => active)) {
    for (const file of new Set(assignment.files)) {
      const key = assignment.repository + '/' + file;
      const ids = owners.get(key) ?? [];
      ids.push(assignment.id);
      owners.set(key, ids);
    }
  }
  return [...owners].filter(([, ids]) => ids.length > 1);
}

export function taskDetails(body: string) {
  const match = body.match(/^<!-- tgg-hq:(task|release):(\d+):(tggm|tgg-os) -->/);
  const values = (label: string) =>
    (body.split('\n').find((line) => line.startsWith(label + ': '))?.slice(label.length + 2) ?? '')
      .split(',').map((value) => value.trim()).filter(Boolean);
  return match ? {
    kind: match[1], department: Number(match[2]), repository: match[3],
    files: values('Files'), dependsOn: values('Dependencies'), lane: values('Agent lane').join(', '),
  } : null;
}
