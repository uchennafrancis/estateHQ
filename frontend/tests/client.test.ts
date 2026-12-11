import { api, ApiError } from '../src/api/client';

const reply = (status: number, body: string) =>
  vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(status === 204 ? null : body, { status })));

afterEach(() => vi.unstubAllGlobals());

test('sends the CSRF header and returns the body', async () => {
  reply(200, '{"total":3}');
  await expect(api('/audit')).resolves.toEqual({ total: 3 });
  expect(fetch).toHaveBeenCalledWith('/api/audit', expect.objectContaining({ headers: { 'X-EHQ-Client': 'web' } }));
});

test('shows the server’s own explanation', async () => {
  reply(409, '{"detail":"This unit already has an active lease."}');
  await expect(api('/leases', 'POST', {})).rejects.toMatchObject({ message: 'This unit already has an active lease.', status: 409 });
});

test('never shows raw server output on a crash', async () => {
  reply(502, '<html>Bad gateway</html>');
  await expect(api('/leases')).rejects.toThrow('The server had a problem');
});

test('handles empty replies and being offline', async () => {
  reply(204, '');
  await expect(api('/auth/logout', 'POST')).resolves.toBeUndefined();
  vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('Failed to fetch')));
  await expect(api('/alerts')).rejects.toBeInstanceOf(ApiError);
});
