import { Input, type Fields } from '../ui';

export const personFrom = (fields: Fields) => ({
  full_name: fields.full_name,
  email: fields.email,
  phone: fields.phone || null
});

export function PersonFields({ who }: { who: string }) {
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <Input label={`${who}'s full name`} name="full_name" required minLength={2} maxLength={150} className="sm:col-span-2" />
      <Input label="Email" name="email" type="email" required maxLength={180} />
      <Input label="Phone (optional)" name="phone" type="tel" maxLength={40} />
    </div>
  );
}
