import { useState, type FormEvent } from 'react';
import { Dialog, DialogButtons } from '../../../components/Dialog';
import { SelectField, TextField } from '../../../components/form/fields';
import { useAuthStore } from '../../../store/authStore';
import { indiaDay, showDate } from '../../../utils/date';
import { errorText, notify } from '../../../utils/notify';
import { websiteApi } from '../websiteApi';

const articles = (n: number) => `${n} ${n === 1 ? 'article' : 'articles'}`;

/** The same publishing state and date for all ticked articles. A box that is left alone changes nothing. */
export function PublishDialog({ ids, onClose, onSaved }: { ids: string[]; onClose: () => void; onSaved: () => void }) {
  const token = useAuthStore((s) => s.token);
  const [status, setStatus] = useState('');
  const [day, setDay] = useState('');
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const save = async (e: FormEvent) => {
    e.preventDefault();
    if (!status && !day) return setProblem('Please choose a state or a date');
    setBusy(true);
    setProblem(null);
    try {
      const body = JSON.stringify({ ids, ...(status && { status }), ...(day && { published_at: day }) });
      const { updated } = await websiteApi<{ updated: number }>('/blog', token, { method: 'PATCH', body });
      notify.done(`${articles(updated)} changed`);
      onSaved();
    } catch (err) {
      setProblem(errorText(err, 'The articles could not be changed'));
      setBusy(false);
    }
  };

  return (
    <Dialog title={`Change ${articles(ids.length)}`} busy={busy} onCancel={onClose}>
      <form noValidate onSubmit={save} className="mt-4 space-y-4">
        <SelectField label="State" value={status} onChange={(e) => setStatus(e.target.value)}>
          <option value="">No change</option>
          <option value="DRAFT">Draft (staff only)</option>
          <option value="ACTIVE">Active (on the website)</option>
          <option value="INACTIVE">Hidden</option>
        </SelectField>
        <TextField label="Date" type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        <p className="text-xs text-ink-500">{noteOf(status, day)}</p>
        {problem && <p role="alert" className="text-danger-400">{problem}</p>}
        <DialogButtons yes={busy ? 'Saving…' : `Change ${articles(ids.length)}`} busy={busy} onCancel={onClose} />
      </form>
    </Dialog>
  );
}

function noteOf(status: string, day: string): string {
  if (status && status !== 'ACTIVE') return `Visitors do not see these articles.${day ? '' : ' Each article keeps its own date.'}`;
  if (!day) return status ? 'Each article keeps its own date. One without a date gets the date of today.' : 'Without a date, each article keeps its own.';
  const who = status ? 'Visitors see these articles' : 'Visitors see the active ones of these articles';
  return day > indiaDay() ? `${who} from ${showDate(day)} on. Nobody has to do anything on that day.` : `${who} as soon as you save, with the date ${showDate(day)}.`;
}
