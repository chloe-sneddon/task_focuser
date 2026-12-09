// Date and time picker, in place of the browser's datetime-local input (whose
// pop-up can't be restyled, e.g. it's always system blue on iPhone).
//
// The field shows the chosen time; tapping it opens a bottom sheet with a month
// calendar, hour/minute/AM-PM controls and a few quick times. value/onChange use
// the same local "YYYY-MM-DDTHH:mm" string as datetime-local.
import { useEffect, useRef, useState } from 'react';
import { fmtTime, parseLocalValue, sameDay, toLocalValue } from '../lib/tasks.js';

const WEEKDAYS = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
const QUICK_TIMES = [
  { label: 'Morning', h: 9 },
  { label: 'Noon', h: 12 },
  { label: 'Evening', h: 18 },
  { label: 'Night', h: 21 },
];

const startOfDay = (d) => new Date(d.getFullYear(), d.getMonth(), d.getDate());
const fmtField = (d) =>
  `${d.toLocaleDateString('en-US', { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })} · ${fmtTime(d)}`;

// The time with one part changed, keeping the chosen day.
function withTime(d, hours, minutes = d.getMinutes()) {
  const r = new Date(d);
  r.setHours(((hours % 24) + 24) % 24, ((minutes % 60) + 60) % 60, 0, 0);
  return r;
}

// A typeable number box (hour or minutes). Shows the current value; while
// focused it holds what's being typed, and passes each valid number up as you
// type. Leaving the box puts back the current value if what's typed isn't valid.
function NumberBox({ value, min, max, digits = 1, label, inputRef, onValue, onFull }) {
  const [text, setText] = useState(null); // null when not being edited
  const shown = String(value).padStart(digits, '0');

  function onChange(e) {
    const t = e.target.value.replace(/\D/g, '').slice(-2);
    setText(t);
    const n = Number(t);
    if (t && n >= min && n <= max) onValue(n);
    // Two digits, or one that can't start a valid two-digit number: move on.
    if (onFull && (t.length === 2 || Number(t) * 10 > max)) onFull();
  }

  return (
    <input
      ref={inputRef}
      className="stepper-input"
      type="text"
      inputMode="numeric"
      autoComplete="off"
      aria-label={label}
      value={text ?? shown}
      onFocus={(e) => {
        setText(shown);
        e.target.select();
      }}
      onChange={onChange}
      onBlur={() => setText(null)}
      onKeyDown={(e) => e.key === 'Enter' && (e.preventDefault(), e.target.blur())}
    />
  );
}

