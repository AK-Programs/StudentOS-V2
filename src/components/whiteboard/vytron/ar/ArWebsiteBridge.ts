/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 *
 * Veylentra AR Website Surface Interaction & Text-Entry Bridge
 *
 * Connects the AR Hand cursor, pinch click, pinch drag, scroll, swipe, and AR Keyboard
 * directly to the real embedded Veylentra website iframe (`/?ar_embed=1`) without bypassing
 * browser same-origin security or using fake interaction layers.
 */

export interface ArTargetHighlight {
  x: number;
  y: number;
  width: number;
  height: number;
  label: string;
  isInput: boolean;
  source: 'hud' | 'website';
}

export interface FocusedInputDescriptor {
  element: HTMLInputElement | HTMLTextAreaElement;
  label: string;
  isPassword: boolean;
  rectInViewport: { top: number; bottom: number };
}

const TEXT_INPUT_TYPES = new Set(['text', 'search', 'email', 'password', 'url', 'tel', 'number', '']);

export function isEditableTextElement(el: Element | null): el is HTMLInputElement | HTMLTextAreaElement {
  if (!el) return false;
  if (el.tagName === 'TEXTAREA') {
    return !(el as HTMLTextAreaElement).readOnly && !(el as HTMLTextAreaElement).disabled;
  }
  if (el.tagName === 'INPUT') {
    const inp = el as HTMLInputElement;
    if (inp.readOnly || inp.disabled) return false;
    return TEXT_INPUT_TYPES.has((inp.type || 'text').toLowerCase());
  }
  return false;
}

export function getReadableElementLabel(el: Element): string {
  const aria = el.getAttribute('aria-label');
  if (aria) return aria;
  if (el instanceof HTMLInputElement || el instanceof HTMLTextAreaElement) {
    return el.placeholder || el.name || el.type || 'Input Field';
  }
  const text = (el.textContent || '').trim().replace(/\s+/g, ' ');
  if (text) return text.slice(0, 40);
  return el.tagName.toLowerCase();
}

export function findInteractiveTargetFromPoint(el: Element | null): HTMLElement | null {
  if (!el) return null;
  const interactive = el.closest(
    'button, a, input, textarea, select, [role="button"], [role="tab"], [role="menuitem"], [data-ar-clickable="true"], label'
  );
  if (interactive && interactive instanceof HTMLElement) {
    return interactive;
  }
  return el instanceof HTMLElement ? el : null;
}

/**
 * Resolves the element beneath normalized viewport coordinates (cursorX, cursorY),
 * transparently piercing into the same-origin Website AR iframe if cursor is over it.
 */
export function hitTestArSurface(params: {
  clientX: number;
  clientY: number;
  iframeEl: HTMLIFrameElement | null;
}): {
  target: HTMLElement | null;
  source: 'hud' | 'website';
  highlight: ArTargetHighlight | null;
} {
  const { clientX, clientY, iframeEl } = params;

  // 1. Check top-level AR HUD / AR Keyboard elements first
  const topEl = document.elementFromPoint(clientX, clientY);
  if (topEl && topEl !== iframeEl) {
    const hudInteractive = topEl.closest(
      '[data-ar-keyboard="true"] button, [data-ar-hud="true"] button, [data-ar-hud="true"] input, [data-ar-hud="true"] select, [data-ar-clickable="true"]'
    );
    if (hudInteractive instanceof HTMLElement) {
      const r = hudInteractive.getBoundingClientRect();
      return {
        target: hudInteractive,
        source: 'hud',
        highlight: {
          x: r.left,
          y: r.top,
          width: r.width,
          height: r.height,
          label: getReadableElementLabel(hudInteractive),
          isInput: isEditableTextElement(hudInteractive),
          source: 'hud',
        },
      };
    }
  }

  // 2. Check embedded same-origin Veylentra website iframe
  if (iframeEl) {
    const iframeRect = iframeEl.getBoundingClientRect();
    const insideIframe =
      clientX >= iframeRect.left &&
      clientX <= iframeRect.right &&
      clientY >= iframeRect.top &&
      clientY <= iframeRect.bottom;

    if (insideIframe) {
      try {
        const doc = iframeEl.contentDocument;
        if (doc) {
          const localX = clientX - iframeRect.left;
          const localY = clientY - iframeRect.top;
          const rawEl = doc.elementFromPoint(localX, localY);
          const interactive = findInteractiveTargetFromPoint(rawEl);
          if (interactive) {
            const tr = interactive.getBoundingClientRect();
            return {
              target: interactive,
              source: 'website',
              highlight: {
                x: iframeRect.left + tr.left,
                y: iframeRect.top + tr.top,
                width: tr.width,
                height: tr.height,
                label: getReadableElementLabel(interactive),
                isInput: isEditableTextElement(interactive),
                source: 'website',
              },
            };
          }
        }
      } catch {
        // Cross-origin boundary guard — never bypass
      }
    }
  }

  return { target: null, source: 'hud', highlight: null };
}

/**
 * Triggers a genuine click / focus / toggle on a real DOM element (button, link, tab, checkbox, select, modal backdrop, input).
 */
