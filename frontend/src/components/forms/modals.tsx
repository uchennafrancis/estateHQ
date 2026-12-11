import { createContext, use, useCallback, useState, type ReactNode } from 'react';
import type { Lease, Receipt, Unit } from '../../api/types';
import { EndLeaseForm } from './EndLeaseForm';
import { ImportForm } from './ImportForm';
import { LeaseForm } from './LeaseForm';
import { OldLeasePaymentForm, PaymentForm } from './PaymentForm';
import { PropertyForm } from './PropertyForm';
import { RenewForm } from './RenewForm';
import { VoidForm } from './VoidForm';

type ModalRequest =
  | { kind: 'property'; propertyId?: string }
  | { kind: 'import' }
  | { kind: 'lease'; unit?: Unit }
  | { kind: 'payment'; unitId?: string }
  | { kind: 'old-rent'; lease: Lease }
  | { kind: 'renew'; lease: Lease }
  | { kind: 'end'; lease: Lease }
  | { kind: 'void'; receipt: Receipt };

const ModalContext = createContext<(request: ModalRequest) => void>(() => undefined);

export const useModal = () => use(ModalContext);

function Current({ request, onClose }: { request: ModalRequest; onClose: () => void }) {
  switch (request.kind) {
    case 'property':
      return <PropertyForm propertyId={request.propertyId} onClose={onClose} />;
    case 'import':
      return <ImportForm onClose={onClose} />;
    case 'lease':
      return <LeaseForm unit={request.unit} onClose={onClose} />;
    case 'payment':
      return <PaymentForm unitId={request.unitId} onClose={onClose} />;
    case 'old-rent':
      return <OldLeasePaymentForm lease={request.lease} onClose={onClose} />;
    case 'renew':
      return <RenewForm lease={request.lease} onClose={onClose} />;
    case 'end':
      return <EndLeaseForm lease={request.lease} onClose={onClose} />;
    case 'void':
      return <VoidForm receipt={request.receipt} onClose={onClose} />;
  }
}

export function ModalProvider({ children }: { children: ReactNode }) {
  const [request, setRequest] = useState<ModalRequest | null>(null);
  const close = useCallback(() => setRequest(null), []);
  return (
    <ModalContext value={setRequest}>
      {children}
      {request && <Current request={request} onClose={close} />}
    </ModalContext>
  );
}
