// Loads the plain browser scripts in assets/js so Node scripts can use the same content and logic.
import { readFileSync } from 'node:fs';
import vm from 'node:vm';

const read = (name) => readFileSync(new URL(`../assets/js/${name}`, import.meta.url), 'utf8');
export const { Diagram, TEMPLATES, LINKS } = vm.runInNewContext(
  `${['metrics.js', 'diagram.js', 'data.js'].map(read).join('\n')}\n;({ Diagram, TEMPLATES, LINKS })`,
  { structuredClone },
);
export const GROUPS = { flow: 'Flowcharts', org: 'Organizational charts' };
