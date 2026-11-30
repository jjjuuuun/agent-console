import { useCallback, useMemo } from "react";
import { contractsSchema, getContractSchema } from "@agent-console/contracts";
import type { FormError, ProvenanceLayer, UiSchema } from "@agent-console/schema-form";
import { setAt } from "../../lib/jsonPointer";
import { enumValues, pickProperties, type SchemaNode } from "../../lib/schemaTools";
import { LayerForm, useBackends, useResourceList, useResourceTypes, agentSchemaForBackend, buildAgentDefaultsUi, useUserSettingsText } from "../settings";
import { MODEL_WIDGET, ModelWidget, useFocusRequest, useLibraryMessages, useModelFieldOptions } from "../library";
import { TAGS_FIELD, TagsField, type TagsOptions } from "./TagsField";

const EXTRA_WIDGETS = { [MODEL_WIDGET]: ModelWidget };
const EXTRA_FIELDS = { [TAGS_FIELD]: TagsField };
const NO_KEYS: readonly string[] = [];

export interface AgentSettingsFormProps {
  /** 이 층의 값(지정한 키만) */
  value: Record<string, unknown>;
  onChange: (next: Record<string, unknown>) => void;
  layers: ProvenanceLayer[];
  editLayerId: string;
  /** 아래 층에서 상속되는 값(서버 유효 설정에서 이 층을 뺀 값) */
  baseValue?: unknown;
  provenance?: Record<string, string>;
  /** 모델 목록·`backend_options` 스키마를 고르는 유효 백엔드 id */
  backendId: string | null;
  /** 폼에서 뺄 최상위 키(다른 곳에서 편집하는 필드) */
  hideKeys?: readonly string[];
  errors?: FormError[];
  disabled?: boolean;
  idPrefix?: string;
  /** 고급 영역 열림을 기억하는 폼 종류 키 */
  formKey?: string;
  disabledPaths?: Record<string, string>;
  fieldWarnings?: Record<string, string>;
  mergeNotes?: Record<string, string>;
  onOpenLayer?: (layerId: string) => void;
  /** 이 필드(JSON Pointer)로 포커스한다(해결 버튼) */
  focusPath?: string | null;
}

/**
 * 실행 백엔드 칸을 모델 칸과 같은 영역(기본/고급)에 둔다. 스키마에서는 백엔드가 모델보다 앞서 선언돼 있어
 * 영역만 맞추면 "실행 백엔드 → 모델" 순서가 된다(계약은 에이전트 폼에서 백엔드를 고급으로 두므로 웹에서 맞춘다).
 */
export function withBackendBesideModel(schema: SchemaNode): SchemaNode {
  const props = schema["properties"] as Record<string, SchemaNode> | undefined;
  const backend = props?.["backend"];
  const model = props?.["model"];
  if (props === undefined || backend === undefined || model === undefined) return schema;
  const modelUi = (model["x-ui"] ?? {}) as Record<string, unknown>;
  const backendUi = (backend["x-ui"] ?? {}) as Record<string, unknown>;
  const { tier, group, group_title: groupTitle } = modelUi;
  const next: Record<string, unknown> = { ...backendUi };
  for (const [k, v] of [["tier", tier], ["group", group], ["group_title", groupTitle]] as const) {
    if (v === undefined) delete next[k];
    else next[k] = v;
  }
  return { ...schema, properties: { ...props, backend: { ...backend, "x-ui": next } } };
}

/** 첨부 방식 선택지: 계약 `AttachmentMode` enum에서 읽는다. */
export function attachmentModes(): string[] {
  const def = contractsSchema.$defs["AttachmentMode"];
  return def === undefined ? [] : enumValues(def, contractsSchema);
}

/** 첨부 방식 선택지(모듈 로드 시 한 번 읽는다). */
export const ATTACHMENT_MODES: readonly string[] = attachmentModes();

/**
 * 에이전트 설정(`AgentSettings`) 한 층의 출처 표시 폼. 에이전트 화면·팀 구성의 노드 설정·팀 설정이 같은 폼을 쓴다.
 * 필드는 스키마에서 오고, 모델·백엔드·도구 위젯만 서버 데이터(백엔드 목록·모델 목록)로 채운다.
 */
