import { useMemo, useState } from 'react';
import type {
  ChartRange,
  NavSection,
  PaymentReceipt,
  PortfolioState,
  TenureFilter,
  UnitRecord
} from './types/ptms';
import { usePtmsStore, type RecordPaymentPayload, type RegisterSubletPayload } from './hooks/usePtmsStore';
import {
  filterUnits,
  getActiveAlertWindows,
  getScopedMessages,
  getScopedProperties,
  getScopedReceipts,
  getScopedUnits
} from './utils/scoping';
import { ToastStack } from './components/ui/ToastStack';
import { AppShell } from './components/layout/AppShell';
import {
  DirectoryAccordions,
  DualTenureExplorer,
  OfficerAssignmentAccordion
} from './components/views/Accordions';
import {
  ManagerOverview,
  OfficerOverview,
  OwnerOverview,
  TenantOverview
} from './components/views/RoleOverviews';
import {
  InboxSection,
  MaintenanceView,
  PaymentsView,
  SettingsView
} from './components/views/SecondaryViews';
import { UnitDossierDrawer } from './components/modals/UnitDossierDrawer';
import {
  AddPropertyModal,
  LoginGate,
  LoginModal,
  ReceiptModal,
  RecordPaymentModal,
  RegisterSubletModal
} from './components/modals/Modals';

