import { balancePaymentSchema, PAYMENT_MODES } from '../utils/formSchemas';
import { errorText } from '../utils/notify';
import { Dialog, DialogButtons } from './Dialog';
import { SelectField, TextField } from './form/fields';
import { useZodForm } from './form/useZodForm';

type PaymentMode = (typeof PAYMENT_MODES)[number];
const MODE_NAMES: Record<PaymentMode, string> = { CASH: 'Cash', UPI: 'UPI', CARD: 'Card', BANK_TRANSFER: 'Bank transfer' };

/** Amount and payment mode in one window. It closes only after `onSave` worked; otherwise it shows why not. */
export function BalancePaymentDialog({ invoiceNumber, balanceDue, onSave, onCancel }: {
  invoiceNumber: string;
  balanceDue: number;
  onSave: (v: { amount: number; payment_mode: PaymentMode }) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useZodForm(balancePaymentSchema(balanceDue), { amount: String(balanceDue), payment_mode: 'UPI' });
  const { errors, isSubmitting } = form.formState;
  const save = form.handleSubmit((values) => onSave(values).catch((err: unknown) => form.setError('root', { message: errorText(err, 'Balance payment failed') })));

  return (
    <Dialog title="Balance payment" onCancel={onCancel} busy={isSubmitting}>
      <p className="mt-2 text-ink-300">
        {invoiceNumber} (Due: ₹{balanceDue.toLocaleString('en-IN')})
      </p>
      <form noValidate onSubmit={save} className="mt-4 space-y-4">
        <TextField label="Amount (₹)" required inputMode="decimal" autoComplete="off" data-autofocus onFocus={(e) => e.target.select()} error={errors.amount?.message} {...form.register('amount')} />
        <SelectField label="Payment mode" required error={errors.payment_mode?.message} {...form.register('payment_mode')}>
          {PAYMENT_MODES.map((mode) => (
            <option key={mode} value={mode}>{MODE_NAMES[mode]}</option>
          ))}
        </SelectField>
        {errors.root && <p role="alert" className="whitespace-pre-line break-words text-danger-400">{errors.root.message}</p>}
        <DialogButtons yes={isSubmitting ? 'Saving...' : 'Save payment'} busy={isSubmitting} onCancel={onCancel} />
      </form>
    </Dialog>
  );
}
