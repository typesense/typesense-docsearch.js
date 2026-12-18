import { test, expect, waitForAnimations } from './fixtures';

const MAX_KEYBOARD_NAVIGATION_STEPS = 10;

test('Control key feedback keeps the keycap width stable', async ({
  docSearch,
  page,
}) => {
  await page.addInitScript(() => {
    Object.defineProperty(navigator, 'platform', { get: () => 'Win32' });
  });
  await docSearch.goto();
  await docSearch.waitForLoad();

  const controlKey = page.locator('.DocSearch-Button-Key--ctrl').first();
  await expect(controlKey).toHaveText('Ctrl');
  const width = await controlKey.evaluate((element) => element.clientWidth);

  await page.keyboard.down('Control');
  await expect(controlKey).toHaveClass(/DocSearch-Button-Key--pressed/);
  expect(await controlKey.evaluate((element) => element.clientWidth)).toBe(
    width
  );

  await page.keyboard.up('Control');
  await expect(controlKey).not.toHaveClass(/DocSearch-Button-Key--pressed/);
  expect(await controlKey.evaluate((element) => element.clientWidth)).toBe(
    width
  );
});

test.describe('Start', () => {
  test.beforeEach(async ({ docSearch }) => {
    await docSearch.goto();
    await docSearch.waitForLoad();
  });

  test('Open modal on search button click', async ({ docSearch, page }) => {
    await docSearch.openModal();

    // check that the scrollbar offset is compensated
    await expect(page.locator('body')).toHaveCSS('overflow', 'hidden');
    await expect(docSearch.modal).toBeVisible();
  });

  test('Open modal with key shortcut on Windows/Linux', async ({
    docSearch,
    page,
  }) => {
    await page.keyboard.press('Control+k');
    await docSearch.expectModalVisibleAndFocused();
  });

  test('Open modal with key shortcut on Windows/Linux when caps lock is on', async ({
    docSearch,
    page,
  }) => {
    await page.keyboard.press('Control+K');
    await docSearch.expectModalVisibleAndFocused();
  });

  test('Open modal with key shortcut on macOS', async ({ docSearch, page }) => {
    await page.keyboard.press('Meta+k');
    await docSearch.expectModalVisibleAndFocused();
  });

  test('Open modal with key shortcut on macOS when caps lock is on', async ({
    docSearch,
    page,
  }) => {
    await page.keyboard.press('Meta+K');
    await docSearch.expectModalVisibleAndFocused();
  });

  test('Open modal with forward slash key shortcut', async ({
    docSearch,
    page,
  }) => {
    await page.waitForTimeout(1000);
    await page.keyboard.press('/');
    await docSearch.expectModalVisibleAndFocused();
  });
});

test.describe('End', () => {
  test.beforeEach(async ({ docSearch }) => {
    await docSearch.goto();
    await docSearch.openModal();
  });

  test('Close modal with Esc key', async ({ docSearch }) => {
    await docSearch.closeModal();
  });

  test('Close modal by clicking outside its container', async ({
    docSearch,
    page,
  }) => {
    await page.mouse.click(0, 0);
    await docSearch.expectModalNotVisible();
  });

  test('Close modal with key shortcut on Windows/Linux', async ({
    docSearch,
    page,
  }) => {
    await page.keyboard.press('Control+k');
    await docSearch.expectModalNotVisible();
  });

  test('Close modal with key shortcut on macOS', async ({
    docSearch,
    page,
  }) => {
    await page.keyboard.press('Meta+k');
    await docSearch.expectModalNotVisible();
  });
});

