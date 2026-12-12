/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR World — Same-Origin Website AR DOM Interaction Bridge
 *
 * Translates AR fingertip cursor hover, pinch press/release, two-finger scroll,
 * horizontal carousel/tab swipe, and AR Virtual Keyboard input directly onto the
 * real embedded Veylentra DOM inside the same-origin AR iframe.
 */

export interface ArSurfaceHitInfo {
  element: HTMLElement;
  interactiveTarget: HTMLElement | null;
  rect: { left: number; top: number; width: number; height: number };
  tagName: string;
  label: string;
  isEditable: boolean;
  isPassword: boolean;
  isRange: boolean;
}

const INTERACTIVE_SELECTOR = [
  'button',
  'a[href]',
  'input',
  'textarea',
  'select',
  'summary',
  'label',
  '[role="button"]',
  '[role="tab"]',
  '[role="menuitem"]',
  '[role="option"]',
  '[role="checkbox"]',
  '[role="switch"]',
  '[role="slider"]',
  '[contenteditable="true"]',
  '[tabindex]:not([tabindex="-1"])',
].join(', ');

export function isEditableWebsiteElement(el: Element | null): el is HTMLElement {
  if (!el || !(el instanceof HTMLElement)) return false;
  if (el instanceof HTMLTextAreaElement) return !el.readOnly && !el.disabled;
  if (el instanceof HTMLInputElement) {
    const nonTextTypes = new Set(['button', 'submit', 'reset', 'checkbox', 'radio', 'range', 'file', 'color', 'hidden']);
    return !nonTextTypes.has((el.type || 'text').toLowerCase()) && !el.readOnly && !el.disabled;
  }
  return el.isContentEditable || el.getAttribute('contenteditable') === 'true';
}

function getElementLabel(el: HTMLElement): string {
  const aria = el.getAttribute('aria-label') || el.getAttribute('title') || el.getAttribute('placeholder');
  if (aria && aria.trim()) return aria.trim().slice(0, 48);
  const text = (el.textContent || '').replace(/\s+/g, ' ').trim();
  if (text) return text.slice(0, 48);
  return el.tagName.toLowerCase();
}

export function hitTestArSurface(
  iframeDoc: Document,
  localX: number,
  localY: number
): ArSurfaceHitInfo | null {
  try {
    const winW = iframeDoc.documentElement?.clientWidth || 800;
    const winH = iframeDoc.documentElement?.clientHeight || 600;
    const cx = Math.max(0, Math.min(winW - 1, localX));
    const cy = Math.max(0, Math.min(winH - 1, localY));

    const hit = iframeDoc.elementFromPoint(cx, cy) as HTMLElement | null;
    if (!hit) return null;

    const interactiveTarget = (hit.closest?.(INTERACTIVE_SELECTOR) as HTMLElement | null) || null;
    const targetForRect = interactiveTarget || hit;
    const rawRect = targetForRect.getBoundingClientRect();

    return {
      element: hit,
      interactiveTarget,
      rect: {
        left: rawRect.left,
        top: rawRect.top,
        width: rawRect.width,
        height: rawRect.height,
      },
      tagName: targetForRect.tagName.toLowerCase(),
      label: getElementLabel(targetForRect),
      isEditable: isEditableWebsiteElement(targetForRect),
      isPassword:
        targetForRect instanceof HTMLInputElement && (targetForRect.type || '').toLowerCase() === 'password',
      isRange:
        targetForRect instanceof HTMLInputElement && (targetForRect.type || '').toLowerCase() === 'range',
    };
  } catch {
    return null;
  }
}

export function dispatchHoverToIframe(
  iframeDoc: Document,
  iframeWin: Window,
  localX: number,
  localY: number,
  lastHoveredRef: { current: HTMLElement | null }
): ArSurfaceHitInfo | null {
  const hit = hitTestArSurface(iframeDoc, localX, localY);
  const nextTarget = hit?.interactiveTarget || hit?.element || null;

  try {
    if (lastHoveredRef.current && lastHoveredRef.current !== nextTarget) {
      try {
        lastHoveredRef.current.dispatchEvent(
          new iframeWin.MouseEvent('mouseout', { bubbles: true, cancelable: true, clientX: localX, clientY: localY })
        );
      } catch {
        // Ignore detached target
      }
    }

    if (nextTarget) {
      if (lastHoveredRef.current !== nextTarget) {
        nextTarget.dispatchEvent(
          new iframeWin.MouseEvent('mouseover', { bubbles: true, cancelable: true, clientX: localX, clientY: localY })
        );
      }
      nextTarget.dispatchEvent(
        new iframeWin.MouseEvent('mousemove', { bubbles: true, cancelable: true, clientX: localX, clientY: localY })
      );
    }
    lastHoveredRef.current = nextTarget;
  } catch {
    // Cross-browser event fallback silently ignored
  }

  return hit;
}

