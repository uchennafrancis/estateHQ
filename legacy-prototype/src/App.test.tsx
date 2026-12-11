import { beforeEach, describe, expect, it } from 'vitest';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import App from './App';

describe('PropHQ PTMS Application Integration', () => {
  beforeEach(() => {
    window.localStorage.clear();
  });

  it('renders the Manager portfolio overview and filters by state', async () => {
    const user = userEvent.setup();
    render(<App />);

    expect(screen.getByText(/Multi-State Tenancy & Leasehold Ledger/i)).toBeInTheDocument();
    expect(screen.getByText(/Unit A-04/i)).toBeInTheDocument();
    expect(screen.getByText(/Unit B-02/i)).toBeInTheDocument();

    // Filter to Abuja via top header pill
    await user.click(screen.getByRole('button', { name: 'Abuja' }));
    expect(screen.getByText(/Unit B-02/i)).toBeInTheDocument();
    expect(screen.queryByText(/Unit A-04/i)).not.toBeInTheDocument();
  });

  it('switches roles to Tenant and enforces strict unit scoping + photo upload', async () => {
    const user = userEvent.setup();
    render(<App />);

    await user.click(screen.getByRole('button', { name: /Switch Role/i }));
    const dialog = screen.getByRole('dialog', { name: /Switch Role or Sign In/i });
    await user.click(within(dialog).getByText('Leslie Alexander'));

    // Tenant sees their own unit and 6-monthly room photo log
    expect(screen.getByText(/My Apartment Summary/i)).toBeInTheDocument();
    expect(screen.getByText(/6-Monthly Room Condition Photo Log/i)).toBeInTheDocument();
    expect(screen.getByText(/3 \/ 5 Complete/i)).toBeInTheDocument();

    // Upload a pending room photo (Kitchen)
    await user.click(screen.getByRole('button', { name: /Kitchen/i }));
    expect(screen.getByText(/4 \/ 5 Complete/i)).toBeInTheDocument();
  });

  it('approves a pending relocation sublet and records it in the audit trail', async () => {
    const user = userEvent.setup();
    render(<App />);

    const approveBtn = screen.getAllByRole('button', {
      name: /Approve Relocation Sublet/i
    })[0];
    await user.click(approveBtn);

    expect(screen.getByText(/All Sublets Verified/i)).toBeInTheDocument();

    // Open System Policy & Audit view to verify audit log entry
    await user.click(screen.getByRole('button', { name: /System Policy & Audit/i }));
    expect(screen.getByText(/Approved 100-yr relocation sublet on Unit B-14/i)).toBeInTheDocument();
  });

  it('opens a Unit Dossier Drawer and records a split payment receipt', async () => {
    const user = userEvent.setup();
    render(<App />);

    const dossierButtons = screen.getAllByRole('button', { name: /Dossier/i });
    await user.click(dossierButtons[0]);

    const drawer = screen.getByRole('dialog', { name: /Unit dossier for Unit A-04/i });
    expect(within(drawer).getByText(/Layer 1 · Statutory Tenure/i)).toBeInTheDocument();

    // Trigger maintenance payment from the dossier
    await user.click(within(drawer).getByRole('button', { name: /Settle Maint\. \(\$45\)/i }));

    const paymentDialog = screen.getByRole('dialog', {
      name: /Record Payment and Issue Receipt/i
    });
    await user.click(
      within(paymentDialog).getByRole('button', { name: /Confirm & Issue Receipt/i })
    );

    // Printable receipt modal opens
    expect(screen.getByText(/Official PTMS Receipt/i)).toBeInTheDocument();
  });
});
