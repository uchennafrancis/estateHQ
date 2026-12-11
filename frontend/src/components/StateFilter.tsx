import { useSearchParams } from 'react-router-dom';
import { STATES } from '../api/types';

/** Filters live in the URL, so a filtered page can be bookmarked or shared. */
export function useFilters() {
  const [params, setParams] = useSearchParams();
  const set = (key: string, value: string) => {
    const next = new URLSearchParams(params);
    if (value) next.set(key, value);
    else next.delete(key);
    setParams(next, { replace: true });
  };
  const read = (key: string) => params.get(key) ?? '';
  return { q: read('q'), state: read('state'), unit: read('unit'), set };
}

export const CHIP =
  'min-h-10 pointer-coarse:min-h-11 rounded-full bg-white px-4 text-[13px] font-semibold text-body shadow-card hover:text-ink aria-pressed:bg-ink aria-pressed:text-white';

export function StateFilter() {
  const { state, set } = useFilters();
  return (
    <div role="group" aria-label="Filter by state" className="flex flex-wrap gap-2 px-1">
      {['', ...STATES].map((option) => (
        <button key={option} type="button" aria-pressed={state === option} onClick={() => set('state', option)} className={CHIP}>
          {option || 'All states'}
        </button>
      ))}
    </div>
  );
}
