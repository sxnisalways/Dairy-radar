import { useState } from 'react';
import {
  Plus,
  SlidersHorizontal,
  ThumbsDown,
  ThumbsUp,
  ToggleLeft,
  ToggleRight,
  Trash2,
} from 'lucide-react';
import {
  CATEGORY_META,
  CATEGORY_ORDER,
  type AIPreferenceRule,
  type CategoryKey,
  type RuleType,
} from '../types/radar';
import { formatBangkokSheetStamp } from '../utils/datetime';

interface PreferencesTabProps {
  rules: AIPreferenceRule[];
  onAdd: (rule: AIPreferenceRule) => void;
  onToggle: (ruleId: string) => void;
  onDelete: (ruleId: string) => void;
}

export function PreferencesTab({ rules, onAdd, onToggle, onDelete }: PreferencesTabProps) {
  const [ruleText, setRuleText] = useState('');
  const [category, setCategory] = useState<CategoryKey>('all');
  const [ruleType, setRuleType] = useState<RuleType>('boost');
  const [filterType, setFilterType] = useState<'all' | RuleType>('all');

  const activeBoost = rules.filter((r) => r.Active && r.Rule_Type === 'boost').length;
  const activeMute = rules.filter((r) => r.Active && r.Rule_Type === 'mute').length;

  const visibleRules = rules.filter((r) => filterType === 'all' || r.Rule_Type === filterType);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = ruleText.trim();
    if (!clean) return;
    onAdd({
      Rule_ID: `pref-${Date.now()}`,
      Category: category,
      Rule_Type: ruleType,
      Rule_Text: clean,
      Active: true,
      Source: 'user',
      Updated_At: formatBangkokSheetStamp(),
    });
    setRuleText('');
  };

  return (
    <div className="space-y-6">
      {/* Header & Metrics */}
      <section className="bg-stone-soft border border-divider p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wider text-amber-rust flex items-center gap-1.5">
              <SlidersHorizontal className="size-3.5" aria-hidden="true" />
              <span>AI_Preferences · กฎคัดกรองข่าว</span>
            </p>
            <h2 className="editorial-serif text-2xl font-bold text-ink mt-1">
              เทรน AI ให้คัดข่าวตรงใจขึ้น
            </h2>
            <p className="text-sm text-ink-muted mt-1">
              กด &ldquo;เก็บแนวนี้ไว้&rdquo; หรือ &ldquo;ไม่ต้องส่งแนวนี้&rdquo; จากหน้าข่าว ระบบจะเพิ่มกฎที่นี่ให้อัตโนมัติ และซิงก์เข้าแท็บ AI_Preferences ใน Google Sheets
            </p>
          </div>

          <div className="flex items-center gap-5 shrink-0 border-t sm:border-t-0 sm:border-l border-divider pt-3 sm:pt-0 sm:pl-6 text-xs">
            <div>
              <span className="text-ink-subtle block">กฎทั้งหมด</span>
              <span className="text-xl font-bold text-ink tabular-nums">{rules.length}</span>
            </div>
            <div>
              <span className="text-forest block font-medium">Boost เปิดใช้</span>
              <span className="text-xl font-bold text-forest tabular-nums">{activeBoost}</span>
            </div>
            <div>
              <span className="text-crimson block font-medium">Mute เปิดใช้</span>
              <span className="text-xl font-bold text-crimson tabular-nums">{activeMute}</span>
            </div>
          </div>
        </div>
      </section>

      {/* Add New Rule Form */}
      <form
        onSubmit={handleSubmit}
        className="bg-paper border border-divider p-5 space-y-4"
        aria-label="เพิ่มกฎเทรน AI ใหม่"
      >
        <h3 className="editorial-serif text-lg font-bold text-ink">เพิ่มกฎใหม่</h3>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <label htmlFor="pref-cat" className="block text-xs font-semibold text-ink-muted mb-1">
              หมวดหมู่ที่บังคับใช้
            </label>
            <select
              id="pref-cat"
              value={category}
              onChange={(e) => setCategory(e.target.value as CategoryKey)}
              className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
            >
              {CATEGORY_ORDER.map((c) => (
                <option key={c} value={c}>
                  {CATEGORY_META[c].label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="pref-type" className="block text-xs font-semibold text-ink-muted mb-1">
              ประเภทกฎ
            </label>
            <select
              id="pref-type"
              value={ruleType}
              onChange={(e) => setRuleType(e.target.value as RuleType)}
              className="w-full min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink focus:outline-none focus:border-amber-rust"
            >
              <option value="boost">เก็บแนวนี้ไว้ / ดันข่าวเพิ่ม (Boost)</option>
              <option value="mute">ไม่ต้องส่งแนวนี้ / ลดข่าว (Mute)</option>
            </select>
          </div>
        </div>

        <div>
          <label htmlFor="pref-text" className="block text-xs font-semibold text-ink-muted mb-1">
            รายละเอียดคำสั่งหรือแนวข่าวที่ต้องการ
          </label>
          <div className="flex flex-col sm:flex-row gap-2">
            <input
              id="pref-text"
              type="text"
              required
              value={ruleText}
              onChange={(e) => setRuleText(e.target.value)}
              placeholder="เช่น เน้นข่าวรีเซ็ตโควต้า Neon หรือ ลดข่าวลือไม่มีแหล่งอ้างอิง"
              className="flex-1 min-h-[44px] px-3 py-2 bg-stone-soft border border-divider text-sm text-ink placeholder:text-ink-subtle focus:outline-none focus:border-amber-rust focus:bg-paper"
            />
            <button
              type="submit"
              className="touch-target px-5 py-2 bg-amber-rust text-paper hover:bg-amber-rust-dark text-sm font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 cursor-pointer"
            >
              <Plus className="size-4" aria-hidden="true" />
              <span>เพิ่มกฎ AI</span>
            </button>
          </div>
        </div>
      </form>

      {/* Filter & Rules List */}
      <section className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h3 className="editorial-serif text-lg font-bold text-ink">
            รายการกฎทั้งหมด ({visibleRules.length})
          </h3>
          <div className="flex items-center gap-1.5" role="group" aria-label="กรองประเภทกฎ">
            {([
              ['all', 'ทั้งหมด'],
              ['boost', 'Boost'],
              ['mute', 'Mute'],
            ] as const).map(([val, label]) => (
              <button
                key={val}
                type="button"
                onClick={() => setFilterType(val)}
                aria-pressed={filterType === val}
                className={`min-h-[40px] px-3 py-1.5 text-xs font-medium border cursor-pointer ${
                  filterType === val
                    ? 'bg-ink text-paper border-ink'
                    : 'bg-paper text-ink-muted border-divider hover:bg-stone-soft'
                }`}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {visibleRules.length === 0 ? (
          <div className="p-8 text-center border border-dashed border-divider text-sm text-ink-muted bg-stone-soft/40">
            ยังไม่มีกฎในตัวกรองนี้
          </div>
        ) : (
          <ul className="divide-y divide-divider border border-divider bg-paper">
            {visibleRules.map((rule) => (
              <li
                key={rule.Rule_ID}
                className={`p-4 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 ${
                  rule.Active ? '' : 'opacity-60 bg-stone-soft/50'
                }`}
              >
                <div className="space-y-1.5 min-w-0">
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <span
                      className={`inline-flex items-center gap-1 px-2 py-0.5 font-semibold ${
                        rule.Rule_Type === 'boost'
                          ? 'bg-forest-soft text-forest'
                          : 'bg-crimson-soft text-crimson'
                      }`}
                    >
                      {rule.Rule_Type === 'boost' ? (
                        <ThumbsUp className="size-3" aria-hidden="true" />
                      ) : (
                        <ThumbsDown className="size-3" aria-hidden="true" />
                      )}
                      {rule.Rule_Type === 'boost' ? 'BOOST' : 'MUTE'}
                    </span>
                    <span className="px-2 py-0.5 border border-divider bg-stone-soft text-ink">
                      {CATEGORY_META[rule.Category].label}
                    </span>
                    <span className="text-ink-subtle">ที่มา: {rule.Source}</span>
                    <span className="text-ink-subtle">· {rule.Updated_At}</span>
                  </div>
                  <p className="text-sm text-ink font-medium">{rule.Rule_Text}</p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => onToggle(rule.Rule_ID)}
                    aria-pressed={rule.Active}
                    className="touch-target px-3 py-1.5 inline-flex items-center gap-1.5 border border-divider bg-stone-soft hover:bg-stone-warm text-xs font-medium text-ink cursor-pointer"
                  >
                    {rule.Active ? (
                      <>
                        <ToggleRight className="size-5 text-forest" aria-hidden="true" />
                        <span>เปิดใช้</span>
                      </>
                    ) : (
                      <>
                        <ToggleLeft className="size-5 text-ink-subtle" aria-hidden="true" />
                        <span>ปิดพัก</span>
                      </>
                    )}
                  </button>

                  <button
                    type="button"
                    onClick={() => onDelete(rule.Rule_ID)}
                    aria-label={`ลบกฎ ${rule.Rule_Text}`}
                    className="touch-target px-3 py-1.5 inline-flex items-center justify-center border border-divider bg-paper hover:bg-crimson-soft hover:border-crimson hover:text-crimson text-ink-muted cursor-pointer"
                  >
                    <Trash2 className="size-4" aria-hidden="true" />
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
