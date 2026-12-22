import type { ComponentProps } from 'react';
import { Input } from './input';

/** Rupiah amount with dot thousands separators ("1.200.000"). Empty or missing reads as "". */
export function formatUang(nilai: number | string | null | undefined): string {
  if (nilai === null || nilai === undefined || nilai === '') return '';
  const digit = String(nilai).replace(/\D/g, '');
  return digit === '' ? '' : Number(digit).toLocaleString('id-ID');
}

type PropsInput = Omit<ComponentProps<typeof Input>, 'value' | 'onChange' | 'type' | 'min' | 'max' | 'step' | 'inputMode'>;

/**
 * Money field. The screen shows "1.200.000" while the caller keeps a plain
 * number: only digits are accepted, and clearing the field gives `null`.
 */
export function InputUang({
  value,
  onValueChange,
  ...props
}: PropsInput & { value: number | string | null | undefined; onValueChange: (nilai: number | null) => void }) {
  return (
    <Input
      {...props}
      inputMode="numeric"
      autoComplete="off"
      value={formatUang(value)}
      onChange={(e) => {
        const digit = e.target.value.replace(/\D/g, '');
        onValueChange(digit === '' ? null : Number(digit));
      }}
    />
  );
}
