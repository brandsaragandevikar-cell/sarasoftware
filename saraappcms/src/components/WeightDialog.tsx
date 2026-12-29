import { errorText } from '../utils/notify';
import { weightSchema } from '../utils/formSchemas';
import { Dialog, DialogButtons } from './Dialog';
import { TextField } from './form/fields';
import { useZodForm } from './form/useZodForm';

/** Net weight, gross weight and the reason in one window. It closes only after `onSave` worked; otherwise it shows why not. */
export function WeightDialog({ net, gross, onSave, onCancel }: {
  net: number;
  gross: number;
  onSave: (v: { net: number; gross: number; reason: string }) => Promise<void>;
  onCancel: () => void;
}) {
  const form = useZodForm(weightSchema, { net: String(net), gross: String(gross), reason: '' });
  const { errors, isSubmitting } = form.formState;
  const save = form.handleSubmit((values) => onSave(values).catch((err: unknown) => form.setError('root', { message: errorText(err, 'Weight correction failed') })));

  return (
    <Dialog title="Correct the weight" onCancel={onCancel} busy={isSubmitting}>
      <form noValidate onSubmit={save} className="mt-4 space-y-4">
        <TextField label="Verified Net Gold Weight (gm)" required inputMode="decimal" autoComplete="off" data-autofocus error={errors.net?.message} {...form.register('net')} />
        <TextField label="Verified Gross Weight (gm)" required inputMode="decimal" autoComplete="off" error={errors.gross?.message} {...form.register('gross')} />
        <TextField label="Mandatory audit reason for weight correction" required autoComplete="off" error={errors.reason?.message} {...form.register('reason')} />
        {errors.root && <p role="alert" className="whitespace-pre-line break-words text-danger-400">{errors.root.message}</p>}
        <DialogButtons yes={isSubmitting ? 'Saving...' : 'Save weight'} busy={isSubmitting} onCancel={onCancel} />
      </form>
    </Dialog>
  );
}