export function activateRealElement(
  iframeDoc: Document,
  iframeWin: Window,
  localX: number,
  localY: number
): { hit: ArSurfaceHitInfo | null; focusedInput: HTMLElement | null } {
  const hit = hitTestArSurface(iframeDoc, localX, localY);
  if (!hit) return { hit: null, focusedInput: null };

  const target = hit.interactiveTarget || hit.element;

  try {
    // Handle slider dragging/clicking proportionally
    if (hit.isRange && target instanceof HTMLInputElement) {
      const rect = target.getBoundingClientRect();
      const ratio = rect.width > 0 ? Math.max(0, Math.min(1, (localX - rect.left) / rect.width)) : 0.5;
      const min = Number(target.min || 0);
      const max = Number(target.max || 100);
      const step = Number(target.step || 1);
      const raw = min + ratio * (max - min);
      const snapped = step > 0 ? Math.round(raw / step) * step : raw;
      dispatchNativeTextValue(target, String(Number(snapped.toFixed(4))));
    }

    const commonOpts = {
      bubbles: true,
      cancelable: true,
      view: iframeWin,
      clientX: localX,
      clientY: localY,
      button: 0,
    };

    target.dispatchEvent(new iframeWin.MouseEvent('pointerdown', commonOpts));
    target.dispatchEvent(new iframeWin.MouseEvent('mousedown', commonOpts));
    target.focus?.();
    target.dispatchEvent(new iframeWin.MouseEvent('pointerup', commonOpts));
    target.dispatchEvent(new iframeWin.MouseEvent('mouseup', commonOpts));

    if (typeof target.click === 'function') {
      target.click();
    } else {
      target.dispatchEvent(new iframeWin.MouseEvent('click', commonOpts));
    }

    if (hit.isEditable) {
      return { hit, focusedInput: target };
    }
  } catch {
    // Ignore detached target click errors
  }

  return { hit, focusedInput: null };
}

export function scrollEmbeddedWebsiteAtPoint(
  iframeDoc: Document,
  iframeWin: Window,
  localX: number,
  localY: number,
  deltaY: number
): boolean {
  if (Math.abs(deltaY) < 0.5) return false;
  try {
    const startEl = iframeDoc.elementFromPoint(localX, localY) as HTMLElement | null;
    let cur: HTMLElement | null = startEl;
    while (cur && cur !== iframeDoc.body && cur !== iframeDoc.documentElement) {
      const style = iframeWin.getComputedStyle(cur);
      const overflowY = style.overflowY;
      if (
        (overflowY === 'auto' || overflowY === 'scroll' || overflowY === 'overlay') &&
        cur.scrollHeight > cur.clientHeight + 2
      ) {
        const before = cur.scrollTop;
        cur.scrollTop += deltaY;
        if (Math.abs(cur.scrollTop - before) > 0.5) {
          return true;
        }
      }
      cur = cur.parentElement;
    }

    // Fallback: look for Veylentra main scroll container when pointer is near header/edges
    const mainScroller = iframeDoc.querySelector('main, [class*="overflow-y-auto"]') as HTMLElement | null;
    if (mainScroller && mainScroller.scrollHeight > mainScroller.clientHeight + 2) {
      const before = mainScroller.scrollTop;
      mainScroller.scrollTop += deltaY;
      if (Math.abs(mainScroller.scrollTop - before) > 0.5) {
        return true;
      }
    }

    iframeWin.scrollBy({ top: deltaY, behavior: 'auto' });
    return true;
  } catch {
    return false;
  }
}

export function swipeEmbeddedWebsiteHorizontally(
  iframeDoc: Document,
  iframeWin: Window,
  localX: number,
  localY: number,
  direction: 'left' | 'right'
): boolean {
  const dirNum = direction === 'right' ? 1 : -1;
  try {
    const startEl = iframeDoc.elementFromPoint(localX, localY) as HTMLElement | null;
    let cur: HTMLElement | null = startEl;
    while (cur && cur !== iframeDoc.body && cur !== iframeDoc.documentElement) {
      const style = iframeWin.getComputedStyle(cur);
      if (
        (style.overflowX === 'auto' || style.overflowX === 'scroll') &&
        cur.scrollWidth > cur.clientWidth + 4
      ) {
        cur.scrollBy({ left: -dirNum * 260, behavior: 'smooth' });
        return true;
      }
      cur = cur.parentElement;
    }

    // Fallback: cycle visible tablists when swiping inside tab content
    const tabList = startEl?.closest?.('[role="tablist"]') || iframeDoc.querySelector('[role="tablist"]');
    if (tabList) {
      const tabs = Array.from(tabList.querySelectorAll('[role="tab"]')) as HTMLElement[];
      if (tabs.length > 1) {
        const curIdx = tabs.findIndex((t) => t.getAttribute('aria-selected') === 'true');
        const nextIdx = curIdx >= 0 ? (curIdx + dirNum + tabs.length) % tabs.length : 0;
        tabs[nextIdx]?.click();
        return true;
      }
    }
  } catch {
    // Ignore
  }
  return false;
}

