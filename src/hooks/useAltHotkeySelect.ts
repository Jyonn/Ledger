import { useEffect } from "react";

/**
 * 让原生 <select> 在「展开下拉」时支持 Alt + a/b/c… 快速定位选项。
 * 用法：
 *   const ref = useRef<HTMLSelectElement>(null);
 *   const options = [{ value, label, hotkey?: 'a'|'b'|... }];
 *   useAltHotkeySelect(ref, options);
 */
export function useAltHotkeySelect(
    ref: React.RefObject<HTMLSelectElement>,
    options: { value: string; label: string; hotkey?: string }[]
) {
    useEffect(() => {
        function onKey(e: KeyboardEvent) {
            const el = ref.current;
            if (!el) return;
            if (document.activeElement !== el) return;

            const k = e.key.toLowerCase();
            if (!e.altKey || k.length !== 1 || k < "a" || k > "z") return;

            const hit = options.find((o) => o.hotkey === k);
            if (hit) {
                e.preventDefault();
                e.stopPropagation();
                el.value = hit.value;
                el.dispatchEvent(new Event("change", { bubbles: true }));
            }
        }

        // capture=true 可以在某些浏览器下先于 select 默认处理执行
        window.addEventListener("keydown", onKey, { capture: true });
        return () =>
            window.removeEventListener("keydown", onKey, { capture: true } as any);
    }, [ref, options]);
}
