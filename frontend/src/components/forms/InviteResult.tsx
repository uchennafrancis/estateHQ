import type { Invite } from '../../api/types';
import { Button, CopyButton, Modal } from '../ui';

interface Props {
  title: string;
  name: string;
  invite: Invite;
  onClose: () => void;
}

/** New accounts set their own password. The link is only shown when the server cannot email it. */
export function InviteResult({ title, name, invite, onClose }: Props) {
  return (
    <Modal title={title} onClose={onClose}>
      <div className="space-y-5">
        {invite.link ? (
          <>
            <p className="text-sm text-body">
              Email is not available for this address, so send {name} this link yourself. It lets them choose a
              password, works once and expires. It will not be shown again.
            </p>
            <div className="flex items-center gap-2 rounded-xl bg-well p-3">
              <code className="min-w-0 flex-1 text-xs break-all">{invite.link}</code>
              <CopyButton text={invite.link} label="Copy link" />
            </div>
          </>
        ) : (
          <p className="text-sm text-body">We are emailing {name} a link to choose a password.</p>
        )}
        <Button variant="dark" className="w-full" onClick={onClose}>
          Done
        </Button>
      </div>
    </Modal>
  );
}
