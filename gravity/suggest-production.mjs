/** Operator entry point. JSON in; deterministic, inert suggestion out. */
import {suggestProductionAssignment} from './production-routing.mjs';

try {
  const chunks = [];
  let bytes = 0;
  for await (const chunk of process.stdin) {
    bytes += chunk.length;
    if (bytes > 65536) throw Error('Brief JSON is too large');
    chunks.push(chunk);
  }
  let source;
  try { source=JSON.parse(Buffer.concat(chunks).toString('utf8')); } catch { throw Error('Use one JSON brief and task on standard input'); }
  const item=suggestProductionAssignment(source);
  console.log(JSON.stringify(item,null,2));
} catch(error) {
  console.error(error.message);
  process.exitCode=1;
}
