"use client";

import { useEffect, useRef } from "react";
import { audiences, categories, schoolFilters, schoolIds } from "../../lib/contests";
import { activeFilterCount, dueOptions, sortOptions, type BoardDue, type BoardSort, type BoardState } from "../../lib/filters";
import { Icon, type IconName } from "./icons";

type Patch = Partial<BoardState>;
type Props = {
  state: BoardState;
  onChange: (patch: Patch) => void;
  categoryCounts: Record<string, number>;
  likeCount: number;
};

const statusChoices = ["접수 중", "접수 예정", "마감"] as const;
const dueChoices = (Object.keys(dueOptions) as BoardDue[]).filter((value) => value !== "all");

export const resetFilters: Patch = {
  categories: [], schools: [], liked: false, audience: "전체 대상", status: "전체", due: "all",
};

/** 여러 개를 고르는 분야 칩(체크박스). */
function CheckChip({ checked, onChange, children, count, icon, title }: {
  checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode;
  count?: number; icon?: IconName; title?: string;
}) {
  return (
    <label className="chip" title={title}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="chip-check" aria-hidden="true"><Icon name="check" size={16} /></span>
      {icon && <span className="chip-icon" aria-hidden="true"><Icon name={icon} size={16} /></span>}
      <span className="chip-label">{children}</span>
      {count !== undefined && <span className="chip-count">{count}<span className="sr-only">건</span></span>}
    </label>
  );
}

/** 하나만 고르는 칩. 이미 고른 칩을 다시 누르면 선택을 해제(전체)한다. */
function ChoiceChip({ pressed, onPress, children }: { pressed: boolean; onPress: () => void; children: React.ReactNode }) {
  return (
    <button type="button" className="chip" aria-pressed={pressed} onClick={onPress}>
      <span className="chip-check" aria-hidden="true"><Icon name="check" size={16} /></span>
      <span className="chip-label">{children}</span>
    </button>
  );
}

function Group({ label, children, wide = false }: { label: string; children: React.ReactNode; wide?: boolean }) {
  return (
    <div className={wide ? "filter-group filter-group-wide" : "filter-group"} role="group" aria-label={label}>
      <span className="filter-group-label" aria-hidden="true">{label}</span>
      <div className="filter-group-chips">{children}</div>
    </div>
  );
}

/** 모든 필터 묶음. 넓은 화면에서는 도구 모음에, 좁은 화면에서는 아래 시트에 들어간다. */
export function FilterGroups({ state, onChange, categoryCounts, likeCount }: Props) {
  const picked = new Set(state.categories);
  return (
    <>
      <Group label="분야" wide>
        {categories.map((category) => (
          <CheckChip key={category} checked={picked.has(category)} count={categoryCounts[category] ?? 0}
            onChange={(checked) => onChange({
              categories: checked ? [...state.categories, category] : state.categories.filter((value) => value !== category),
            })}>
            {category}
          </CheckChip>
        ))}
      </Group>
      <Group label="모집 상태">
        {statusChoices.map((status) => (
          <ChoiceChip key={status} pressed={state.status === status}
            onPress={() => onChange({ status: state.status === status ? "전체" : status })}>{status}</ChoiceChip>
        ))}
      </Group>
      <Group label="마감까지">
        {dueChoices.map((due) => (
          <ChoiceChip key={due} pressed={state.due === due}
            onPress={() => onChange({ due: state.due === due ? "all" : due })}>{dueOptions[due]}</ChoiceChip>
        ))}
      </Group>
      <Group label="참가 대상">
        {audiences.map((audience) => (
          <ChoiceChip key={audience} pressed={state.audience === audience}
            onPress={() => onChange({ audience: state.audience === audience ? "전체 대상" : audience })}>{audience}</ChoiceChip>
        ))}
      </Group>
      <Group label="더 보기">
        {schoolIds.map((school) => (
          <CheckChip key={school} checked={state.schools.includes(school)} icon="school"
            title={`${schoolFilters[school].full}가 주최·주관한 공고만 봅니다`}
            onChange={(checked) => {
              // 주소에서 다시 읽은 순서와 같게 학교 목록 순서로 담는다.
              const next = new Set(state.schools);
              if (checked) next.add(school); else next.delete(school);
              onChange({ schools: schoolIds.filter((value) => next.has(value)) });
            }}>
            {schoolFilters[school].name}
          </CheckChip>
        ))}
        <CheckChip checked={state.liked} icon="heart" count={likeCount}
          onChange={(liked) => onChange({ liked })}>관심만</CheckChip>
      </Group>
    </>
  );
}

