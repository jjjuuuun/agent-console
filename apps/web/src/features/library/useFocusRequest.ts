import { useCallback, useEffect, useRef, useState } from "react";

/**
 * 같은 폼 안의 다른 칸으로 초점을 옮기는 요청(`LayerForm`의 `focusPath`로 넘긴다).
 * 바깥에서 준 `external`이 있으면 그 값이 이기고, `request(path)`는 같은 경로를 다시 눌러도 다시 동작한다.
 * 접힌 고급 영역은 폼이 펼친다.
 */
export function useFocusRequest(external?: string | null): { focusPath: string | null | undefined; request: (path: string) => void } {
  const [local, setLocal] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  useEffect(() => () => clearTimeout(timer.current), []);
  const request = useCallback((path: string) => {
    setLocal(null);
    clearTimeout(timer.current);
    timer.current = setTimeout(() => setLocal(path), 0);
  }, []);
  return { focusPath: external ? external : local, request };
}
