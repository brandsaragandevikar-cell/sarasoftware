import { create } from 'zustand';

/** Questions to the person, in place of the browser's own pop-ups. AskDialog shows the first one of the list. */
export interface Question {
  title: string;
  text?: string;
  /** The button says what it does: "Delete", not "OK" */
  yes: string;
  /** Default: Cancel */
  no?: string;
  /** Red button. The cursor starts on Cancel, or in the text box when a text is required; Enter in that box does nothing */
  danger?: boolean;
}
export interface TextQuestion extends Question {
  label: string;
  /** Suggested text, can be changed */
  start?: string;
  required?: boolean;
  /** The text that must be typed, such as the number of rows to delete */
  mustEqual?: string;
}

interface Asked {
  id: number;
  question: Question | TextQuestion;
  settle: (text: string | null) => void;
}

export const useAskStore = create<{ list: Asked[] }>(() => ({ list: [] }));

let lastId = 0;
const ask = (question: Question | TextQuestion) =>
  new Promise<string | null>((settle) => {
    lastId += 1;
    const asked = { id: lastId, question, settle };
    useAskStore.setState(({ list }) => ({ list: [...list, asked] }));
  });

export const askConfirm = async (q: Question): Promise<boolean> => (await ask(q)) !== null;

/** The typed text without spaces around it, or null when the person cancels */
export const askText = (q: TextQuestion): Promise<string | null> => ask(q);

/** null = cancelled. A second answer to the same question does nothing. */
export function answerQuestion(id: number, text: string | null): void {
  const { list } = useAskStore.getState();
  const asked = list.find((a) => a.id === id);
  if (!asked) return;
  useAskStore.setState({ list: list.filter((a) => a !== asked) });
  asked.settle(text === null ? null : text.trim());
}

export function cancelQuestions(): void {
  for (const { id } of useAskStore.getState().list) answerQuestion(id, null);
}

export function textProblem(q: TextQuestion, typed: string): string | null {
  if (q.mustEqual !== undefined && typed.trim() !== q.mustEqual) return 'The number is not the same';
  if (q.required && typed.trim() === '') return 'Please write a reason';
  return null;
}