function Sheet({ initial, onDone, onCancel }) {
  const ref = useRef(null);
  const [now] = useState(() => new Date());
  // With no value yet, start at the next whole hour (setHours rolls over to tomorrow).
  const [draft, setDraft] = useState(() => initial ?? new Date(new Date(now).setHours(now.getHours() + 1, 0, 0, 0)));
  const [month, setMonth] = useState(() => new Date(draft.getFullYear(), draft.getMonth(), 1));

  useEffect(() => {
    const d = ref.current;
    d.showModal();
    // Start on the chosen day rather than the dialog's first button.
    d.querySelector('.picker-day.selected')?.focus();
    return () => d.close();
  }, []);

  const year = month.getFullYear();
  const m = month.getMonth();
  const daysInMonth = new Date(year, m + 1, 0).getDate();
  const cells = [...Array(month.getDay()).fill(null), ...Array.from({ length: daysInMonth }, (_, i) => i + 1)];
  const today = startOfDay(now);
  const atCurrentMonth = year === now.getFullYear() && m === now.getMonth();

  const pickDay = (day) => {
    const r = new Date(draft);
    r.setFullYear(year, m, day);
    setDraft(r);
  };
  const shiftMonth = (by) => setMonth(new Date(year, m + by, 1));

  const h = draft.getHours();
  const min = draft.getMinutes();
  const pm = h >= 12;
  const minuteRef = useRef(null);
  // A typed hour (1–12) keeps the current AM/PM.
  const setHour12 = (h12) => setDraft(withTime(draft, (h12 % 12) + (pm ? 12 : 0)));
  const inPast = draft <= now;

  return (
    <dialog
      ref={ref}
      className="picker-sheet"
      aria-label="Choose reminder date and time"
      onCancel={(e) => {
        e.preventDefault();
        onCancel();
      }}
      onClick={(e) => e.target === ref.current && onCancel()}
    >
      <div className="picker-body">
        <div className="picker-head">
          <button type="button" className="picker-nav" aria-label="Previous month" disabled={atCurrentMonth} onClick={() => shiftMonth(-1)}>
            ‹
          </button>
          <strong aria-live="polite">{month.toLocaleDateString('en-US', { month: 'long', year: 'numeric' })}</strong>
          <button type="button" className="picker-nav" aria-label="Next month" onClick={() => shiftMonth(1)}>
            ›
          </button>
        </div>

        <div className="picker-grid" role="group" aria-label="Day">
          {WEEKDAYS.map((w, i) => (
            <span key={i} className="picker-weekday" aria-hidden="true">{w}</span>
          ))}
          {cells.map((day, i) => {
            if (!day) return <span key={`blank-${i}`} />;
            const date = new Date(year, m, day);
            const selected = sameDay(date, draft);
            return (
              <button
                key={day}
                type="button"
                className={`picker-day${selected ? ' selected' : ''}${sameDay(date, today) ? ' today' : ''}`}
                disabled={date < today}
                aria-pressed={selected}
                aria-label={date.toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric', year: 'numeric' })}
                onClick={() => pickDay(day)}
              >
                {day}
              </button>
            );
          })}
        </div>

        <div className="picker-time" role="group" aria-label="Time">
          <div className="stepper">
            <button type="button" aria-label="Earlier hour" onClick={() => setDraft(withTime(draft, h - 1))}>−</button>
            <NumberBox
              value={h % 12 || 12}
              min={1}
              max={12}
              label="Hour"
              onValue={setHour12}
              onFull={() => minuteRef.current?.focus()}
            />
            <button type="button" aria-label="Later hour" onClick={() => setDraft(withTime(draft, h + 1))}>+</button>
          </div>
          <span className="picker-colon">:</span>
          <div className="stepper">
            <button type="button" aria-label="5 minutes earlier" onClick={() => setDraft(withTime(draft, h, Math.ceil(min / 5) * 5 - 5))}>−</button>
            <NumberBox
              value={min}
              min={0}
              max={59}
              digits={2}
              label="Minutes"
              inputRef={minuteRef}
              onValue={(m) => setDraft(withTime(draft, h, m))}
            />
            <button type="button" aria-label="5 minutes later" onClick={() => setDraft(withTime(draft, h, Math.floor(min / 5) * 5 + 5))}>+</button>
          </div>
          <div className="segmented" role="group" aria-label="AM or PM">
            <button type="button" aria-pressed={!pm} onClick={() => pm && setDraft(withTime(draft, h - 12))}>AM</button>
            <button type="button" aria-pressed={pm} onClick={() => !pm && setDraft(withTime(draft, h + 12))}>PM</button>
          </div>
        </div>

        <div className="filters picker-quick">
          {QUICK_TIMES.map((q) => (
            <button
              key={q.label}
              type="button"
              className={`chip${h === q.h && min === 0 ? ' active' : ''}`}
              onClick={() => setDraft(withTime(draft, q.h, 0))}
            >
              {q.label} · {fmtTime(withTime(draft, q.h, 0))}
            </button>
          ))}
        </div>

        <p className={`picker-summary${inPast ? ' past' : ''}`} aria-live="polite">
          {inPast ? 'That time has already passed. Pick a later time.' : fmtField(draft)}
        </p>
        <button type="button" className="btn" disabled={inPast} onClick={() => onDone(draft)}>Done</button>
        <button type="button" className="btn text" style={{ margin: 0 }} onClick={onCancel}>Cancel</button>
      </div>
    </dialog>
  );
}

export default function DateTimePicker({ value, onChange }) {
  const [open, setOpen] = useState(false);
  const current = parseLocalValue(value);

  return (
    <>
      <button type="button" className="input date-field" aria-haspopup="dialog" onClick={() => setOpen(true)}>
        <span>{current ? fmtField(current) : 'Choose a date and time'}</span>
        <svg viewBox="0 0 24 24" width="18" height="18" aria-hidden="true">
          <rect x="3" y="4.5" width="18" height="16.5" rx="2.5" />
          <path d="M3 9.5h18M8 2.5v4M16 2.5v4" />
        </svg>
      </button>
      {open && (
        <Sheet
          initial={current}
          onCancel={() => setOpen(false)}
          onDone={(d) => {
            onChange(toLocalValue(d));
            setOpen(false);
          }}
        />
      )}
    </>
  );
}
