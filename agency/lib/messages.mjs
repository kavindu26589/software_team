/** Messages this worker has not read yet, whether sent to it by name or to everyone. */
export function unreadMessages({ log, read = {} }, worker) {
  return log
    .slice(read[worker] ?? 0)
    .filter(
      ({ kind, by, to }) => kind === 'message' && by !== worker && [worker, 'all'].includes(to),
    );
}

/** Messages sent to one worker who has not seen them, such as a question to a finished agent. */
export const undelivered = (state) =>
  state.log.filter(
    (entry) => entry.to !== 'all' && unreadMessages(state, entry.to).includes(entry),
  );
