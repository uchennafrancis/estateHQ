import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Form, Input } from '../src/components/ui';

afterEach(cleanup);

test('sends exactly what was typed, keeps it and explains a failure', async () => {
  const action = vi.fn().mockRejectedValue(new Error('Email already used.'));
  render(
    <Form submit="Save" action={action}>
      <Input label="Email" name="email" />
    </Form>
  );
  await userEvent.type(screen.getByLabelText('Email'), 'ada@example.com ');
  await userEvent.click(screen.getByRole('button', { name: 'Save' }));
  expect(action).toHaveBeenCalledWith({ email: 'ada@example.com ' });
  expect((await screen.findByRole('alert')).textContent).toContain('Email already used.');
  expect(screen.getByLabelText<HTMLInputElement>('Email').value).toContain('ada@example.com');
});

test('a double click submits once', async () => {
  const action = vi.fn(() => new Promise(() => undefined));
  render(<Form submit="Pay" action={action} />);
  await userEvent.dblClick(screen.getByRole('button', { name: 'Pay' }));
  expect(action).toHaveBeenCalledTimes(1);
});
