// Loads every content file at build time. New question files dropped into
// content/bank or content/generated, and lesson files in content/lessons, are
// picked up automatically. Lesson check questions join the bank.
import outline from '../../content/outline.json';
import { flattenOutline, buildBank } from './bank-core.mjs';
import { lessonsToBankFile, indexLessons } from './lessons-core.mjs';

const modules = import.meta.glob(['../../content/bank/*.json', '../../content/generated/*.json'], { eager: true, import: 'default' });
const lessonModules = import.meta.glob('../../content/lessons/*.json', { eager: true, import: 'default' });
const lessonFiles = Object.values(lessonModules);

export const flat = flattenOutline(outline);
export const bank = buildBank([...Object.values(modules), ...lessonFiles.map(lessonsToBankFile)]);
export const lessons = indexLessons(lessonFiles);
export { outline };
