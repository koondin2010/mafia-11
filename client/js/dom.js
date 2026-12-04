// 작은 DOM 헬퍼. 사용자 입력 텍스트는 반드시 textContent로만 넣는다(= HTML 이스케이프).

export const $ = (id) => document.getElementById(id);

/**
 * el('div', { class: 'a', onclick: fn }, '텍스트', childNode)
 * 문자열 자식은 텍스트 노드로 들어가므로 HTML로 해석되지 않는다.
 */
export function el(tag, attrs = {}, ...children) {
  const node = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs ?? {})) {
    if (v === undefined || v === null || v === false) continue;
    if (k.startsWith('on') && typeof v === 'function') node.addEventListener(k.slice(2), v);
    else if (k === 'class') node.className = v;
    else if (k === 'style' && typeof v === 'object') Object.assign(node.style, v);
    else if (k in node && typeof v !== 'string') node[k] = v;
    else node.setAttribute(k, v === true ? '' : v);
  }
  for (const c of children.flat()) {
    if (c === null || c === undefined || c === false) continue;
    node.append(c instanceof Node ? c : document.createTextNode(String(c)));
  }
  return node;
}

export function show(node, visible) {
  node.classList.toggle('hidden', !visible);
}
