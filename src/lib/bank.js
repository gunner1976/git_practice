// Loads every content file at build time. New question files dropped into
// content/bank or content/generated are picked up automatically.
import outline from '../../content/outline.json';
import { flattenOutline, buildBank } from './bank-core.mjs';

const modules = import.meta.glob(['../../content/bank/*.json', '../../content/generated/*.json'], { eager: true, import: 'default' });

export const flat = flattenOutline(outline);
export const bank = buildBank(Object.values(modules));
export { outline };