/** 적용된 필터를 지울 수 있는 칩으로 보여 준다. */
export function ActiveFilters({ state, onChange }: Pick<Props, "state" | "onChange">) {
  const items: { key: string; label: string; clear: Patch }[] = [];
  if (state.q.trim()) items.push({ key: "q", label: `‘${state.q.trim()}’`, clear: { q: "" } });
  for (const category of state.categories) {
    items.push({ key: `cat-${category}`, label: category, clear: { categories: state.categories.filter((value) => value !== category) } });
  }
  if (state.status !== "전체") items.push({ key: "status", label: state.status, clear: { status: "전체" } });
  if (state.due !== "all") items.push({ key: "due", label: `마감 ${dueOptions[state.due]}`, clear: { due: "all" } });
  if (state.audience !== "전체 대상") items.push({ key: "aud", label: state.audience, clear: { audience: "전체 대상" } });
  for (const school of state.schools) {
    items.push({ key: school, label: schoolFilters[school].name,
      clear: { schools: state.schools.filter((value) => value !== school) } });
  }
  if (state.liked) items.push({ key: "liked", label: "관심 공고", clear: { liked: false } });
  if (!items.length) return null;
  return (
    <div className="active-filters" role="group" aria-label="적용된 필터">
      {items.map((item) => (
        <button key={item.key} type="button" className="input-chip" onClick={() => onChange(item.clear)}
          aria-label={`${item.label} 필터 지우기`}>
          {item.label}<Icon name="close" size={14} />
        </button>
      ))}
      {items.length > 1 && (
        <button type="button" className="text-button" onClick={() => onChange({ ...resetFilters, q: "" })}>모두 지우기</button>
      )}
    </div>
  );
}

export function SortSelect({ value, onChange }: { value: BoardSort; onChange: (sort: BoardSort) => void }) {
  return (
    <label className="sort-select">
      <span className="sr-only">정렬</span>
      <Icon name="sort" size={18} />
      <select value={value} onChange={(event) => onChange(event.target.value as BoardSort)}>
        {(Object.entries(sortOptions) as [BoardSort, string][]).map(([option, text]) => <option key={option} value={option}>{text}</option>)}
      </select>
    </label>
  );
}

/** 넓은 화면: 모든 필터를 펼쳐 둔 도구 모음. 좁은 화면: 필터 버튼과 분야 칩 한 줄. */
export function Toolbar(props: Props & { onOpenSheet: () => void }) {
  const { state, onChange, categoryCounts, onOpenSheet } = props;
  const count = activeFilterCount(state);
  const picked = new Set(state.categories);
  return (
    <div className="toolbar">
      <div className="toolbar-wide" role="group" aria-label="공고 필터">
        <FilterGroups {...props} />
      </div>
      <div className="toolbar-compact">
        <button type="button" className="filter-button" onClick={onOpenSheet} aria-haspopup="dialog"
          data-active={count > 0}>
          <Icon name="tune" size={18} />필터
          {count > 0 && <span className="filter-badge">{count}<span className="sr-only">개 적용</span></span>}
        </button>
        <div className="chip-scroller" role="group" aria-label="분야">
          {categories.map((category) => (
            <CheckChip key={category} checked={picked.has(category)} count={categoryCounts[category] ?? 0}
              onChange={(checked) => onChange({
                categories: checked ? [...state.categories, category] : state.categories.filter((value) => value !== category),
              })}>
              {category}
            </CheckChip>
          ))}
        </div>
      </div>
    </div>
  );
}

/** 모바일 필터 시트. 고르는 즉시 결과에 반영되고, 아래 버튼에 결과 건수를 보여 준다. */
export function FilterSheet(props: Props & { open: boolean; onClose: () => void; resultCount: number }) {
  const { open, onClose, resultCount, state, onChange } = props;
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const dialog = ref.current;
    if (!dialog) return;
    if (open && !dialog.open) dialog.showModal();
    if (!open && dialog.open) dialog.close();
  }, [open]);
  return (
    <dialog ref={ref} className="sheet filter-sheet" aria-labelledby="filter-sheet-title" onClose={onClose}
      {...{ closedby: "any" }}
      onClick={(event) => { if (event.target === event.currentTarget) event.currentTarget.close(); }}>
      {open && (
        <div className="filter-sheet-inner">
          <div className="sheet-handle" aria-hidden="true" />
          <header className="filter-sheet-head">
            <h2 id="filter-sheet-title">필터</h2>
            <button type="button" className="icon-button" aria-label="닫기" onClick={() => ref.current?.close()}><Icon name="close" /></button>
          </header>
          <div className="filter-sheet-body">
            <div className="filter-group" role="group" aria-label="정렬">
              <span className="filter-group-label" aria-hidden="true">정렬</span>
              <div className="filter-group-chips">
                {(Object.entries(sortOptions) as [BoardSort, string][]).map(([sort, text]) => (
                  <ChoiceChip key={sort} pressed={state.sort === sort} onPress={() => onChange({ sort })}>{text}</ChoiceChip>
                ))}
              </div>
            </div>
            <FilterGroups {...props} />
          </div>
          <footer className="filter-sheet-foot">
            <button type="button" className="button button-text" onClick={() => onChange(resetFilters)}
              disabled={activeFilterCount(state) === 0}>초기화</button>
            <button type="button" className="button button-filled" onClick={() => ref.current?.close()}>
              공고 {resultCount}건 보기
            </button>
          </footer>
        </div>
      )}
    </dialog>
  );
}
