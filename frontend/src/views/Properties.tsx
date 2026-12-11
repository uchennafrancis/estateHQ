import { Contact, FileUp, MapPin, Plus, Wrench } from 'lucide-react';
import { useState } from 'react';
import { api } from '../api/client';
import { usePortfolio, useUsers, useWrite } from '../api/hooks';
import type { Property, Unit, User } from '../api/types';
import { isStaffRole, TenureBadges } from '../components/domain';
import { useModal } from '../components/forms/modals';
import { StateFilter, useFilters } from '../components/StateFilter';
import { useToast } from '../components/Toast';
import { Button, Card, Empty, PageHead, Ready } from '../components/ui';
import { filterProperties } from '../lib/filter';
import { formatDate, formatMoney, plural } from '../lib/format';

const PAGE_SIZE = 12;

function UnitActions({ unit }: { unit: Unit }) {
  const open = useModal();
  const owes = unit.maint_arrears > 0 || (unit.active_lease?.rent_balance ?? 0) > 0;
  return (
    <div className="flex flex-wrap gap-2 md:justify-end">
      {!unit.active_lease && (
        <Button small onClick={() => open({ kind: 'lease', unit })} aria-label={`Register lease on ${unit.unit_number}`}>
          Register lease
        </Button>
      )}
      {owes && (
        <Button small onClick={() => open({ kind: 'payment', unitId: unit.id })} aria-label={`Log payment for ${unit.unit_number}`}>
          Log payment
        </Button>
      )}
    </div>
  );
}

function UnitRow({ unit, isStaff }: { unit: Unit; isStaff: boolean }) {
  const owed = [
    { label: 'Rent', amount: unit.active_lease?.rent_balance ?? 0 },
    { label: 'Maintenance', amount: unit.maint_arrears }
  ];
  return (
    <li className="grid gap-x-5 gap-y-3 py-4 last:pb-0 md:grid-cols-[7.5rem_minmax(0,1fr)_auto] md:items-center">
      <div>
        <h3 className="font-bold">{unit.unit_number}</h3>
        <p className="text-[13px] text-body">{unit.unit_type}</p>
      </div>
      <div className="space-y-2">
        <TenureBadges unit={unit} />
        <p className="tnum flex flex-wrap gap-x-4 text-[13px] text-body">
          {owed.map(({ label, amount }) => (
            <span key={label} className={amount > 0 ? 'font-semibold text-bad' : ''}>
              {label} owed {formatMoney(amount)}
            </span>
          ))}
          {unit.statutory_lease_end && <span>100-year lease to {formatDate(unit.statutory_lease_end)}</span>}
        </p>
      </div>
      {isStaff && <UnitActions unit={unit} />}
    </li>
  );
}

function OfficerPicker({ property }: { property: Property }) {
  const officers = useUsers('officer').data ?? [];
  const toast = useToast();
  const assign = useWrite((officerId: string) =>
    api(`/properties/${property.id}/officer`, 'PATCH', { officer_id: officerId || null })
  );
  const current = property.officer;
  const others = officers.filter((officer) => officer.is_active && officer.verified && officer.id !== current?.id);
  return (
    <select
      aria-label={`Tenancy officer for ${property.name}`}
      value={current?.id ?? ''}
      disabled={assign.isPending}
      onChange={(event) =>
        assign.mutate(event.target.value, {
          onSuccess: () => toast(`Officer updated for ${property.name}`),
          onError: (error) => toast(error.message)
        })
      }
      className="min-h-9 pointer-coarse:min-h-11 max-w-48 rounded-lg bg-well px-2 font-semibold text-ink"
    >
      <option value="">Not assigned</option>
      {[...(current ? [current] : []), ...others].map((officer) => (
        <option key={officer.id} value={officer.id}>
          {officer.full_name}
        </option>
      ))}
    </select>
  );
}

function BuildingHead({ property, isManager }: { property: Property; isManager: boolean }) {
  const open = useModal();
  return (
    <header className="flex flex-wrap items-start justify-between gap-3 border-b border-line pb-4">
      <div className="min-w-0">
        <p className="tnum text-[13px] font-semibold text-muted">{property.code}</p>
        <h2 className="text-xl font-extrabold tracking-tight">{property.name}</h2>
        <div className="mt-1.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-[13px] text-body">
          <span className="flex items-center gap-1.5">
            <MapPin size={14} className="shrink-0" aria-hidden /> {property.address}, {property.state}
          </span>
          <span className="flex items-center gap-1.5">
            <Contact size={14} aria-hidden /> Officer:
            {isManager ? <OfficerPicker property={property} /> : <b className="text-ink">{property.officer?.full_name ?? 'Not assigned'}</b>}
          </span>
          <span className="flex items-center gap-1.5">
            <Wrench size={14} aria-hidden /> Caretaker: {property.caretaker_name}
          </span>
        </div>
      </div>
      {isManager && (
        <Button small icon={Plus} onClick={() => open({ kind: 'property', propertyId: property.id })} aria-label={`Add unit to ${property.name}`}>
          Add unit
        </Button>
      )}
    </header>
  );
}

export function Properties({ user }: { user: User }) {
  const portfolio = usePortfolio();
  const { q, state } = useFilters();
  const [shown, setShown] = useState(PAGE_SIZE);
  const isStaff = isStaffRole(user.role);
  const open = useModal();
  return (
    <>
      <PageHead title={isStaff ? 'Properties & units' : 'My units'} note={q ? `Showing matches for “${q}”` : undefined}>
        {user.role === 'manager' && (
          <Button icon={FileUp} onClick={() => open({ kind: 'import' })}>
            Import units
          </Button>
        )}
      </PageHead>
      {isStaff && <StateFilter />}
      <Ready query={portfolio}>
        {(data) => {
          if (data.properties.length === 0) return <Empty title={isStaff ? 'No buildings yet' : 'No unit is linked to your account yet'} />;
          const found = filterProperties(data.properties, q, state);
          if (found.length === 0) return <Empty title="Nothing matches">Try another name, unit or state.</Empty>;
          const count = found.reduce((sum, property) => sum + property.units.length, 0);
          return (
            <>
              <p className="px-1 text-sm text-body">
                {plural(found.length, 'building')}, {plural(count, 'unit')}
              </p>
              {found.slice(0, shown).map((property) => (
                <Card key={property.id}>
                  <BuildingHead property={property} isManager={user.role === 'manager'} />
                  <ul className="divide-y divide-line">
                    {property.units.map((unit) => (
                      <UnitRow key={unit.id} unit={unit} isStaff={isStaff} />
                    ))}
                  </ul>
                </Card>
              ))}
              {found.length > shown && (
                <Button className="w-full" onClick={() => setShown(shown + PAGE_SIZE)}>
                  Show more buildings
                </Button>
              )}
            </>
          );
        }}
      </Ready>
    </>
  );
}
