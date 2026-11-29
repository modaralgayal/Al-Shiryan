import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslation } from 'react-i18next';
import { displayDrugName, type Drug } from '@aorta-iq/shared';
import { api } from '../lib/api';

const labelOf = (d: Drug) => d.displayName ?? displayDrugName(d.name);

/** Full text shown in the box once a drug is chosen: name, pack/strength, and molecule. */
const fullLabelOf = (d: Drug) => {
  const pack = d.pack || `${d.form} ${d.strength}`.trim();
  return [labelOf(d), pack ? `(${pack})` : '', d.molecule ? `— ${d.molecule}` : ''].filter(Boolean).join(' ');
};

/** Typeahead bound to GET /api/drugs?q=. Doctor can only pick from the seeded list.
 *  Shows the doctor-facing name (manufacturer suffix removed) and the chemical name.
 *  `value` shows an already chosen drug (e.g. when renewing or revising). */
export function DrugAutocomplete({
  onSelect,
  placeholder,
  value,
}: {
  onSelect: (d: Drug) => void;
  placeholder?: string;
  value?: Drug | null;
}) {
  const { t } = useTranslation();
  // `q` drives the search. `picked` is the full text of a chosen drug, shown until the user types again.
  const [q, setQ] = useState(value ? labelOf(value) : '');
  const [picked, setPicked] = useState<string | null>(value ? fullLabelOf(value) : null);
  const [open, setOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);
  const { data } = useQuery({
    queryKey: ['drugs', q],
    enabled: open && q.trim().length > 0,
    queryFn: () => api.get<{ drugs: Drug[] }>(`/api/drugs?q=${encodeURIComponent(q)}`),
  });
  const drugs = data?.drugs ?? [];

  // Collapse when the user clicks anywhere outside the search box or presses Escape.
  useEffect(() => {
    const onDown = (e: MouseEvent) => {
      if (!wrapRef.current?.contains(e.target as Node)) setOpen(false);
    };
    const onKey = (e: KeyboardEvent) => e.key === 'Escape' && setOpen(false);
    document.addEventListener('mousedown', onDown);
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('mousedown', onDown);
      document.removeEventListener('keydown', onKey);
    };
  }, []);

  return (
    <div className="relative" ref={wrapRef}>
      <input
        value={picked ?? q}
        onChange={(e) => {
          setPicked(null);
          setQ(e.target.value);
          setOpen(true);
        }}
        onFocus={() => q.trim() && setOpen(true)}
        placeholder={placeholder ?? t('rxForm.searchDrug')}
        className="w-full rounded border px-3 py-2"
        data-testid="drug-search"
      />
      {open && drugs.length > 0 && (
        <ul className="absolute z-10 mt-1 w-full overflow-hidden rounded border bg-white shadow">
          {drugs.map((d) => (
            <li key={d.id}>
              <button
                type="button"
                className="w-full px-3 py-2 text-left text-sm hover:bg-slate-100"
                onClick={() => {
                  onSelect(d);
                  setPicked(fullLabelOf(d));
                  setQ(labelOf(d));
                  setOpen(false);
                }}
              >
                <span className="font-medium">{labelOf(d)}</span>{' '}
                <span className="text-slate-500">({d.pack || `${d.form} ${d.strength}`.trim()})</span>
                {d.molecule && <span className="block text-xs text-slate-400">{d.molecule}</span>}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
