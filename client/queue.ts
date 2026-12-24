/** Runs jobs in the order they arrive, at most `limit` at the same time. */
export function createQueue(limit: number): <Result>(job: () => Promise<Result>) => Promise<Result> {
  const waiting: (() => void)[] = [];
  let running = 0;

  const next = () => {
    if (running >= limit) return;
    const start = waiting.shift();
    if (!start) return;
    running += 1;
    start();
  };

  return (job) =>
    new Promise((resolve, reject) => {
      waiting.push(() => {
        const done = () => {
          running -= 1;
          next();
        };
        job().then(resolve, reject).then(done);
      });
      next();
    });
}
