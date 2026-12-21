// Shared DOM helper: builds an element from a tag, attrs (text / on* / attributes) and child nodes.
export function el(tag, attrs = {}, children = []) {
  const node = document.createElement(tag);
  Object.keys(attrs || {}).forEach((k) => {
    if (k === 'text') node.textContent = attrs[k];
    else if (k.startsWith('on')) node.addEventListener(k.slice(2), attrs[k]);
    else node.setAttribute(k, attrs[k]);
  });
  (Array.isArray(children) ? children : [children]).forEach((c) => c && node.appendChild(c));
  return node;
}

// A file picker drawn as the app's own button: the real <input type="file"> sits inside its label,
// visually hidden but still focusable, so it keeps its own keyboard and screen-reader behaviour
// (the label names it, Enter or Space opens the chooser) without the browser's unstyled control.
export function fileButton({ id, text, accept, cls = '' }) {
  const input = el('input', { type: 'file', class: 'visually-hidden', ...(id ? { id } : {}), ...(accept ? { accept } : {}) });
  const label = el('label', { class: 'file-button' + (cls ? ' ' + cls : ''), ...(id ? { for: id } : {}) }, [input, document.createTextNode(text)]);
  return { label, input };
}
