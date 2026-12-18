import { type JSX, type ReactNode, createElement } from 'react';

import type { DocSearchHit, StoredDocSearchHit } from './types';
import { decodeHtmlEntities } from './utils/decodeHtmlEntities';

type HierarchyLevel =
  | 'lvl0'
  | 'lvl1'
  | 'lvl2'
  | 'lvl3'
  | 'lvl4'
  | 'lvl5'
  | 'lvl6';
type SnippetAttribute = 'content' | `hierarchy.${HierarchyLevel}`;
type SnippetHit = StoredDocSearchHit &
  Partial<Pick<DocSearchHit, '_highlightResult' | '_snippetResult'>>;

function parseHierarchyAttribute(attribute: string): HierarchyLevel | null {
  if (!attribute.startsWith('hierarchy.')) {
    return null;
  }

  const level = attribute.replace('hierarchy.', '') as HierarchyLevel;
  return ['lvl0', 'lvl1', 'lvl2', 'lvl3', 'lvl4', 'lvl5', 'lvl6'].includes(
    level
  )
    ? level
    : null;
}

function getRawValue(hit: SnippetHit, attribute: SnippetAttribute): string {
  if (attribute === 'content') {
    return hit.content ?? '';
  }

  const level = parseHierarchyAttribute(attribute);
  if (!level) {
    return '';
  }

  return hit[attribute] ?? hit.hierarchy[level] ?? '';
}

function getHighlightedValue(
  hit: SnippetHit,
  attribute: SnippetAttribute
): string {
  const highlight = hit._highlightResult;
  if (!highlight) {
    return '';
  }

  if (attribute === 'content') {
    return highlight.content?.value ?? '';
  }

  const level = parseHierarchyAttribute(attribute);
  if (!level) {
    return '';
  }

  return (
    highlight[attribute]?.value ?? highlight.hierarchy?.[level]?.value ?? ''
  );
}

function getSnippetValue(hit: SnippetHit, attribute: SnippetAttribute): string {
  const snippet = hit._snippetResult;
  if (!snippet) {
    return '';
  }

  if (attribute === 'content') {
    return snippet.content?.value ?? '';
  }

  const level = parseHierarchyAttribute(attribute);
  if (!level) {
    return '';
  }

  return snippet[attribute]?.value ?? snippet.hierarchy?.[level]?.value ?? '';
}

const HIGHLIGHT_PRE_TAG = '<mark>';
const HIGHLIGHT_POST_TAG = '</mark>';

// Hit values can hold raw HTML, and Typesense does not escape it inside its
// highlights. Split on the <mark> pairs first, then decode and render each
// piece as text, so no markup from the record reaches the DOM.
function renderSnippetValue(value: string): ReactNode[] {
  const parts: ReactNode[] = [];
  let cursor = 0;
  let key = 0;

  while (cursor < value.length) {
    const openIndex = value.indexOf(HIGHLIGHT_PRE_TAG, cursor);
    if (openIndex === -1) {
      parts.push(decodeHtmlEntities(value.slice(cursor)));
      break;
    }

    const contentStart = openIndex + HIGHLIGHT_PRE_TAG.length;
    const closeIndex = value.indexOf(HIGHLIGHT_POST_TAG, contentStart);
    if (closeIndex === -1) {
      parts.push(decodeHtmlEntities(value.slice(cursor)));
      break;
    }

    if (openIndex > cursor) {
      parts.push(decodeHtmlEntities(value.slice(cursor, openIndex)));
    }

    parts.push(
      createElement(
        'mark',
        { key: key++ },
        decodeHtmlEntities(value.slice(contentStart, closeIndex))
      )
    );

    cursor = closeIndex + HIGHLIGHT_POST_TAG.length;
  }

  return parts;
}

interface SnippetProps<TItem> {
  hit: TItem;
  attribute: SnippetAttribute;
  tagName?: string;
  [prop: string]: unknown;
}

export function Snippet<TItem extends SnippetHit>({
  hit,
  attribute,
  tagName = 'span',
  ...rest
}: SnippetProps<TItem>): JSX.Element {
  const highlightValue = getHighlightedValue(hit, attribute);
  const rawValue = getRawValue(hit, attribute);
  const baseValue = highlightValue || rawValue;
  const snippetValue = getSnippetValue(hit, attribute);

  let displayValue = baseValue;

  if (snippetValue && baseValue) {
    let formattedSnippet = snippetValue;
    if (baseValue.substring(0, 20) !== snippetValue.substring(0, 20)) {
      formattedSnippet = `… ${formattedSnippet}`;
    }
    if (
      baseValue.substring(baseValue.length - 20, baseValue.length) !==
      snippetValue.substring(snippetValue.length - 20, snippetValue.length)
    ) {
      formattedSnippet = `${formattedSnippet} …`;
    }
    displayValue = formattedSnippet;
  } else if (snippetValue) {
    displayValue = snippetValue;
  }

  return createElement(tagName, rest, renderSnippetValue(displayValue));
}
