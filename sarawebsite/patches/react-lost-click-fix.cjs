/**
 * Corrects the React copy inside Next.js 15.5 while the website is built (webpack loader, see next.config.ts).
 *
 * The fault: a click on a link sometimes did nothing, although the server had sent the new page. When the last part of
 * the new page arrives while React is drawing that page, React neither draws it again nor remembers that the part has
 * arrived. It waits for it without end, and the old page stays until the next click.
 *
 * React corrected this in its own release (react-dom 19.3, function pingSuspendedRoot, react/react#36134): it now
 * remembers the arrival. This puts in the same line. Remove this file when Next.js is updated;
 * tests/react-lost-click-fix.test.ts says when it is no longer needed.
 */
const REMEMBER = '(workInProgressRootPingedLanes |= pingedLanes)';
const DRAW_AGAIN = 'prepareFreshStack(root, 0)';
const NOT_DRAWING = String.raw`(?:0 === \(executionContext & 2\)|\(executionContext & RenderContext\) === NoContext)`;
const text = (s) => s.replace(/[()|]/g, '\\$&');
const FAULT = new RegExp(String.raw`(\? ${NOT_DRAWING}) &&\s+${text(DRAW_AGAIN)}(\s+: ${text(REMEMBER)})`, 'g');
const CORRECTED = new RegExp(String.raw`\? ${NOT_DRAWING}\s+\? ${text(DRAW_AGAIN)}\s+: ${text(REMEMBER)}\s+: ${text(REMEMBER)}`);

module.exports = function reactLostClickFix(source) {
  if (CORRECTED.test(source)) return source;
  if (source.match(FAULT)?.length !== 1) {
    throw new Error('patches/react-lost-click-fix.cjs does not know this version of React. Check if Next.js still needs the correction.');
  }
  return source.replace(FAULT, (_, check, rest) => `${check} ? ${DRAW_AGAIN} : ${REMEMBER}${rest}`);
};
