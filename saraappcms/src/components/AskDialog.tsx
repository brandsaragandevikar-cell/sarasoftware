import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { answerQuestion, cancelQuestions, textProblem, useAskStore, type Question, type TextQuestion } from '../store/askStore';
import { Dialog, DialogButtons } from './Dialog';

/** Shows the questions of askConfirm and askText, one after the other. Stands once in App. */
export function AskDialog() {
  const asked = useAskStore((s) => s.list[0]);
  const { pathname, search } = useLocation();
  // Leaving the page, or the end of the login, is the same as Cancel
  useEffect(() => cancelQuestions, [pathname, search]);
  return asked ? <AskForm key={asked.id} id={asked.id} question={asked.question} /> : null;
}

function AskForm({ id, question }: { id: number; question: Question | TextQuestion }) {
  const wanted = 'label' in question ? question : null;
  const [typed, setTyped] = useState(wanted?.start ?? '');
  const [problem, setProblem] = useState<string | null>(null);
  const boxId = useId();
  const cancel = () => answerQuestion(id, null);
  // A red question is answered with its button only: a barcode scanner types into the box and ends with Enter.
  // The number of rows to delete cannot be scanned by accident, so there Enter works.
  const buttonOnly = Boolean(question.danger && wanted && wanted.mustEqual === undefined);
  const startsInBox = wanted !== null && !(buttonOnly && !wanted.required);

  return (
    <Dialog title={question.title} onCancel={cancel}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault();
          const wrong = wanted && textProblem(wanted, typed);
          if (wrong) setProblem(wrong);
          else answerQuestion(id, typed);
        }}
      >
        {question.text && <p className="mt-2 whitespace-pre-line break-words text-ink-300">{question.text}</p>}
        {wanted && (
          <div className="mt-4">
            <label htmlFor={boxId} className="mb-1 block text-ink-400">{wanted.label}</label>
            <input
              id={boxId}
              type="text"
              autoComplete="off"
              data-autofocus={startsInBox || undefined}
              value={typed}
              onFocus={(e) => e.target.select()}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && buttonOnly) e.preventDefault();
              }}
              onChange={(e) => {
                setTyped(e.target.value);
                setProblem(null);
              }}
              aria-invalid={problem !== null}
              aria-describedby={problem ? `${boxId}-problem` : undefined}
              className="w-full rounded-lg border border-fg/10 bg-canvas px-3 py-2 text-heading outline-none focus:border-info-500 focus:ring-1 focus:ring-info-500"
            />
            {problem && <p id={`${boxId}-problem`} role="alert" className="mt-1 text-danger-400">{problem}</p>}
          </div>
        )}
        <DialogButtons no={question.no} yes={question.yes} danger={question.danger} focus={startsInBox ? undefined : question.danger ? 'no' : 'yes'} onCancel={cancel} />
      </form>
    </Dialog>
  );
}
