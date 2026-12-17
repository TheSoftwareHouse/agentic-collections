// Generated from inventory.js for `playwright-cli run-code --filename`: the same measurement, run in the page.
async page => page.evaluate(() => (() => {
  // Element inventory of the rendered page, the same script on the board and on the app.
  // Every visible landmark, heading, control, text-bearing element and painted or gapped
  // container (`box`), keyed by role and accessible name (or text), with its box and the
  // computed styles a reviewer compares.
  const ROLE = {
    header: 'banner', nav: 'navigation', main: 'main', aside: 'complementary', footer: 'contentinfo',
    form: 'form', dialog: 'dialog', button: 'button', a: 'link', select: 'combobox', textarea: 'textbox',
    h1: 'heading', h2: 'heading', h3: 'heading', h4: 'heading', h5: 'heading', h6: 'heading',
    ul: 'list', ol: 'list', li: 'listitem', img: 'img', label: 'label', output: 'status',
  };
  const inputRole = (el) => ({ checkbox: 'checkbox', radio: 'radio', search: 'searchbox', range: 'slider', submit: 'button', button: 'button' }[el.type] || 'textbox');
  const roleOf = (el) => el.getAttribute('role') || (el.tagName === 'INPUT' ? inputRole(el) : ROLE[el.tagName.toLowerCase()]) || null;
  const clean = (s) => (s || '').replace(/\s+/g, ' ').trim().slice(0, 80);
  // Landmarks and other containers are named only by an explicit name: their text is their children's.
  const CONTAINER = new Set(['banner', 'navigation', 'main', 'complementary', 'contentinfo', 'form', 'dialog', 'list', 'region', 'group', 'toolbar', 'tablist', 'menu', 'menubar', 'radiogroup']);
  // Roles whose text styling is read at the element that holds their first visible text.
  const TYPED = new Set(['button', 'link', 'heading', 'tab', 'menuitem', 'option', 'label', 'status', 'alert', 'cell', 'columnheader', 'listitem']);
  const explicitName = (el) => {
    if (el.getAttribute('aria-label')) return clean(el.getAttribute('aria-label'));
    const by = el.getAttribute('aria-labelledby');
    if (by) return clean(by.split(/\s+/).map((id) => document.getElementById(id)?.innerText || '').join(' '));
    return '';
  };
  const nameOf = (el, role) => {
    const explicit = explicitName(el);
    if (explicit || CONTAINER.has(role)) return explicit;
    if (el.labels && el.labels.length) return clean(el.labels[0].innerText);
    if (el.tagName === 'IMG') return clean(el.alt);
    if (el.placeholder) return clean(el.placeholder);
    return clean(el.innerText);
  };
  const visible = (el) => {
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    return r.width > 0 && r.height > 0 && s.visibility !== 'hidden' && s.display !== 'none' && Number(s.opacity) > 0;
  };
  const ownText = (el) => [...el.childNodes].some((n) => n.nodeType === 3 && n.textContent.trim());
  // A role-less element that holds no text of its own is still listed as a `box` when it paints
  // something (background, border, shadow) or lays out children with a gap: a card's frame is a
  // design fact even when all its text sits in children. Boxes inside a control, link, heading or
  // label are part of that element, and a box with no text inside has no stable label.
  const INSIDE = 'button, a, h1, h2, h3, h4, h5, h6, label, select, textarea, [role="button"], [role="link"], [role="heading"], [role="tab"], [role="menuitem"], [role="option"]';
  const isBox = (el) => {
    if (el.closest(INSIDE)) return false;
    const s = getComputedStyle(el);
    const background = (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent') || s.backgroundImage !== 'none';
    const border = ['Top', 'Right', 'Bottom', 'Left'].some((k) => s[`border${k}Style`] !== 'none' && parseFloat(s[`border${k}Width`]) > 0);
    const spaced = /flex|grid/.test(s.display) && (parseFloat(s.rowGap) > 0 || parseFloat(s.columnGap) > 0);
    return background || border || s.boxShadow !== 'none' || spaced;
  };
  const pick = (el) => {
    const role = roleOf(el);
    if (role && role !== 'label') return true;
    return ownText(el) || isBox(el);
  };
  // A box is named by the first visible heading inside it, else by its text.
  const boxName = (el) => clean(([...el.querySelectorAll('h1, h2, h3, h4, h5, h6, [role="heading"]')].find(visible) || el).innerText).slice(0, 40);
  // A text field's visible box is often a wrapper that paints the border and background.
  const paints = (n) => { const s = getComputedStyle(n); return parseFloat(s.borderTopWidth) > 0 || parseFloat(s.borderBottomWidth) > 0 || (s.backgroundColor !== 'rgba(0, 0, 0, 0)' && s.backgroundColor !== 'transparent'); };
  const fieldBox = (el) => {
    if (!['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName) || ['checkbox', 'radio'].includes(el.type)) return null;
    for (let n = el, hops = 0; n && hops < 4; n = n.parentElement, hops += 1) {
      if (!paints(n)) continue;
      const r = n.getBoundingClientRect(); const s = getComputedStyle(n);
      return { rect: { x: Math.round(r.x * 10) / 10, y: Math.round((r.y + scrollY) * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 }, background: s.backgroundColor, radius: s.borderRadius, padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].join(' '), border: ['Top', 'Right', 'Bottom', 'Left'].map((k) => (s[`border${k}Style`] === 'none' || parseFloat(s[`border${k}Width`]) === 0 ? 'none' : `${s[`border${k}Width`]} ${s[`border${k}Style`]} ${s[`border${k}Color`]}`)).join(' | ') };
    }
    return null;
  };
  const firstTextHolder = (el) => {
    const w = document.createTreeWalker(el, NodeFilter.SHOW_TEXT, { acceptNode: (n) => (n.textContent.trim() && n.parentElement && visible(n.parentElement) ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_SKIP) });
    const n = w.nextNode();
    return n ? n.parentElement : null;
  };
  // A text element that is the whole label of the control or heading around it is that control's text.
  const labelOfAncestor = (el) => {
    const t = clean(el.innerText);
    for (let n = el.parentElement, hops = 0; n && hops < 4; n = n.parentElement, hops += 1) {
      const role = roleOf(n);
      if (role && TYPED.has(role) && role !== 'listitem') return clean(n.innerText) === t;
      if (role) return false;
    }
    return false;
  };
  const family = (f) => f.split(',')[0].replace(/["']/g, '').trim().replace(/^__(.+?)_[0-9a-f]{4,}(_Fallback_[0-9a-f]+)?$/, '$1');
  const out = [];
  const seen = new Map();
  for (const el of document.body.querySelectorAll('*')) {
    if (['SCRIPT', 'STYLE', 'NOSCRIPT', 'TEMPLATE', 'SVG', 'PATH'].includes(el.tagName.toUpperCase())) continue;
    if (!pick(el) || !visible(el)) continue;
    const role = roleOf(el) || (ownText(el) ? 'text' : 'box');
    const name = role === 'text' ? clean([...el.childNodes].filter((n) => n.nodeType === 3).map((n) => n.textContent).join(' ')) : role === 'box' ? boxName(el) : nameOf(el, role);
    if (!name && ['text', 'listitem', 'box'].includes(role)) continue;
    if (role === 'text' && labelOfAncestor(el)) continue;
    const isField = ['INPUT', 'TEXTAREA', 'SELECT'].includes(el.tagName);
    const typeEl = role === 'text' || isField ? el : TYPED.has(role) ? firstTextHolder(el) : null;
    const key = `${role}:${name}`;
    const n = (seen.get(key) || 0) + 1;
    seen.set(key, n);
    const r = el.getBoundingClientRect();
    const s = getComputedStyle(el);
    const ts = getComputedStyle(typeEl || el);
    out.push({
      label: key,
      occurrence: n,
      tag: el.tagName.toLowerCase(),
      fieldBox: fieldBox(el),
      rect: { x: Math.round(r.x * 10) / 10, y: Math.round((r.y + scrollY) * 10) / 10, w: Math.round(r.width * 10) / 10, h: Math.round(r.height * 10) / 10 },
      typed: !!typeEl && !(isField && ['checkbox', 'radio'].includes(el.type)),
      font: { family: family(ts.fontFamily), size: ts.fontSize, weight: ts.fontWeight, lineHeight: ts.lineHeight, letterSpacing: ts.letterSpacing, transform: ts.textTransform },
      color: ts.color,
      background: s.backgroundColor,
      border: ['Top', 'Right', 'Bottom', 'Left'].map((k) => (s[`border${k}Style`] === 'none' || parseFloat(s[`border${k}Width`]) === 0 ? 'none' : `${s[`border${k}Width`]} ${s[`border${k}Style`]} ${s[`border${k}Color`]}`)).join(' | '),
      radius: s.borderRadius,
      shadow: s.boxShadow,
      padding: [s.paddingTop, s.paddingRight, s.paddingBottom, s.paddingLeft].join(' '),
      gap: s.display.includes('flex') || s.display.includes('grid') ? `${s.rowGap} ${s.columnGap}` : null,
      layout: { display: s.display, direction: s.flexDirection, justify: s.justifyContent, align: s.alignItems, columns: s.display.includes('grid') ? s.gridTemplateColumns : null },
      state: { disabled: el.disabled === true || el.getAttribute('aria-disabled') === 'true', checked: el.checked === true || el.getAttribute('aria-checked') === 'true', expanded: el.getAttribute('aria-expanded') },
    });
  }
  const page = { width: innerWidth, scrollWidth: document.documentElement.scrollWidth, scrollHeight: document.documentElement.scrollHeight, title: document.title };
  return JSON.stringify({ page, elements: out });
})())
