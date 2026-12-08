"use client";

import { categories } from "../../lib/contests";
import { audienceOptions, sortOptions, statusOptions, type BoardSort, type BoardState } from "../../lib/filters";
import { Icon, type IconName } from "./icons";

type Patch = Partial<BoardState>;

function FilterChip({ checked, onChange, children, icon, count, title }: {
  checked: boolean; onChange: (checked: boolean) => void; children: React.ReactNode;
  icon?: IconName; count?: number; title?: string;
}) {
  return (
    <label className="chip" title={title}>
      <input type="checkbox" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <span className="chip-check" aria-hidden="true"><Icon name="check" size={16} /></span>
      {icon && <span className="chip-icon" aria-hidden="true"><Icon name={icon} size={16} /></span>}
      <span className="chip-label">{children}</span>
      {count !== undefined && <span className="chip-count" aria-label={`${count}건`}>{count}</span>}
    </label>
  );
}

function SelectField<T extends string>({ label, value, options, onChange, active }: {
  label: string; value: T; options: readonly (readonly [T, string])[]; onChange: (value: T) => void; active: boolean;
}) {
  return (
    <label className="select-field" data-active={active}>
      <span className="select-label">{label}</span>
      <select value={value} onChange={(event) => onChange(event.target.value as T)}>
        {options.map(([optionValue, text]) => <option key={optionValue} value={optionValue}>{text}</option>)}
      </select>
    </label>
  );
}

export function Filters({ state, onChange, categoryCounts, likeCount }: {
  state: BoardState; onChange: (patch: Patch) => void; categoryCounts: Record<string, number>; likeCount: number;
}) {
  const picked = new Set(state.categories);
  const narrowed = picked.size > 0 || state.wonkwang || state.liked || state.audience !== "전체 대상" || state.status !== "전체";
  return (
    <div className="toolbar" role="group" aria-label="공고 필터">
      <div className="chip-scroller" role="group" aria-label="분야(여러 개 선택)">
        {categories.map((category) => (
          <FilterChip key={category} checked={picked.has(category)} count={categoryCounts[category] ?? 0}
            onChange={(checked) => onChange({
              categories: checked ? [...state.categories, category] : state.categories.filter((value) => value !== category),
            })}>
            {category}
          </FilterChip>
        ))}
      </div>
      <div className="toolbar-row">
        <div className="chip-group">
          <FilterChip checked={state.wonkwang} icon="school" title="원광대학교가 주최·주관한 공고만 봅니다"
            onChange={(wonkwang) => onChange({ wonkwang })}>원광대</FilterChip>
          <FilterChip checked={state.liked} icon="heart" count={likeCount}
            onChange={(liked) => onChange({ liked })}>관심만</FilterChip>
          {narrowed && (
            <button type="button" className="text-button" onClick={() => onChange({
              categories: [], wonkwang: false, liked: false, audience: "전체 대상", status: "전체",
            })}>필터 초기화</button>
          )}
        </div>
        <div className="select-group">
          <SelectField label="대상" value={state.audience} active={state.audience !== "전체 대상"}
            options={audienceOptions.map((option) => [option, option] as const)}
            onChange={(audience) => onChange({ audience })} />
          <SelectField label="상태" value={state.status} active={state.status !== "전체"}
            options={statusOptions.map((option) => [option, option] as const)}
            onChange={(status) => onChange({ status })} />
          <SelectField<BoardSort> label="정렬" value={state.sort} active={false}
            options={Object.entries(sortOptions) as [BoardSort, string][]}
            onChange={(sort) => onChange({ sort })} />
        </div>
      </div>
      <span className="sr-only" aria-live="polite">
        {picked.size ? `분야 ${picked.size}개 선택` : "분야 전체"}{state.wonkwang ? ", 원광대만" : ""}{state.liked ? ", 관심 공고만" : ""}
      </span>
    </div>
  );
}
