import { QueryClientProvider } from "@tanstack/react-query";
import { cleanup, fireEvent, render, screen, waitFor } from "@testing-library/react";
import { afterEach, describe, expect, it, vi } from "vitest";
import type { BackendDescriptor } from "@agent-console/contracts";
import type { ProvenanceLayer } from "@agent-console/schema-form";
import { ApiProvider } from "../../app/ApiContext";
import { createAppQueryClient } from "../../app/queries";
import { AppI18nProvider } from "../../i18n/AppI18n";
import { createFakeClients } from "../../testing/fakes";
import { createTestAppI18n } from "../../testing/TestI18n";
import { AgentSettingsForm, type AgentSettingsFormProps } from "./AgentSettingsForm";

afterEach(cleanup);
const LONG = { timeout: 15_000 };

// 백엔드·층 이름은 전부 임의 값이다.
const BACKENDS = [{ id: "be-a", title: "백엔드 에이" }, { id: "be-b", title: "백엔드 비" }] as BackendDescriptor[];
const LAYERS: ProvenanceLayer[] = [
  { id: "common", label: "공통 층" },
  { id: "own", label: "이 층" },
];

function mount(props: Partial<AgentSettingsFormProps> = {}, language = "ko") {
  const { clients } = createFakeClients({
    listBackends: vi.fn(async () => BACKENDS),
    getBackendModelCatalog: vi.fn(async (id: string) => ({ backend_id: id, models: [{ id: "acct-m", sources: ["discovered"] }], discovery: { state: "ok", fetched_at: Date.now() / 1000 } })),
  });
  render(
    <AppI18nProvider i18n={createTestAppI18n(language)}>
      <QueryClientProvider client={createAppQueryClient({ retry: false })}>
        <ApiProvider clients={clients}>
          <AgentSettingsForm value={{}} onChange={() => {}} layers={LAYERS} editLayerId="own" backendId={null} idPrefix="t-form" {...props} />
        </ApiProvider>
      </QueryClientProvider>
    </AppI18nProvider>,
  );
  return clients;
}
const backendSelect = async () => (await screen.findByLabelText(/실행 백엔드|Execution backend|Backend/, {}, LONG)) as HTMLSelectElement;

describe("에이전트 설정 폼: 실행 백엔드 칸", () => {
  it("실행 백엔드 칸이 모델 칸보다 앞(위)에 있고 둘 다 같은 영역에 보인다", async () => {
    mount();
    const backend = await backendSelect();
    const model = await screen.findByLabelText(/^모델$/, {}, LONG);
    expect(backend.compareDocumentPosition(model) & Node.DOCUMENT_POSITION_FOLLOWING).toBeTruthy();
    expect(backend.closest("details")).toBeNull();
  });

  it("상속 값이 기준값에 있으면 칸이 그 백엔드 이름을 읽기 전용으로 보이고 출처 층을 적는다(값은 이 층에 없다)", async () => {
    const onChange = vi.fn();
    mount({ baseValue: { backend: "be-a" }, provenance: { "/backend": "common" }, backendId: "be-a", onChange });
    const backend = await backendSelect();
    await waitFor(() => expect(backend.selectedOptions[0]?.textContent).toBe("백엔드 에이"), LONG);
    expect(backend.closest(".ac-sf-prov-row, [data-ac-sf-row], div")?.parentElement?.textContent).toContain("공통 층");
    expect(onChange).not.toHaveBeenCalled();
  });

  it("기준값에 없는데 유효 백엔드가 있으면 비움 항목이 '상속: 이름 (출처 층)'이고 값은 비워 둔다", async () => {
    mount({ baseValue: {}, provenance: { "/backend": "common" }, backendId: "be-a" });
    const backend = await backendSelect();
    expect(backend.value).toBe("");
    await waitFor(() => expect(backend.querySelector("option")?.textContent).toBe("상속: 백엔드 에이 (공통 층)"), LONG);
  });

  it("출처 층을 모르면 '상속: 이름'만 보인다", async () => {
    mount({ backendId: "be-a" });
    const backend = await backendSelect();
    await waitFor(() => expect(backend.querySelector("option")?.textContent).toBe("상속: 백엔드 에이"), LONG);
  });

  it("이 층에서 정했으면 상속 표시가 없다", async () => {
    mount({ value: { backend: "be-b" }, baseValue: { backend: "be-a" }, provenance: { "/backend": "common" }, backendId: "be-b" });
    const backend = await backendSelect();
    expect(backend.value).toBe("be-b");
    expect(backend.querySelector("option")?.textContent).not.toContain("상속");
  });

  it("유효 백엔드가 없으면 모델 칸 아래 안내와 [실행 백엔드 고르기]가 나오고, 누르면 실행 백엔드 칸으로 초점이 간다", async () => {
    mount();
    const note = await screen.findByTestId("model-no-backend", {}, LONG);
    expect(note.textContent).toContain("실행 백엔드를 고르면 그 계정의 모델을 가져옵니다.");
    fireEvent.click(screen.getByRole("button", { name: "실행 백엔드 고르기" }));
    const backend = await backendSelect();
    await waitFor(() => expect(document.activeElement).toBe(backend), LONG);
  });

  it("유효 백엔드가 있으면 안내가 없다", async () => {
    mount({ backendId: "be-a" });
    await backendSelect();
    expect(screen.queryByTestId("model-no-backend")).toBeNull();
  });

  it("영어로 바꾸면 안내·링크·상속 문구가 영어다", async () => {
    mount({}, "en");
    const note = await screen.findByTestId("model-no-backend", {}, LONG);
    expect(note.textContent).toContain("Choose an execution backend to fetch your account's models.");
    expect(screen.getByRole("button", { name: "Choose backend" })).toBeTruthy();
    cleanup();
    mount({ baseValue: {}, provenance: { "/backend": "common" }, backendId: "be-a" }, "en");
    const backend = await backendSelect();
    await waitFor(() => expect(backend.querySelector("option")?.textContent).toBe("Inherited: 백엔드 에이 (from 공통 층)"), LONG);
  });
});
