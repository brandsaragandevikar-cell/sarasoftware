/**
 * Corrects the React copy inside Next.js 15.5 while the website is built (webpack loader, see next.config.ts).
 *
 * The fault: an HTML element (such as <main>) can have content that is still loading when React takes over the
 * page of the server. React waits a moment and then does that element again, but it does not go back to the place of
 * the element in the page. It compares <main> with the first thing inside <main>, reports error 418 ("HTML") and
 * draws the whole page again.
 *
 * React corrected this in its own release (react-dom 19.3, function replaySuspendedUnitOfWork). Next.js 16.2 has that
 * correction, 16.0 and 15.5.31 do not. This puts in the same lines. Remove this file when Next.js is updated;
 * tests/react-hydration-fix.test.ts says when it is no longer needed.
 */
const CORRECTED = 'nextHydratableInstance = fiber.stateNode';
const FAULT = /(case 5:\s+resetHooksOnUnwind\((\w+)\);)(\s+default:\s+unwindInterruptedWork\()/g;

module.exports = function reactHydrationFix(source) {
  if (source.includes(CORRECTED)) return source;
  if (source.match(FAULT)?.length !== 1) {
    throw new Error('patches/react-hydration-fix.cjs does not know this version of React. Check if Next.js still needs the correction.');
  }
  return source.replace(
    FAULT,
    (_, start, element, rest) => `${start}
      var fiber = ${element};
      fiber === hydrationParentFiber &&
        (isHydrating
          ? (popToNextHostParent(fiber),
            5 === fiber.tag &&
              null != fiber.stateNode &&
              (${CORRECTED}))
          : (popToNextHostParent(fiber), (isHydrating = !0)));${rest}`,
  );
};
