/* One loader per post that has figures, keyed by the post's slug. */
export const loaders = {
  'memory-not-context': () => import('./memory-not-context/index.js'),
};
