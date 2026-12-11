import { useState } from 'react';
import { api } from '../../api/client';
import { usePortfolio, useUsers, useWrite } from '../../api/hooks';
import { COMPANY_RENTAL, OWNER_OCCUPIED, OWNER_SUBLET, STATES, type Invite } from '../../api/types';
import { useToast } from '../Toast';
import { Form, Input, Modal, Select, type Fields } from '../ui';
import { InviteResult } from './InviteResult';
import { PersonFields, personFrom } from './PersonFields';

const NEW = 'new';

interface Added {
  owner_invite: Invite | null;
}

function buildingFrom(fields: Fields) {
  return {
    code: fields.code?.toUpperCase(),
    name: fields.name,
    state: fields.state,
    address: fields.address,
    officer_id: fields.officer_id || null,
    caretaker_name: fields.caretaker_name
  };
}

function ownerFrom(fields: Fields) {
  if (fields.tenure_category === COMPANY_RENTAL) return {};
  const owner = fields.owner_id === NEW ? { new_owner: personFrom(fields) } : { owner_id: fields.owner_id };
  return { ...owner, statutory_lease_start: fields.statutory_lease_start };
}

const toPayload = (fields: Fields) => ({
  ...(fields.property_id === NEW ? { new_property: buildingFrom(fields) } : { property_id: fields.property_id }),
  unit: {
    unit_number: fields.unit_number,
    unit_type: fields.unit_type,
    tenure_category: fields.tenure_category,
    occupancy_status: fields.tenure_category === OWNER_OCCUPIED ? 'Occupied' : 'Vacant',
    monthly_maint_fee: fields.monthly_maint_fee,
    ...ownerFrom(fields)
  }
});

function BuildingFields() {
  const officers = useUsers('officer').data ?? [];
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label="Building code" name="code" required pattern="[Ee][Hh][Qq]-\d{3,5}" placeholder="EHQ-109" title="EHQ- followed by 3 to 5 digits" />
      <Select label="State" name="state" required>
        {STATES.map((state) => (
          <option key={state}>{state}</option>
        ))}
      </Select>
      <Input label="Building name" name="name" required minLength={2} maxLength={150} className="sm:col-span-2" />
      <Input label="Address" name="address" required minLength={5} maxLength={300} className="sm:col-span-2" />
      <Select label="Tenancy officer" name="officer_id">
        <option value="">Assign later</option>
        {officers
          .filter((officer) => officer.is_active && officer.verified)
          .map((officer) => (
            <option key={officer.id} value={officer.id}>
              {officer.full_name}
            </option>
          ))}
      </Select>
      <Input label="Caretaker" name="caretaker_name" required minLength={2} maxLength={150} />
    </div>
  );
}

function OwnerFields() {
  const owners = useUsers('owner').data ?? [];
  const [ownerId, setOwnerId] = useState(NEW);
  return (
    <>
      <div className="grid gap-4 sm:grid-cols-2">
        <Select label="100-year owner" name="owner_id" value={ownerId} onChange={(event) => setOwnerId(event.target.value)}>
          <option value={NEW}>Add a new owner</option>
          {owners.map((owner) => (
            <option key={owner.id} value={owner.id}>
              {owner.full_name}
            </option>
          ))}
        </Select>
        <Input label="100-year lease started" name="statutory_lease_start" type="date" required />
      </div>
      {ownerId === NEW && <PersonFields who="Owner" />}
    </>
  );
}

/** Adds bricks and mortar only. Who rents the unit is recorded separately, in LeaseForm. */
export function PropertyForm({ propertyId, onClose }: { propertyId?: string; onClose: () => void }) {
  const properties = usePortfolio().data?.properties ?? [];
  const [target, setTarget] = useState(propertyId ?? NEW);
  const [tenure, setTenure] = useState(COMPANY_RENTAL);
  const [result, setResult] = useState<{ invite: Invite; name: string } | null>(null);
  const add = useWrite((fields: Fields) => api<Added>('/properties', 'POST', toPayload(fields)));
  const toast = useToast();

  if (result) return <InviteResult title="Unit added" name={result.name} invite={result.invite} onClose={onClose} />;
  return (
    <Modal title="Add a property or unit" intro="Tenants are added afterwards, with Register lease." onClose={onClose}>
      <Form
        submit="Add unit"
        action={async (fields) => {
          const added = await add.mutateAsync(fields);
          toast(`${fields.unit_number} added`);
          if (added.owner_invite) setResult({ invite: added.owner_invite, name: fields.full_name ?? 'the owner' });
          else onClose();
        }}
      >
        <Select label="Building" name="property_id" value={target} onChange={(event) => setTarget(event.target.value)}>
          <option value={NEW}>New building</option>
          {properties.map((property) => (
            <option key={property.id} value={property.id}>
              {property.code} · {property.name}
            </option>
          ))}
        </Select>
        {target === NEW && <BuildingFields />}
        <div className="grid gap-4 border-t border-line pt-4 sm:grid-cols-2">
          <Input label="Unit number" name="unit_number" required maxLength={40} placeholder="Unit A-01" />
          <Select label="Unit type" name="unit_type">
            <option>2 Bedroom</option>
            <option>3 Bedroom</option>
          </Select>
          <Select label="How is it held?" name="tenure_category" value={tenure} onChange={(event) => setTenure(event.target.value)}>
            <option value={COMPANY_RENTAL}>Company yearly rental</option>
            <option value={OWNER_OCCUPIED}>100-year owner, living there</option>
            <option value={OWNER_SUBLET}>100-year owner, to be sublet</option>
          </Select>
          <Input label="Monthly maintenance & sewage ($)" name="monthly_maint_fee" type="number" min="0.01" step="0.01" defaultValue="45.00" required />
        </div>
        {tenure !== COMPANY_RENTAL && <OwnerFields />}
      </Form>
    </Modal>
  );
}