export function activateRealElement(
  target: HTMLElement | null,
  clientX: number,
  clientY: number,
  iframeEl: HTMLIFrameElement | null
): { focusedInput: FocusedInputDescriptor | null } {
  if (!target) return { focusedInput: null };

  const ownerWin = target.ownerDocument?.defaultView || window;
  const iframeRect = iframeEl && target.ownerDocument !== document ? iframeEl.getBoundingClientRect() : null;
  const localX = iframeRect ? clientX - iframeRect.left : clientX;
  const localY = iframeRect ? clientY - iframeRect.top : clientY;

  try {
    target.dispatchEvent(
      new ownerWin.PointerEvent('pointerdown', {
        bubbles: true,
        cancelable: true,
        clientX: localX,
        clientY: localY,
      })
    );
    target.dispatchEvent(
      new ownerWin.MouseEvent('mousedown', {
        bubbles: true,
        cancelable: true,
        clientX: localX,
        clientY: localY,
      })
    );
  } catch {}

  if (target instanceof HTMLSelectElement && target.options.length > 0) {
    target.focus();
    const nextIdx = (target.selectedIndex + 1) % target.options.length;
    target.selectedIndex = nextIdx;
    target.dispatchEvent(new Event('change', { bubbles: true }));
    return { focusedInput: null };
  }

  if (isEditableTextElement(target)) {
    target.focus();
    const tr = target.getBoundingClientRect();
    const top = iframeRect ? iframeRect.top + tr.top : tr.top;
    const bottom = iframeRect ? iframeRect.top + tr.bottom : tr.bottom;
    return {
      focusedInput: {
        element: target,
        label: getReadableElementLabel(target),
        isPassword: target instanceof HTMLInputElement && target.type === 'password',
        rectInViewport: { top, bottom },
      },
    };
  }

  try {
    target.dispatchEvent(
      new ownerWin.PointerEvent('pointerup', {
        bubbles: true,
        cancelable: true,
        clientX: localX,
        clientY: localY,
      })
    );
    target.dispatchEvent(
      new ownerWin.MouseEvent('mouseup', {
        bubbles: true,
        cancelable: true,
        clientX: localX,
        clientY: localY,
      })
    );
    target.click();
  } catch {}

  return { focusedInput: null };
}

/**
 * Scrolls the nearest scrollable container inside the embedded website iframe (or its main window).
 */
export function scrollEmbeddedWebsiteAtPoint(
  iframeEl: HTMLIFrameElement | null,
  clientX: number,
  clientY: number,
  deltaY: number
): boolean {
  if (!iframeEl || Math.abs(deltaY) < 0.5) return false;
  try {
    const doc = iframeEl.contentDocument;
    const win = iframeEl.contentWindow;
    if (!doc || !win) return false;

    const rect = iframeEl.getBoundingClientRect();
    const lx = Math.max(0, Math.min(rect.width - 1, clientX - rect.left));
    const ly = Math.max(0, Math.min(rect.height - 1, clientY - rect.top));
    let el = doc.elementFromPoint(lx, ly);

    while (el && el !== doc.documentElement) {
      if (el instanceof HTMLElement) {
        const style = win.getComputedStyle(el);
        const canScroll =
          (style.overflowY === 'auto' || style.overflowY === 'scroll') &&
          el.scrollHeight > el.clientHeight + 2;
        if (canScroll) {
          el.scrollTop += deltaY;
          return true;
        }
      }
      el = el.parentElement;
    }

    win.scrollBy({ top: deltaY, behavior: 'auto' });
    return true;
  } catch {
    return false;
  }
}

/**
 * Dispatches real React-compatible value mutation into an HTMLInputElement or HTMLTextAreaElement.
 */
export function applyVirtualKeyToInputElement(
  el: HTMLInputElement | HTMLTextAreaElement,
  key: string
): void {
  const isTextArea = el.tagName === 'TEXTAREA';
  const proto = isTextArea ? HTMLTextAreaElement.prototype : HTMLInputElement.prototype;
  const nativeSetter = Object.getOwnPropertyDescriptor(proto, 'value')?.set;

  const currentVal = el.value ?? '';
  const start = el.selectionStart ?? currentVal.length;
  const end = el.selectionEnd ?? currentVal.length;

  let nextVal = currentVal;
  let nextCaret = start;

  if (key === 'BACKSPACE') {
    if (start !== end) {
      nextVal = currentVal.slice(0, start) + currentVal.slice(end);
      nextCaret = start;
    } else if (start > 0) {
      nextVal = currentVal.slice(0, start - 1) + currentVal.slice(start);
      nextCaret = start - 1;
    }
  } else if (key === 'ENTER') {
    if (isTextArea) {
      nextVal = currentVal.slice(0, start) + '\n' + currentVal.slice(end);
      nextCaret = start + 1;
    } else {
      // Submit closest form if present
      const form = el.form;
      el.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', code: 'Enter', bubbles: true }));
      el.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter', code: 'Enter', bubbles: true }));
      if (form) {
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      }
      return;
    }
  } else {
    nextVal = currentVal.slice(0, start) + key + currentVal.slice(end);
    nextCaret = start + key.length;
  }

  if (nativeSetter) {
    nativeSetter.call(el, nextVal);
  } else {
    el.value = nextVal;
  }

  try {
    el.setSelectionRange(nextCaret, nextCaret);
  } catch {}

  el.dispatchEvent(new Event('input', { bubbles: true }));
  el.dispatchEvent(new Event('change', { bubbles: true }));
}
