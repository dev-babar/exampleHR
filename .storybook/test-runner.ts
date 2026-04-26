import type { TestRunnerConfig } from '@storybook/test-runner';

/**
 * Storybook test-runner configuration.
 *
 * The runner boots a headless Chromium and walks every story; for stories
 * that export a `play()` it executes the play function and asserts it does
 * not throw.  We don't enable image snapshots — the story matrix is large
 * enough that visual regressions belong in a dedicated tool (Chromatic) if
 * we ever adopt one.  Instead, the play() functions assert on visible state
 * (test ids, button enablement, toast text) which is what we actually want
 * to guard.
 *
 * `tags` filtering means stories tagged `skip-test-runner` are skipped if
 * we ever need to opt one out (e.g. animation-only stories).  Nothing uses
 * this tag today.
 */
const config: TestRunnerConfig = {
  tags: {
    skip: ['skip-test-runner'],
  },
  async preVisit(page) {
    await page.waitForLoadState('domcontentloaded');
    // msw-storybook-addon registers a service worker; give it a brief moment
    // to take control before the story's first network call fires.  Without
    // this, the first PUT in optimistic-flow stories occasionally races the
    // worker handover and falls through to the default handler.
    await page
      .waitForFunction(
        () =>
          'serviceWorker' in navigator &&
          navigator.serviceWorker.controller !== null,
        null,
        { timeout: 5_000 },
      )
      .catch(() => {
        // Some stories (pure presentational ones) never hit the network so
        // the worker may stay un-controlled.  That's fine — fall through.
      });
  },
};

export default config;