test.describe('Search', () => {
  test.beforeEach(async ({ docSearch }) => {
    await docSearch.goto();
    await docSearch.openModal();
  });

  test('Results are displayed after a query', async ({ docSearch }) => {
    await docSearch.typeQueryMatching();
    await expect(docSearch.hits).toBeVisible();
  });

  test('Query can be cleared', async ({ docSearch }) => {
    await docSearch.typeQueryMatching();
    await docSearch.clearButton.click();
    await expect(docSearch.hits).not.toBeVisible();
  });

  test('Keyboard navigation leads to result', async ({ docSearch, page }) => {
    const initialURL = page.url();

    await docSearch.typeQueryMatching();
    await expect(docSearch.hits).toBeVisible();
    const firstHitOption = page
      .locator('#docsearch-hits_docsearch_0-list')
      .getByRole('option')
      .first();
    const firstHitOptionId = await firstHitOption.getAttribute('id');

    expect(firstHitOptionId).not.toBeNull();

    // Prompt suggestions precede document hits, but the number is not stable.
    for (let index = 0; index < MAX_KEYBOARD_NAVIGATION_STEPS; index++) {
      if (
        (await docSearch.input.getAttribute('aria-activedescendant')) ===
        firstHitOptionId
      ) {
        break;
      }

      await page.keyboard.press('ArrowDown');
    }

    await expect(docSearch.input).toHaveAttribute(
      'aria-activedescendant',
      firstHitOptionId!
    );
    await expect(firstHitOption).toHaveAttribute('aria-selected', 'true');
    await page.keyboard.press('Enter');

    await expect(page).not.toHaveURL(initialURL, { timeout: 10000 });
  });

  test('Only the selected hit shows the select icon', async ({
    docSearch,
    page,
  }) => {
    await docSearch.typeQueryMatching();
    await expect(docSearch.hits).toBeVisible();
    const firstHitOption = page
      .locator('#docsearch-hits_docsearch_0-list')
      .getByRole('option')
      .first();
    const firstHitOptionId = await firstHitOption.getAttribute('id');

    for (let index = 0; index < MAX_KEYBOARD_NAVIGATION_STEPS; index++) {
      if (
        (await docSearch.input.getAttribute('aria-activedescendant')) ===
        firstHitOptionId
      ) {
        break;
      }

      await page.keyboard.press('ArrowDown');
    }

    await expect(firstHitOption).toHaveAttribute('aria-selected', 'true');
    await expect(
      firstHitOption.locator('.DocSearch-Hit-Select-Icon')
    ).toBeVisible();

    const unselectedIcons = page.locator(
      ".DocSearch-Hit:not([aria-selected='true']) .DocSearch-Hit-Select-Icon"
    );
    expect(await unselectedIcons.count()).toBeGreaterThan(0);
    for (const icon of await unselectedIcons.all()) {
      await expect(icon).toBeHidden();
    }
  });

  test('Keyboard navigation keeps working after clicking a group title or the footer', async ({
    docSearch,
    page,
  }) => {
    await docSearch.typeQueryMatching();
    await expect(docSearch.firstHit).toBeVisible();

    for (const target of [
      page.locator('.DocSearch-Hit-source').first(),
      page.locator('.DocSearch-Commands'),
    ]) {
      await target.click();
      await expect(docSearch.input).toBeFocused();

      const activeItemId = await docSearch.input.getAttribute(
        'aria-activedescendant'
      );
      await page.keyboard.press('ArrowDown');
      await expect(docSearch.input).toHaveAttribute(
        'aria-activedescendant',
        /.+/
      );
      await expect(docSearch.input).not.toHaveAttribute(
        'aria-activedescendant',
        activeItemId ?? ''
      );
    }
  });

  test('The modal fits inside a short window', async ({ docSearch, page }) => {
    await page.setViewportSize({ width: 1280, height: 600 });
    await docSearch.typeQueryMatching();
    await expect(docSearch.firstHit).toBeVisible();
    await waitForAnimations(page);

    await expect(page.locator('.DocSearch-Footer')).toBeInViewport({
      ratio: 1,
    });

    await page.locator('.DocSearch-Dropdown').evaluate((element) => {
      element.scrollTop = element.scrollHeight;
    });
    await expect(page.locator('.DocSearch-Hit').last()).toBeInViewport({
      ratio: 1,
    });
  });

  test('The dropdown keeps its full height in a tall window', async ({
    docSearch,
    page,
  }) => {
    await page.setViewportSize({ width: 1280, height: 1000 });
    await docSearch.typeQueryMatching();
    await expect(docSearch.firstHit).toBeVisible();
    await waitForAnimations(page);

    const box = await page.locator('.DocSearch-Dropdown').boundingBox();
    expect(box?.height).toBe(600);
  });

  test('Pointer navigation leads to result', async ({ docSearch, page }) => {
    const initialURL = page.url();

    await docSearch.typeQueryMatching();
    await docSearch.clickFirstHit();

    await expect(page).not.toHaveURL(initialURL);
  });

  test("No results are displayed if query doesn't match", async ({
    docSearch,
    page,
  }) => {
    await docSearch.typeQueryNotMatching();
    await expect(page.getByText('No results found for')).toBeVisible();
  });

  test('Should not refer to Recent/Favorite in aria-controls', async ({
    docSearch,
  }) => {
    await expect(docSearch.input).not.toHaveAttribute('aria-controls');
  });

  test('Escapes raw HTML in Typesense hits without executing scripts', async ({
    docSearch,
    page,
  }) => {
    const xssPayload = '<img src=x onerror="window.__docsearchXss = true">';

    // Typesense does not escape HTML inside its highlights, so the response is
    // rewritten to carry the payload the way an indexed record would.
    await page.route('**/multi_search*', async (route) => {
      if (route.request().url().includes('conversation_stream')) {
        return route.fallback();
      }

      const response = await route.fetch();
      const body = (await response.json()) as {
        results: Array<{
          grouped_hits: Array<{
            hits: Array<{
              document: Record<string, unknown>;
              highlight: Record<string, unknown>;
              highlights: Array<Record<string, unknown>>;
            }>;
          }>;
        }>;
      };
      const [rawGroup, highlightedGroup] = body.results[0]!.grouped_hits;

      // No highlight: the title comes through the raw-value path.
      const rawHit = rawGroup!.hits[0]!;
      rawHit.document['hierarchy.lvl1'] = xssPayload;
      rawHit.highlight = {};
      rawHit.highlights = [];

      // Highlighted: the title comes through the highlight path.
      const highlightedHit = highlightedGroup!.hits[0]!;
      const highlightedValue = `<mark>Highlighted</mark> ${xssPayload}`;
      highlightedHit.document['hierarchy.lvl1'] = `Highlighted ${xssPayload}`;
      highlightedHit.highlight = {
        'hierarchy.lvl1': {
          matched_tokens: ['Highlighted'],
          snippet: highlightedValue,
          value: highlightedValue,
        },
      };
      highlightedHit.highlights = [
        {
          field: 'hierarchy.lvl1',
          matched_tokens: ['Highlighted'],
          snippet: highlightedValue,
          value: highlightedValue,
        },
      ];

      await route.fulfill({ response, json: body });
    });

    await docSearch.typeQueryMatching();

    const titles = docSearch.modal.locator('.DocSearch-Hit-title');
    const rawTitle = titles.filter({
      hasText: xssPayload,
      hasNot: page.locator('mark'),
    });
    const highlightedTitle = docSearch.modal.locator('.DocSearch-Hit-title', {
      has: page.locator('mark', { hasText: 'Highlighted' }),
    });
    await expect(rawTitle).toHaveText(xssPayload);
    await expect(highlightedTitle).toHaveText(`Highlighted ${xssPayload}`);
    await expect(docSearch.modal.locator('img[src="x"]')).toHaveCount(0);

    const xssExecuted = await page.evaluate(
      () => (window as unknown as Record<string, unknown>).__docsearchXss
    );
    expect(xssExecuted).toBeUndefined();
  });
});