export function AgentSettingsForm(props: AgentSettingsFormProps) {
  const text = useUserSettingsText();
  const t = useLibraryMessages();
  const { value, onChange, layers, editLayerId, backendId, hideKeys = NO_KEYS, focusPath: _focusPath, ...rest } = props;
  void _focusPath;
  const backends = useBackends();
  const resources = useResourceList();
  const types = useResourceTypes();
  const focus = useFocusRequest(props.focusPath);
  const chooseBackend = useCallback(() => focus.request("/backend"), [focus]);
  const modelOptions = useModelFieldOptions(backendId, chooseBackend);
  const modes = ATTACHMENT_MODES;
  // 이 층의 키가 없고(상속) 아래 층 값이 폼 기준값(baseValue)에 없을 때, 칸의 "비움" 항목에 실제 적용될 백엔드를 보인다.
  // 기준값에 있으면 폼이 그 값을 읽기 전용으로 보이고 출처 층도 폼이 적는다.
  const keyAbsent = !("backend" in value);
  const baseBackend = (props.baseValue as Record<string, unknown> | null | undefined)?.["backend"];
  const inheritedLayerId = props.provenance?.["/backend"];
  const inheritedLabel = useMemo(() => {
    if (!keyAbsent || backendId === null || (typeof baseBackend === "string" && baseBackend !== "")) return undefined;
    const title = backends.data?.find((b) => b.id === backendId)?.title ?? backendId;
    const name = text.translate === undefined ? title : text.translate(title);
    const layer = layers.find((l) => l.id === inheritedLayerId)?.label;
    return layer === undefined ? t.agentForm.inheritBackendOnly(name) : t.agentForm.inheritBackend(name, layer);
  }, [keyAbsent, backendId, baseBackend, inheritedLayerId, backends.data, layers, text, t]);

  const schema = useMemo(() => {
    const base = getContractSchema("AgentSettings") as SchemaNode;
    const keys = Object.keys((base["properties"] ?? {}) as object).filter((k) => !hideKeys.includes(k));
    return withBackendBesideModel(agentSchemaForBackend(pickProperties(base, keys), backends.data ?? [], backendId));
  }, [backends.data, backendId, hideKeys]);

  const ui = useMemo(() => {
    let out = buildAgentDefaultsUi(schema, {
      backends: backends.data ?? [],
      resources: resources.data ?? [],
      resourceTypes: types.data ?? [],
      attachmentModes: modes,
      layerLabel: layers.find((l) => l.id === editLayerId)?.label ?? "",
      ...(inheritedLabel === undefined ? {} : { backendEmptyLabel: inheritedLabel }),
    }, text) as Record<string, unknown>;
    const props = (schema["properties"] ?? {}) as Record<string, unknown>;
    if ("model" in props) {
      const options = modelOptions;
      out = setAt(out, "/model", { "ui:widget": MODEL_WIDGET, "ui:options": options }) as Record<string, unknown>;
    }
    const tags: TagsOptions = { addLabel: t.agentForm.addTag, removeLabel: t.agentForm.removeTag };
    for (const key of ["tools", "disallowed_tools"]) {
      if (key in props) out = setAt(out, `/${key}`, { "ui:field": TAGS_FIELD, "ui:options": tags }) as Record<string, unknown>;
    }
    return out as UiSchema;
  }, [schema, backends.data, resources.data, types.data, modes, modelOptions, layers, editLayerId, t, text, inheritedLabel]);

  // 숨긴 키는 폼 값에서도 빼서 다시 합칠 때 잃지 않게 한다.
  const shown = useMemo(() => Object.fromEntries(Object.entries(value).filter(([k]) => !hideKeys.includes(k))), [value, hideKeys]);
  const hidden = useMemo(() => Object.fromEntries(Object.entries(value).filter(([k]) => hideKeys.includes(k))), [value, hideKeys]);

  return (
    <LayerForm
      schema={schema}
      uiSchema={ui}
      value={shown}
      onChange={(next) => onChange({ ...hidden, ...((next ?? {}) as Record<string, unknown>) })}
      layers={layers}
      editLayerId={editLayerId}
      extraWidgets={EXTRA_WIDGETS}
      extraFields={EXTRA_FIELDS}
      {...(focus.focusPath ? { focusPath: focus.focusPath } : {})}
      {...rest}
    />
  );
}