export function dispatchNativeTextValue(
  el: HTMLInputElement | HTMLTextAreaElement,
  nextVal: string
): void {
  const ownerWin = el.ownerDocument?.defaultView || window;
  const proto =
    el instanceof ownerWin.HTMLTextAreaElement || el.tagName === 'TEXTAREA'
      ? ownerWin.HTMLTextAreaElement.prototype
      : ownerWin.HTMLInputElement.prototype;
  const setter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;
  if (setter) {
    setter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }
  el.dispatchEvent(new ownerWin.Event('input', { bubbles: true }));
  el.dispatchEvent(new ownerWin.Event('change', { bubbles: true }));
}

export function applyVirtualKeyToInputElement(
  el: HTMLElement | null,
  key: string,
  shiftActive: boolean
): boolean {
  if (!el) return false;
  const ownerWin = el.ownerDocument?.defaultView || window;

  try {
    el.focus?.();
  } catch {
    // Ignore focus denial
  }

  if (el instanceof ownerWin.HTMLInputElement || el instanceof ownerWin.HTMLTextAreaElement || el.tagName === 'INPUT' || el.tagName === 'TEXTAREA') {
    const inputEl = el as HTMLInputElement | HTMLTextAreaElement;
    const cur = inputEl.value ?? '';

    let selStart = cur.length;
    let selEnd = cur.length;
    try {
      if (typeof inputEl.selectionStart === 'number' && typeof inputEl.selectionEnd === 'number') {
        selStart = inputEl.selectionStart;
        selEnd = inputEl.selectionEnd;
      }
    } catch {
      // Email/number inputs can throw on selectionStart in some browsers
    }

    if (key === 'CLEAR') {
      dispatchNativeTextValue(inputEl, '');
      return true;
    }

    if (key === 'BACKSPACE') {
      if (selEnd > selStart) {
        const next = cur.slice(0, selStart) + cur.slice(selEnd);
        dispatchNativeTextValue(inputEl, next);
        try {
          inputEl.setSelectionRange(selStart, selStart);
        } catch {
          // Ignore
        }
      } else if (selStart > 0) {
        const next = cur.slice(0, selStart - 1) + cur.slice(selStart);
        dispatchNativeTextValue(inputEl, next);
        try {
          inputEl.setSelectionRange(selStart - 1, selStart - 1);
        } catch {
          // Ignore
        }
      }
      return true;
    }

    if (key === 'ENTER') {
      if (inputEl.tagName === 'TEXTAREA') {
        const next = cur.slice(0, selStart) + '\n' + cur.slice(selEnd);
        dispatchNativeTextValue(inputEl, next);
        try {
          inputEl.setSelectionRange(selStart + 1, selStart + 1);
        } catch {
          // Ignore
        }
        return true;
      }
      inputEl.dispatchEvent(new ownerWin.KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      inputEl.dispatchEvent(new ownerWin.KeyboardEvent('keypress', { key: 'Enter', code: 'Enter', bubbles: true }));
      inputEl.dispatchEvent(new ownerWin.KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      if (inputEl.form && typeof inputEl.form.requestSubmit === 'function') {
        inputEl.form.requestSubmit();
      }
      return true;
    }

    const inserted = key === 'SPACE' ? ' ' : shiftActive ? key.toUpperCase() : key;
    const next = cur.slice(0, selStart) + inserted + cur.slice(selEnd);
    dispatchNativeTextValue(inputEl, next);
    try {
      const nextCaret = selStart + inserted.length;
      inputEl.setSelectionRange(nextCaret, nextCaret);
    } catch {
      // Ignore
    }
    return true;
  }

  // Contenteditable support
  if (el.isContentEditable || el.getAttribute('contenteditable') === 'true') {
    const doc = el.ownerDocument;
    if (key === 'BACKSPACE') {
      doc.execCommand?.('delete', false);
      return true;
    }
    if (key === 'ENTER') {
      doc.execCommand?.('insertParagraph', false);
      return true;
    }
    const ch = key === 'SPACE' ? ' ' : shiftActive ? key.toUpperCase() : key;
    doc.execCommand?.('insertText', false, ch);
    return true;
  }

  return false;
}
