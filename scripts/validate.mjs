import { log } from 'node:console';
import { content } from '@qows/content';
import { families } from '@qows/contracts';

// Importing the versioned content runs the same validation used by both clients.
const count = (table) => Object.keys(table).length;
log(
  `Validated ${content.version} — ${count(content.chassis)} chassis, ${count(content.weapons)} weapons, ${count(families)} families, ${count(content.maps)} maps`,
);
