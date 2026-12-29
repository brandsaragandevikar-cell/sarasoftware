import { useEffect, useId, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { answerQuestion, cancelQuestions, textProblem, useAskStore, type Question, type TextQuestion } from '../store/askStore';
import { Dialog } from './Dialog';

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
              data-autofocus
              value={typed}
              onFocus={(e) => e.target.select()}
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
        <div className="mt-6 flex flex-wrap justify-end gap-3">
          <button
            type="button"
            onClick={cancel}
            data-autofocus={!wanted && question.danger ? true : undefined}
            className="rounded-lg border border-fg/10 px-4 py-2 text-ink-300 hover:bg-fg/5 hover:text-heading"
          >
            {question.no ?? 'Cancel'}
          </button>
          <button
            type="submit"
            data-autofocus={!wanted && !question.danger ? true : undefined}
            className={`rounded-lg px-4 py-2 font-semibold text-on-color ${question.danger ? 'bg-danger-600 hover:bg-danger-700' : 'bg-info-600 hover:bg-info-700'}`}
          >
            {question.yes}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
