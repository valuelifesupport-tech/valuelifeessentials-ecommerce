/**
 * Shared SPA navigation helper for real crawlable <a href="..."> elements.
 * Preserves browser middle-click / Cmd+click new-tab opening & search-engine crawling
 * while keeping instant client-side routing on standard left clicks.
 */
export function handleSpaNavigation(event, navigateFn, path, state) {
  if (!event) return;
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
    return;
  }
  event.preventDefault();
  if (typeof navigateFn === 'function') {
    navigateFn(path, state);
  }
}