export default function App() {
  const store = usePtmsStore();
  const { activeAccount } = store;

  // Navigation & filter UI states
  const [activeNav, setActiveNav] = useState<NavSection>('overview');
  const [selectedStateFilter, setSelectedStateFilter] = useState<PortfolioState>('All States');
  const [tenureFilter, setTenureFilter] = useState<TenureFilter>('All Tenures');
  const [chartRange, setChartRange] = useState<ChartRange>('Last 30 days');
  const [searchQuery, setSearchQuery] = useState('');

  // Modals & Drawers
  const [showLoginModal, setShowLoginModal] = useState(false);
  const [showAddPropertyModal, setShowAddPropertyModal] = useState(false);
  const [showSubletModal, setShowSubletModal] = useState(false);
  const [showPaymentModal, setShowPaymentModal] = useState(false);
  const [selectedReceipt, setSelectedReceipt] = useState<PaymentReceipt | null>(null);
  const [dossierUnitId, setDossierUnitId] = useState<string | null>(null);

  const [subletSeed, setSubletSeed] = useState<RegisterSubletPayload>({
    unitId: 'unit-201',
    tenantName: 'Chinedu Obi',
    leaseStart: '2026-12-15',
    leaseEnd: '2027-12-14',
    rentCycleMonths: 12,
    annualRent: 4200,
    depositHeld: 900
  });

  const [paymentSeed, setPaymentSeed] = useState<RecordPaymentPayload>({
    unitId: 'unit-101',
    chargeType: 'Monthly Maint. & Sewage',
    amount: 45,
    payerName: 'Leslie Alexander'
  });

  // Strict RBAC Scoping
  const scopedProperties = useMemo(
    () => getScopedProperties(activeAccount, store.properties, store.units),
    [activeAccount, store.properties, store.units]
  );

  const scopedUnits = useMemo(
    () => getScopedUnits(activeAccount, store.units, scopedProperties),
    [activeAccount, store.units, scopedProperties]
  );

  const scopedReceipts = useMemo(
    () => getScopedReceipts(scopedUnits, store.receipts),
    [scopedUnits, store.receipts]
  );

  const scopedMessages = useMemo(
    () => getScopedMessages(scopedUnits, scopedProperties, store.messages),
    [scopedUnits, scopedProperties, store.messages]
  );

  const filteredUnits = useMemo(
    () =>
      filterUnits(
        scopedUnits,
        store.properties,
        selectedStateFilter,
        tenureFilter,
        searchQuery
      ),
    [scopedUnits, store.properties, selectedStateFilter, tenureFilter, searchQuery]
  );

  const maxAlertWindow = useMemo(
    () => Math.max(...getActiveAlertWindows(store.systemSettings)),
    [store.systemSettings]
  );

  const expiringUnits = useMemo(
    () =>
      scopedUnits.filter(
        (u) =>
          u.daysToExpiry !== null &&
          u.daysToExpiry <= maxAlertWindow &&
          u.occupancyMode !== '100Yr_Owner_Occ'
      ),
    [scopedUnits, maxAlertWindow]
  );

  const pendingSubletsCount = useMemo(
    () => scopedUnits.filter((u) => u.subletApprovalStatus === 'Pending Approval').length,
    [scopedUnits]
  );

  const pendingRoomsCount = useMemo(
    () =>
      scopedUnits.reduce(
        (sum, u) => sum + u.rooms.filter((r) => r.status === 'Pending').length,
        0
      ),
    [scopedUnits]
  );

  const dossierUnit = useMemo(
    () => scopedUnits.find((u) => u.id === dossierUnitId) ?? null,
    [scopedUnits, dossierUnitId]
  );

  const handleAccountSelect = (accountId: string) => {
    const nextAcct = store.switchAccount(accountId);
    setActiveNav('overview');
    setSelectedStateFilter(nextAcct.prefs.defaultState ?? 'All States');
    setTenureFilter('All Tenures');
    setSearchQuery('');
    setDossierUnitId(null);
  };

  const openSubletModalFor = (unitId?: string) => {
    const targetId = unitId ?? scopedUnits[0]?.id ?? 'unit-101';
    const target = scopedUnits.find((u) => u.id === targetId);
    setSubletSeed({
      unitId: targetId,
      tenantName:
        target && target.occupancyMode !== '100Yr_Owner_Occ' && target.occupancyMode !== 'Vacant'
          ? target.tenantName
          : 'Chinedu Obi',
      leaseStart: '2026-12-15',
      leaseEnd: '2027-12-14',
      rentCycleMonths: target?.rentCycleMonths || 12,
      annualRent: target?.annualRent || 4200,
      depositHeld: target?.depositHeld || 900
    });
    setShowSubletModal(true);
  };

  const openPaymentModalFor = (
    unit: UnitRecord,
    chargeType?: string,
    amount?: number
  ) => {
    const resolvedType =
      chargeType ?? (unit.maintDue > 0 ? 'Monthly Maint. & Sewage' : 'Yearly Rent Cycle');
    const resolvedAmount =
      amount ?? (unit.maintDue > 0 ? unit.maintDue : unit.rentDue > 0 ? unit.rentDue : 500);
    const payer =
      unit.tenureCategory === '100Yr_Owner' && unit.occupancyMode === '100Yr_Owner_Occ'
        ? unit.ownerName
        : unit.tenantName;

    setPaymentSeed({
      unitId: unit.id,
      chargeType: resolvedType,
      amount: resolvedAmount,
      payerName: payer
    });
    setShowPaymentModal(true);
  };

  if (!store.isAuthenticated) {
    return (
      <>
        <ToastStack toasts={store.toasts} onDismiss={store.dismissToast} />
        <LoginGate
          accounts={store.accounts}
          activeAccountId={store.activeAccountId}
          onSelectAccount={handleAccountSelect}
        />
      </>
    );
  }

  const sharedProps = {
    activeAccount,
    properties: store.properties,
    scopedProperties,
    units: store.units,
    scopedUnits,
    filteredUnits,
    scopedReceipts,
    officers: store.officers,
    systemSettings: store.systemSettings,
    selectedStateFilter,
    onSelectStateFilter: setSelectedStateFilter,
    tenureFilter,
    onTenureFilterChange: setTenureFilter,
    chartRange,
    onChartRangeChange: setChartRange,
    onNavigate: setActiveNav,
    onReassignOfficer: store.reassignOfficer,
    onApproveSublet: store.approveSublet,
    onOpenSubletModal: openSubletModalFor,
    onOpenPaymentModal: openPaymentModalFor,
    onOpenDossier: (unitId: string) => setDossierUnitId(unitId),
    onUploadRoomPhoto: store.uploadRoomPhoto
  };

  return (
    <>
      <ToastStack toasts={store.toasts} onDismiss={store.dismissToast} />

      <AppShell
        activeAccount={activeAccount}
        activeNav={activeNav}
        onSelectNav={setActiveNav}
        searchQuery={searchQuery}
        onSearchChange={setSearchQuery}
        selectedStateFilter={selectedStateFilter}
        onSelectStateFilter={setSelectedStateFilter}
        expiringUnits={expiringUnits}
        pendingSubletsCount={pendingSubletsCount}
        pendingRoomsCount={pendingRoomsCount}
        messagesCount={scopedMessages.length}
        onOpenUnitDossier={(id) => setDossierUnitId(id)}
        onOpenLoginModal={() => setShowLoginModal(true)}
        onSignOut={store.signOut}
        onOpenAddProperty={() => setShowAddPropertyModal(true)}
        onOpenRegisterSublet={() => openSubletModalFor()}
        onShowHelp={() =>
          store.showToast(
            'Help & Support',
            'Contact estate administration or your assigned Tenancy Officer via Office Inbox.',
            'info'
          )
        }
        onOpenLatestReceipt={() => setSelectedReceipt(scopedReceipts[0] ?? null)}
      >
        {/* Role-Scoped Overview */}
        {activeNav === 'overview' && (
          <>
            {activeAccount.role === 'manager' && <ManagerOverview {...sharedProps} />}
            {activeAccount.role === 'officer' && <OfficerOverview {...sharedProps} />}
            {activeAccount.role === 'owner' && <OwnerOverview {...sharedProps} />}
            {activeAccount.role === 'tenant' && <TenantOverview {...sharedProps} />}
          </>
        )}

        {/* Properties & Officers */}
        {activeNav === 'properties' && activeAccount.role === 'manager' && (
          <div className="space-y-4">
            <OfficerAssignmentAccordion
              properties={store.properties}
              officers={store.officers}
              onReassignOfficer={store.reassignOfficer}
              defaultOpen
            />
            <DirectoryAccordions
              scopedProperties={scopedProperties}
              filteredUnits={filteredUnits}
              officers={store.officers}
              onOpenDossier={(id) => setDossierUnitId(id)}
            />
          </div>
        )}

        {/* Leasing, Sublets & Tenants */}
        {(activeNav === 'tenants' || activeNav === 'leasing') &&
          activeAccount.role !== 'tenant' && (
            <div className="space-y-4">
              <DualTenureExplorer
                activeRole={activeAccount.role}
                filteredUnits={filteredUnits}
                properties={store.properties}
                officers={store.officers}
                tenureFilter={tenureFilter}
                onTenureFilterChange={setTenureFilter}
                onOpenSubletModal={openSubletModalFor}
                onApproveSublet={store.approveSublet}
                onOpenPayment={(u) => openPaymentModalFor(u)}
                onOpenDossier={(id) => setDossierUnitId(id)}
                defaultOpen
              />
              {activeAccount.role !== 'owner' && (
                <DirectoryAccordions
                  scopedProperties={scopedProperties}
                  filteredUnits={filteredUnits}
                  officers={store.officers}
                  onOpenDossier={(id) => setDossierUnitId(id)}
                />
              )}
            </div>
          )}

        {/* Payments & Receipts */}
        {activeNav === 'payments' && (
          <PaymentsView
            activeAccount={activeAccount}
            scopedReceipts={scopedReceipts}
            onOpenPaymentModal={() => scopedUnits[0] && openPaymentModalFor(scopedUnits[0])}
            onSelectReceipt={setSelectedReceipt}
            onExportToast={(count) =>
              store.showToast(
                'Ledger Exported',
                `Downloaded CSV with ${count} verified receipt(s).`,
                'info'
              )
            }
          />
        )}

        {/* 6-Monthly Room Condition Inspections */}
        {activeNav === 'maintenance' && activeAccount.role !== 'owner' && (
          <MaintenanceView
            filteredUnits={filteredUnits}
            systemSettings={store.systemSettings}
            onUploadRoomPhoto={store.uploadRoomPhoto}
            onOpenDossier={(id) => setDossierUnitId(id)}
          />
        )}

        {/* System Policy & Role Settings */}
        {activeNav === 'settings' && (
          <SettingsView
            key={activeAccount.id}
            activeAccount={activeAccount}
            scopedProperties={scopedProperties}
            systemSettings={store.systemSettings}
            auditLogs={store.auditLogs}
            onSaveSystemSettings={store.saveSystemSettings}
            onResetSystemSettings={store.resetSystemSettings}
            onUpdateAccountProfile={store.updateAccountProfile}
            onResetWorkspaceData={store.resetWorkspaceData}
          />
        )}

        {/* Building Office & Caretaker Inbox (Always accessible on Inbox tab or Overview) */}
        {(activeNav === 'overview' || activeNav === 'inbox') && (
          <InboxSection
            activeRole={activeAccount.role}
            scopedMessages={scopedMessages}
            scopedProperties={scopedProperties}
            scopedUnits={scopedUnits}
            onSendMessage={store.sendMessage}
          />
        )}
      </AppShell>

      {/* Slide-Over Unit Dossier Drawer */}
      <UnitDossierDrawer
        unit={dossierUnit}
        property={store.properties.find((p) => p.id === dossierUnit?.propertyId)}
        officer={store.officers.find(
          (o) =>
            o.id === store.properties.find((p) => p.id === dossierUnit?.propertyId)?.officerId
        )}
        activeRole={activeAccount.role}
        receipts={scopedReceipts}
        messages={scopedMessages}
        systemSettings={store.systemSettings}
        onClose={() => setDossierUnitId(null)}
        onApproveSublet={store.approveSublet}
        onRejectSublet={store.rejectSublet}
        onOpenPayment={(u, chargeType, amount) => openPaymentModalFor(u, chargeType, amount)}
        onOpenSubletModal={(unitId) => openSubletModalFor(unitId)}
        onOpenReceipt={setSelectedReceipt}
        onUploadRoomPhoto={store.uploadRoomPhoto}
        onFileSizeWarning={(maxMB) =>
          store.showToast(
            'Photo Exceeds Limit',
            `Selected image exceeds the configured ${maxMB} MB policy limit.`,
            'warning'
          )
        }
      />

      {/* Modals */}
      <LoginModal
        open={showLoginModal}
        accounts={store.accounts}
        activeAccountId={store.activeAccountId}
        onClose={() => setShowLoginModal(false)}
        onSelectAccount={handleAccountSelect}
      />

      <AddPropertyModal
        open={showAddPropertyModal && activeAccount.role === 'manager'}
        properties={store.properties}
        officers={store.officers}
        default2BedRate={store.systemSettings.maintenanceRules.default2BedRate}
        default3BedRate={store.systemSettings.maintenanceRules.default3BedRate}
        onClose={() => setShowAddPropertyModal(false)}
        onAddUnit={store.addUnit}
        onAddBuilding={store.addBuilding}
      />

      <RegisterSubletModal
        key={`sublet-${subletSeed.unitId}-${showSubletModal}`}
        open={showSubletModal && activeAccount.role !== 'tenant'}
        activeRole={activeAccount.role}
        scopedUnits={scopedUnits}
        initialForm={subletSeed}
        onClose={() => setShowSubletModal(false)}
        onSubmit={store.registerSubletOrLease}
      />

      <RecordPaymentModal
        key={`pay-${paymentSeed.unitId}-${paymentSeed.chargeType}-${showPaymentModal}`}
        open={showPaymentModal}
        scopedUnits={scopedUnits}
        initialForm={paymentSeed}
        onClose={() => setShowPaymentModal(false)}
        onSubmit={(payload) => {
          const rec = store.recordPayment(payload);
          if (rec) setSelectedReceipt(rec);
        }}
      />

      <ReceiptModal receipt={selectedReceipt} onClose={() => setSelectedReceipt(null)} />
    </>
  );
}
