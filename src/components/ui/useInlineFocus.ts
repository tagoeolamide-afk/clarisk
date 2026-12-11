// Keyboard focus for inline forms that replace the button that opened them (Edit findings, Add note, Edit
// permissions). Opening moves focus to the form; closing (Save or Cancel) puts it back on the trigger, so a
// keyboard or screen-reader user is never dropped at the top of the page. Nothing happens on the first render.
import { useEffect, useRef } from 'react';

export function useInlineFocus(open: boolean, key: string) {
  const first = useRef(true);
  useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    const target = open ? `[data-inline-form="${key}"]` : `[data-inline-trigger="${key}"]`;
    requestAnimationFrame(() => {
      const el = document.querySelector<HTMLElement>(target);
      if (!el) return;
      // A form container takes focus on its first field; a trigger takes it itself.
      const field = el.matches('input,textarea,button,select,[tabindex]') ? el : el.querySelector<HTMLElement>('textarea,input,select,button,[tabindex]');
      (field ?? el).focus();
    });
  }, [open, key]);
}
