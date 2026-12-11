import { useMutation } from '@tanstack/react-query';
import { Download, LoaderCircle } from 'lucide-react';
import { useState } from 'react';
import { api } from '../../api/client';
import { useWrite } from '../../api/hooks';
import type { ImportInvite, ImportProblem, ImportResult } from '../../api/types';
import { plural } from '../../lib/format';
import { useToast } from '../Toast';
import { Button, CopyButton, ErrorNote, Input, Modal } from '../ui';

const MAX_BYTES = 1_000_000;
const PROBLEMS_SHOWN = 50;
const LIST = 'max-h-64 divide-y divide-line overflow-y-auto rounded-xl bg-well px-3.5 text-sm';

interface Checked {
  csv: string;
  result: ImportResult;
}

const send = (csv: string, save: boolean) => api<ImportResult>('/properties/import', 'POST', { csv, save });
const unitCount = (result: ImportResult) => result.buildings.reduce((sum, building) => sum + building.units, 0);

/** The text is kept, so what gets saved is exactly what was checked. */
async function check(file: File): Promise<Checked> {
  if (file.size > MAX_BYTES) throw new Error('That file is over 1 MB. Split it and import the parts one at a time.');
  const csv = await file.text().catch(() => {
    throw new Error('That file could not be read. Close it in other programs and choose it again.');
  });
  return { csv, result: await send(csv, false) };
}

function Problems({ problems }: { problems: ImportProblem[] }) {
  const hidden = problems.length - PROBLEMS_SHOWN;
  return (
    <div className="space-y-3">
      <ErrorNote message={`${plural(problems.length, 'problem')} to fix. Correct the file, save it and choose it again. Nothing has been added.`} />
      <ul tabIndex={0} aria-label="Problems" className={LIST}>
        {problems.slice(0, PROBLEMS_SHOWN).map(({ row, message }, index) => (
          <li key={index} className="flex gap-3 py-2.5">
            <b className="tnum shrink-0">Row {row}</b>
            <span className="min-w-0 break-words text-body">{message}</span>
          </li>
        ))}
        {hidden > 0 && <li className="py-2.5 text-body">And {hidden.toLocaleString('en-US')} more.</li>}
      </ul>
    </div>
  );
}

function Preview({ result }: { result: ImportResult }) {
  return (
    <div className="space-y-3">
      <p role="status" className="text-sm text-body">
        No problems found. This adds <b className="text-ink">{plural(unitCount(result), 'unit')}</b> in{' '}
        {plural(result.buildings.length, 'building')}
        {result.new_owners > 0 && ` and ${plural(result.new_owners, 'new owner account')}`}.
      </p>
      <ul tabIndex={0} aria-label="Buildings in this file" className={LIST}>
        {result.buildings.map((building) => (
          <li key={building.code} className="flex flex-wrap justify-between gap-x-4 py-2.5">
            <span className="min-w-0 break-words">
              <span className="tnum text-muted">{building.code}</span> {building.name}
              {building.is_new && <b className="text-good"> New</b>}
            </span>
            <span className="tnum text-body">{plural(building.units, 'unit')}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}

function Invites({ invites }: { invites: ImportInvite[] }) {
  const manual = invites.filter((invite) => invite.link);
  const emailed = invites.length - manual.length;
  const everyLink = manual.map((invite) => `${invite.full_name}\t${invite.email}\t${invite.link}`).join('\n');
  return (
    <div className="space-y-3 text-sm text-body">
      {emailed > 0 && <p>We are emailing {plural(emailed, 'new owner')} a link to choose a password.</p>}
      {manual.length > 0 && (
        <>
          <p>
            Email is not available for {plural(manual.length, 'new owner')}. Send each person their link yourself: it lets
            them choose a password, works once and expires. It will not be shown again.
          </p>
          <ul tabIndex={0} aria-label="Password links" className={LIST}>
            {manual.map((invite) => (
              <li key={invite.email} className="flex items-center justify-between gap-3 py-2.5">
                <span className="min-w-0 break-words">
                  <b className="text-ink">{invite.full_name}</b>
                  <br />
                  {invite.email}
                </span>
                <CopyButton text={invite.link ?? ''} label="Copy link" />
              </li>
            ))}
          </ul>
          {manual.length > 1 && <CopyButton text={everyLink} label="Copy the whole list" />}
        </>
      )}
    </div>
  );
}

export function ImportForm({ onClose }: { onClose: () => void }) {
  const toast = useToast();
  const checking = useMutation({ mutationFn: check });
  const saving = useWrite((csv: string) => send(csv, true));
  const [invites, setInvites] = useState<ImportInvite[]>([]);
  const isBusy = checking.isPending || saving.isPending;
  // Saving checks again, because someone may have added the same unit in the meantime.
  const result = saving.data ?? checking.data?.result;
  const error = saving.error ?? checking.error;

  function save({ csv }: Checked) {
    saving.mutate(csv, {
      onSuccess: (saved) => {
        if (!saved.saved) return;
        toast(`${plural(unitCount(saved), 'unit')} imported`);
        if (saved.invites.length > 0) setInvites(saved.invites);
        else onClose();
      }
    });
  }

  if (invites.length > 0) {
    return (
      <Modal title="Units imported" onClose={onClose}>
        <div className="space-y-5">
          <Invites invites={invites} />
          <Button variant="dark" className="w-full" onClick={onClose}>
            Done
          </Button>
        </div>
      </Modal>
    );
  }
  return (
    <Modal
      title="Import units"
      intro="Add many units at once from a spreadsheet. Tenants are added afterwards, with Register lease."
      // Closing halfway through a save would lose the new owners' password links.
      onClose={() => !saving.isPending && onClose()}
    >
      <div className="space-y-5">
        <ol className="list-decimal space-y-1.5 pl-5 text-sm text-body">
          <li>
            <a href="/unit-import-template.csv" download className="inline-flex items-center gap-1.5 font-semibold text-brand-deep underline underline-offset-2">
              <Download size={15} aria-hidden /> Download the template
            </a>
          </li>
          <li>Replace the example rows with your own, one row per unit. Building details are only needed once per building.</li>
          <li>Save it as CSV and choose it here. It is checked before anything is added.</li>
        </ol>
        <Input
          label="CSV file"
          type="file"
          accept=".csv,text/csv"
          disabled={isBusy}
          onClick={(event) => {
            event.currentTarget.value = ''; // Lets a corrected file with the same name be chosen again.
          }}
          onChange={(event) => {
            const file = event.target.files?.[0];
            saving.reset();
            if (file) checking.mutate(file);
            else checking.reset();
          }}
        />
        {checking.isPending && (
          <p role="status" className="flex items-center gap-2 text-sm text-body">
            <LoaderCircle size={17} className="animate-spin" aria-hidden /> Checking every row
          </p>
        )}
        {error && <ErrorNote message={error.message} />}
        {result && result.errors.length > 0 && <Problems problems={result.errors} />}
        {checking.data && result?.errors.length === 0 && (
          <>
            <Preview result={result} />
            <Button variant="dark" className="w-full" disabled={isBusy} onClick={() => checking.data && save(checking.data)}>
              {saving.isPending && <LoaderCircle size={17} className="animate-spin" aria-hidden />}
              Import {plural(unitCount(result), 'unit')}
            </Button>
          </>
        )}
      </div>
    </Modal>
  );
}
