// The plan the app is following: an imported personal plan when one exists
// (kept in the hosted page's private store), otherwise the app's generated plan.
import { useMemo } from 'react';
import { useSharedDoc } from './store.js';
import { buildPlan, importedPlan, TEST_DATES, DEFAULT_START } from './plan.mjs';

export const IMPORTED_PLAN_PATH = 'plans/main';

export function useActivePlan(derived, flat) {
  const shared = useSharedDoc(IMPORTED_PLAN_PATH);
  const choice = derived.settings.planSource; // 'imported' | 'app' | undefined
  const imported = useMemo(() => (shared.data?.days ? importedPlan(shared.data) : null), [shared.data]);
  const source = imported && choice !== 'app' ? 'imported' : 'app';
  const testDate = source === 'imported' ? imported.test : derived.settings.testDate ?? TEST_DATES[0];
  const generated = useMemo(() => buildPlan({ test: testDate, categories: Object.values(flat.categories) }), [testDate, flat]);
  const plan = source === 'imported' ? imported : { ...generated, start: DEFAULT_START, test: testDate };
  return { plan, source, hasImported: !!imported, importedName: shared.data?.name, testDate, loading: shared.status === 'loading' };
}