test.describe('Recent and Favorites', () => {
  test.beforeEach(async ({ docSearch, page }) => {
    await docSearch.goto();
    await docSearch.openModal();
    await docSearch.typeQueryMatching();
    await docSearch.clickFirstHit();
    await page.waitForTimeout(1000);
    await docSearch.openModal();
    await expect(page.getByText('Recent')).toBeVisible();
  });

  test('Recent search is displayed after visiting a result', async ({
    docSearch,
    page,
  }) => {
    await docSearch.clearSearch();
    await expect(
      page.locator('#docsearch-recentSearches-item-0')
    ).toBeVisible();
  });

  test('Recent search can be deleted', async ({ docSearch, page }) => {
    await page
      .locator('#docsearch-recentSearches-item-0')
      .locator('[title="Remove this search from history"]')
      .click();
    await expect(docSearch.hits).not.toBeVisible();
  });

  test('Recent search can be pinned', async ({ page }) => {
    await page
      .locator('#docsearch-recentSearches-item-0')
      .locator('[title="Pin this search"]')
      .click();
    await expect(page.getByText('Pinned')).toBeVisible();
    await expect(
      page.locator('#docsearch-favoriteSearches-item-0')
    ).toBeVisible();
  });

  test('Pinned can be deleted', async ({ docSearch, page }) => {
    await page
      .locator('#docsearch-recentSearches-item-0')
      .locator('[title="Pin this search"]')
      .click();
    await expect(page.getByText('Pinned')).toBeVisible();
    await page
      .locator('#docsearch-favoriteSearches-item-0')
      .locator('[title="Remove this saved search"]')
      .click();
    await expect(docSearch.hits).not.toBeVisible();
  });
});
