import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ImportResult } from '../src/api/types';
import { ImportForm } from '../src/components/forms/ImportForm';

const clean: ImportResult = {
  saved: false,
  buildings: [{ code: 'EHQ-500', name: 'Palm Court', is_new: true, units: 2 }],
  new_owners: 1,
  errors: [],
  invites: []
};
const broken: ImportResult = { ...clean, errors: [{ row: 3, message: 'unit_number is missing.' }] };

/** Answers each request in turn and records what was sent. */
function serve(...results: ImportResult[]) {
  const sent: unknown[] = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((_url: string, options: RequestInit) => {
      sent.push(JSON.parse(String(options.body)));
      return Promise.resolve(new Response(JSON.stringify(results[sent.length - 1])));
    })
  );
  return sent;
}

function open() {
  const onClose = vi.fn();
  render(
    <QueryClientProvider client={new QueryClient()}>
      <ImportForm onClose={onClose} />
    </QueryClientProvider>
  );
  return onClose;
}

const choose = (text: string) =>
  userEvent.upload(screen.getByLabelText('CSV file'), new File([text], 'units.csv', { type: 'text/csv' }));

beforeEach(() => {
  // jsdom has no modal dialogs.
  HTMLDialogElement.prototype.showModal = function () {
    this.open = true;
  };
  HTMLDialogElement.prototype.close = function () {
    this.open = false;
  };
});
afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
});

test('checks first, then saves exactly the text that was checked', async () => {
  const sent = serve(clean, { ...clean, saved: true });
  const onClose = open();
  await choose('a,b');
  await userEvent.click(await screen.findByRole('button', { name: 'Import 2 units' }));
  await vi.waitFor(() => expect(onClose).toHaveBeenCalled());
  expect(sent).toEqual([
    { csv: 'a,b', save: false },
    { csv: 'a,b', save: true }
  ]);
});

test('lists problems by row, offers no import, and accepts a corrected file', async () => {
  serve(broken, clean);
  open();
  await choose('bad');
  expect(await screen.findByText('Row 3')).toBeTruthy();
  expect(screen.queryByRole('button', { name: /^Import \d/ })).toBeNull();
  await choose('good');
  expect(await screen.findByRole('button', { name: 'Import 2 units' })).toBeTruthy();
  expect(screen.queryByText('Row 3')).toBeNull();
});

test('a problem that appears only while saving is shown and nothing is claimed', async () => {
  serve(clean, broken);
  const onClose = open();
  await choose('a,b');
  await userEvent.click(await screen.findByRole('button', { name: 'Import 2 units' }));
  expect(await screen.findByText('Row 3')).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});

test('keeps new password links on screen until they are dealt with', async () => {
  const invites = [{ full_name: 'Ngozi Eze', email: 'ngozi@example.com', emailed: false, link: 'http://test/x' }];
  serve(clean, { ...clean, saved: true, invites });
  const onClose = open();
  await choose('a,b');
  await userEvent.click(await screen.findByRole('button', { name: 'Import 2 units' }));
  expect(await screen.findByRole('button', { name: 'Copy link' })).toBeTruthy();
  expect(onClose).not.toHaveBeenCalled();
});
