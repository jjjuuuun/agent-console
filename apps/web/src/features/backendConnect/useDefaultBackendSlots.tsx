import { useCallback, useMemo, useState, type ReactNode } from "react";
import type { BackendDescriptor } from "@agent-console/contracts";
import { Button, useToast } from "@agent-console/ui";
import { resolveTone, type CardState } from "../backendReadiness";
import { useSaveDefaultBackend } from "../backendChoice";
import { useBackendConnectMessages } from "./messages";
import "./backendConnect.css";

export interface DefaultBackendSlots {
  /** 카드 제목 옆: 기본 백엔드 카드에 [기본] 칩 */
  titleExtra: (backend: BackendDescriptor) => ReactNode;
  /** 카드 아래: 기본이 없을 때 로그인·연결 테스트에 성공한 카드에 [이 백엔드를 기본 실행 백엔드로 쓰기] */
  extra: (backend: BackendDescriptor, state: CardState) => ReactNode;
}

/** 이 카드가 쓸 수 있는 상태인가: 연결 테스트 통과 또는 준비 상태 톤 ok(구독 로그인 성공 뒤 다시 점검한 결과). */
export function isCardReady(state: CardState): boolean {
  return state.probe.result?.ok === true || resolveTone(state.readiness?.tone) === "ok";
}

function UseDefaultButton({ backendId, onPick }: { backendId: string; onPick?: ((id: string) => void) | undefined }) {
  const m = useBackendConnectMessages();
  const save = useSaveDefaultBackend();
  const toast = useToast();
  const [busy, setBusy] = useState(false);
  const run = useCallback(() => {
    if (onPick !== undefined) {
      onPick(backendId);
      return;
    }
    setBusy(true);
    save(backendId).then(
      () => toast({ tone: "success", text: m.defaultSaved }),
      () => toast({ tone: "danger", text: m.defaultSaveFailed }),
    ).finally(() => setBusy(false));
  }, [save, backendId, toast, m, onPick]);
  return (
    <div className="app-bc-usedefault">
      <Button size="sm" variant="primary" onClick={run} disabled={busy} data-testid={`use-default-backend-${backendId}`}>{m.useDefault}</Button>
      <span className="app-muted app-bc-usedefault-note">{m.useDefaultNote}</span>
    </div>
  );
}

/**
 * 백엔드 카드의 "기본" 칩과 [기본으로 쓰기] 단추. 연결 모달과 설정 › 에이전트 기본값이 같이 쓴다.
 * `onPick`을 주면(폼 초안을 고치는 화면) 저장 대신 그 콜백만 부른다. 기본 백엔드가 이미 있으면 단추는 없다. 자동 지정은 하지 않는다(사용자가 눌러야 저장).
 */
export function useDefaultBackendSlots(defaultBackendId: string | undefined, onPick?: (backendId: string) => void): DefaultBackendSlots {
  const m = useBackendConnectMessages();
  return useMemo(
    () => ({
      titleExtra: (b) => (b.id === defaultBackendId ? <span className="app-bc-default" title={m.defaultTip}>{m.default}</span> : null),
      extra: (b, state) => (defaultBackendId === undefined && isCardReady(state) ? <UseDefaultButton backendId={b.id} onPick={onPick} /> : null),
    }),
    [defaultBackendId, m, onPick],
  );
}
