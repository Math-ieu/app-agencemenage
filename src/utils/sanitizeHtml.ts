const ALLOWED_TAGS = new Set([
  'P', 'BR', 'B', 'STRONG', 'I', 'EM', 'U', 'S',
  'H1', 'H2', 'H3', 'H4', 'H5', 'H6',
  'UL', 'OL', 'LI', 'BLOCKQUOTE', 'A', 'IMG',
  'DIV', 'SPAN', 'HR', 'PRE', 'CODE',
  'TABLE', 'THEAD', 'TBODY', 'TR', 'TH', 'TD',
]);

const DROP_TAGS = new Set([
  'SCRIPT', 'STYLE', 'IFRAME', 'OBJECT', 'EMBED',
  'SVG', 'MATH', 'NOSCRIPT', 'TEMPLATE', 'FORM',
]);

export function isSafeRichTextUrl(raw: string, allowContactSchemes = true): boolean {
  const trimmed = String(raw || '').trim();
  if (!trimmed) return false;
  for (let i = 0; i < trimmed.length; i++) {
    if (trimmed.charCodeAt(i) < 32) return false;
  }
  if (trimmed.startsWith('/')) {
    return !trimmed.startsWith('//');
  }
  const lower = trimmed.toLowerCase();
  if (lower.startsWith('https://') || lower.startsWith('http://')) return true;
  if (allowContactSchemes && (lower.startsWith('mailto:') || lower.startsWith('tel:'))) {
    return true;
  }
  return false;
}

function sanitizeNode(node: Node, doc: Document): Node | null {
  if (node.nodeType === Node.TEXT_NODE) {
    return doc.createTextNode(node.textContent || '');
  }
  if (node.nodeType !== Node.ELEMENT_NODE) {
    return null;
  }

  const el = node as Element;
  const tag = el.tagName.toUpperCase();

  if (DROP_TAGS.has(tag)) {
    return null;
  }

  if (!ALLOWED_TAGS.has(tag)) {
    const frag = doc.createDocumentFragment();
    Array.from(el.childNodes).forEach((child) => {
      const sanitizedChild = sanitizeNode(child, doc);
      if (sanitizedChild) frag.appendChild(sanitizedChild);
    });
    return frag;
  }

  const cleanEl = doc.createElement(tag.toLowerCase());
  for (const attr of Array.from(el.attributes)) {
    const name = attr.name.toLowerCase();
    const val = attr.value.trim();
    if (name.startsWith('on') || name === 'style' || name === 'srcdoc' || name === 'formaction') {
      continue;
    }
    if (tag === 'A' && name === 'href') {
      if (isSafeRichTextUrl(val, true)) cleanEl.setAttribute('href', val);
    } else if (tag === 'A' && name === 'target') {
      if (val === '_blank' || val === '_self') {
        cleanEl.setAttribute('target', val);
        if (val === '_blank') cleanEl.setAttribute('rel', 'noopener noreferrer');
      }
    } else if (tag === 'IMG' && name === 'src') {
      if (isSafeRichTextUrl(val, false)) cleanEl.setAttribute('src', val);
    } else if (name === 'alt' || name === 'title') {
      cleanEl.setAttribute(name, val);
    } else if (name === 'class' && /^[A-Za-z0-9 _-]+$/.test(val)) {
      cleanEl.setAttribute('class', val);
    }
  }

  Array.from(el.childNodes).forEach((child) => {
    const sanitizedChild = sanitizeNode(child, doc);
    if (sanitizedChild) cleanEl.appendChild(sanitizedChild);
  });

  return cleanEl;
}

/**
 * Sanitise du HTML riche via DOMParser avec liste blanche stricte de balises et attributs.
 */
export function sanitizeHtml(rawHtml: string): string {
  if (!rawHtml || typeof rawHtml !== 'string') return '';
  if (typeof DOMParser === 'undefined') return rawHtml;

  const parser = new DOMParser();
  const parsed = parser.parseFromString(rawHtml, 'text/html');
  const outDoc = document.implementation.createHTMLDocument('');
  const container = outDoc.createElement('div');

  Array.from(parsed.body.childNodes).forEach((child) => {
    const cleanChild = sanitizeNode(child, outDoc);
    if (cleanChild) container.appendChild(cleanChild);
  });

  return container.innerHTML;
}
