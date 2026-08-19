import { useState } from 'react';

const DAYS = [
  { id: 1, name: 'Monday',    short: 'MON' },
  { id: 2, name: 'Tuesday',   short: 'TUE' },
  { id: 3, name: 'Wednesday', short: 'WED' },
  { id: 4, name: 'Thursday',  short: 'THU' },
  { id: 5, name: 'Friday',    short: 'FRI' },
  { id: 6, name: 'Saturday',  short: 'SAT' },
];

// Exact college time slots from official timetable (KLE CET format)
// Periods: 9:30–10:30, 10:30–11:30, [TEA 11:30–11:45], 11:45–12:45, 12:45–13:45, [LUNCH 13:45–14:30], 14:30–15:25, 15:25–16:20, 16:20–17:15
const TIME_SLOTS = [
  { start: '09:30', end: '10:30', label: '9:30\n10:30' },
  { start: '10:30', end: '11:30', label: '10:30\n11:30' },
  { start: '11:30', end: '11:45', label: 'TEA\nBREAK', isBreak: true },
  { start: '11:45', end: '12:45', label: '11:45\n12:45' },
  { start: '12:45', end: '13:45', label: '12:45\n1:45' },
  { start: '13:45', end: '14:30', label: 'LUNCH', isBreak: true },
  { start: '14:30', end: '15:25', label: '2:30\n3:25' },
  { start: '15:25', end: '16:20', label: '3:25\n4:20' },
  { start: '16:20', end: '17:15', label: '4:20\n5:15' },
];

const SUBJECT_COLORS = [
  { bg: 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)', border: '#2563eb', text: '#93c5fd', badge: 'rgba(59,130,246,0.15)' },
  { bg: 'linear-gradient(135deg, #4c1d95 0%, #5b21b6 100%)', border: '#7c3aed', text: '#c4b5fd', badge: 'rgba(124,58,237,0.15)' },
  { bg: 'linear-gradient(135deg, #164e63 0%, #155e75 100%)', border: '#0891b2', text: '#67e8f9', badge: 'rgba(8,145,178,0.15)' },
  { bg: 'linear-gradient(135deg, #14532d 0%, #166534 100%)', border: '#16a34a', text: '#86efac', badge: 'rgba(22,163,74,0.15)' },
  { bg: 'linear-gradient(135deg, #7c2d12 0%, #9a3412 100%)', border: '#ea580c', text: '#fdba74', badge: 'rgba(234,88,12,0.15)' },
  { bg: 'linear-gradient(135deg, #831843 0%, #9d174d 100%)', border: '#db2777', text: '#f9a8d4', badge: 'rgba(219,39,119,0.15)' },
  { bg: 'linear-gradient(135deg, #1e3a5f 0%, #1e4976 100%)', border: '#0284c7', text: '#7dd3fc', badge: 'rgba(2,132,199,0.15)' },
  { bg: 'linear-gradient(135deg, #3b2a1a 0%, #4e3622 100%)', border: '#d97706', text: '#fcd34d', badge: 'rgba(217,119,6,0.15)' },
];

const LAB_COLORS = [
  { bg: 'linear-gradient(135deg, #581c87 0%, #6b21a8 100%)', border: '#a855f7', text: '#e9d5ff', badge: 'rgba(168,85,247,0.15)' },
  { bg: 'linear-gradient(135deg, #0f4c75 0%, #1b6ca8 100%)', border: '#38bdf8', text: '#bae6fd', badge: 'rgba(56,189,248,0.15)' },
  { bg: 'linear-gradient(135deg, #064e3b 0%, #065f46 100%)', border: '#34d399', text: '#a7f3d0', badge: 'rgba(52,211,153,0.15)' },
];

function getColorForSubject(subjectName, isLab, colorMap) {
  if (!subjectName) return isLab ? LAB_COLORS[0] : SUBJECT_COLORS[0];
  if (!colorMap.has(subjectName)) {
    const palette = isLab ? LAB_COLORS : SUBJECT_COLORS;
    const idx = colorMap.size % palette.length;
    colorMap.set(subjectName, palette[idx]);
  }
  return colorMap.get(subjectName);
}

export const parseTimeToMinutes = (tStr) => {
  if (!tStr) return 0;
  const s = String(tStr).trim().toUpperCase();
  const isPM = s.includes('PM');
  const isAM = s.includes('AM');
  const match = s.match(/(\d{1,2}):(\d{2})/);
  if (!match) return 0;
  let h = parseInt(match[1], 10);
  const m = parseInt(match[2], 10);
  if (isPM && h < 12) h += 12;
  if (isAM && h === 12) h = 0;
  // If no AM/PM indicator and hour between 1 and 6, assume afternoon college slot (PM)
  if (!isPM && !isAM && h >= 1 && h <= 6) h += 12;
  return h * 60 + m;
};

export const normalizeTime = (tStr) => {
  if (!tStr) return '';
  const mins = parseTimeToMinutes(tStr);
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
};

const parseDay = (d) => {
  if (d === undefined || d === null) return 0;
  if (typeof d === 'number') return d;
  const s = String(d).trim().toLowerCase();
  if (s === 'mon' || s === 'monday') return 1;
  if (s === 'tue' || s === 'tuesday') return 2;
  if (s === 'wed' || s === 'wednesday') return 3;
  if (s === 'thu' || s === 'thursday') return 4;
  if (s === 'fri' || s === 'friday') return 5;
  if (s === 'sat' || s === 'saturday') return 6;
  if (s === 'sun' || s === 'sunday') return 7;
  return Number(s) || 0;
};

export function format12hLabel(tStr) {
  if (!tStr) return '';
  const mins = parseTimeToMinutes(tStr);
  let h = Math.floor(mins / 60);
  const m = mins % 60;
  const ampm = h >= 12 ? 'PM' : 'AM';
  h = h % 12 || 12;
  return `${h}:${String(m).padStart(2, '0')} ${ampm}`;
}

function getDynamicTimeSlots(timetable = []) {
  // Always use the canonical college TIME_SLOTS (incl. tea break and lunch) as the base
  const baseSlots = TIME_SLOTS.map(s => ({
    ...s,
    startMins: parseTimeToMinutes(s.start),
    endMins: parseTimeToMinutes(s.end),
    key: `${s.start}-${s.end}`,
  }));

  const slotMap = new Map();
  baseSlots.forEach(s => slotMap.set(s.key, s));

  // Merge any custom timetable slots that fall outside the standard range
  if (Array.isArray(timetable)) {
    timetable.forEach((t) => {
      const sStart = t.startTime;
      const sEnd = t.endTime;
      if (sStart) {
        const startMins = parseTimeToMinutes(sStart);
        const endMins = sEnd ? parseTimeToMinutes(sEnd) : startMins + 60;
        const normStart = normalizeTime(sStart);
        const normEnd = normalizeTime(sEnd || sStart);
        const key = `${normStart}-${normEnd}`;

        // Only add if there is no base slot within 10 minutes of this start time
        const alreadyCovered = Array.from(slotMap.values()).some(
          existing => Math.abs(existing.startMins - startMins) <= 10
        );

        if (!alreadyCovered && !slotMap.has(key)) {
          const startLabel = format12hLabel(sStart);
          const endLabel = sEnd ? format12hLabel(sEnd) : '';
          const label = endLabel && endLabel !== startLabel ? `${startLabel}\n${endLabel}` : startLabel;

          slotMap.set(key, {
            start: normStart,
            end: normEnd,
            startMins,
            endMins,
            label,
            key,
          });
        }
      }
    });
  }

  // Sort strictly chronologically
  return Array.from(slotMap.values()).sort((a, b) => a.startMins - b.startMins);
}

export default function TimetableMatrix({ timetable = [], onSlotClick, editable = false, uploadedImage = null }) {
  const [hoveredCell, setHoveredCell] = useState(null);
  const colorMap = new Map();

  const timeSlots = getDynamicTimeSlots(timetable);

  // Pre-assign colors to all subjects for consistency
  timetable.forEach(entry => {
    const name = entry.subject?.name || 'Subject';
    const isLab = entry.isLab;
    if (!colorMap.has(name)) {
      const palette = isLab ? LAB_COLORS : SUBJECT_COLORS;
      const idx = colorMap.size % palette.length;
      colorMap.set(name, palette[idx]);
    }
  });

  const getSlotEntry = (dayOfWeek, timeSlot) => {
    const targetDay = parseDay(dayOfWeek);
    const slotStartMins = timeSlot.startMins !== undefined ? timeSlot.startMins : parseTimeToMinutes(timeSlot.start);
    const slotEndMins = timeSlot.endMins !== undefined ? timeSlot.endMins : (parseTimeToMinutes(timeSlot.end) || slotStartMins + 60);

    return timetable.find((t) => {
      const entryDay = parseDay(t.dayOfWeek);
      if (entryDay !== targetDay) return false;

      const entryStartMins = parseTimeToMinutes(t.startTime);
      const entryEndMins = parseTimeToMinutes(t.endTime) || (entryStartMins + 60);

      // Exact match or close start time (within 10 minutes)
      if (Math.abs(entryStartMins - slotStartMins) <= 10) return true;

      // Overlap or containment match for multi-hour sessions/labs
      if (entryStartMins <= slotStartMins && entryEndMins >= slotEndMins) return true;
      if (entryStartMins >= slotStartMins && entryStartMins < slotEndMins) return true;

      return false;
    });
  };

  const totalSlots = DAYS.length * timeSlots.length;
  const filledSlots = timetable.length;
  const labCount = timetable.filter(t => t.isLab).length;
  const regularCount = filledSlots - labCount;

  return (
    <div style={{
      background: '#0f1623',
      borderRadius: 18,
      border: '1px solid #1e2d40',
      boxShadow: '0 4px 24px rgba(0,0,0,0.35)',
      overflow: 'hidden',
      fontFamily: "'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
    }}>
      {/* Header */}
      <div style={{
        padding: '18px 24px',
        background: 'linear-gradient(135deg, #0f1623 0%, #141e30 100%)',
        borderBottom: '1px solid #1e2d40',
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: 12,
      }}>
        <div>
          <div style={{
            fontSize: 17,
            fontWeight: 800,
            color: '#f1f5f9',
            display: 'flex',
            alignItems: 'center',
            gap: 10,
            letterSpacing: '-0.02em',
          }}>
            <div style={{
              width: 34,
              height: 34,
              borderRadius: 9,
              background: 'linear-gradient(135deg, #7c3aed, #4f46e5)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              fontSize: 16,
              boxShadow: '0 4px 12px rgba(124,58,237,0.4)',
            }}>🗓️</div>
            Weekly Class Timetable Matrix
          </div>
          <div style={{ fontSize: 12, color: '#475569', marginTop: 4 }}>
            Visual grid of scheduled subjects, classrooms, and faculty timing
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          {/* Stats pills */}
          <div style={{
            display: 'flex', gap: 8, alignItems: 'center',
          }}>
            <span style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '5px 12px',
              background: 'rgba(59,130,246,0.1)',
              color: '#60a5fa',
              borderRadius: 99,
              border: '1px solid rgba(59,130,246,0.2)',
              fontSize: 11,
              fontWeight: 700,
            }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#3b82f6', display: 'inline-block' }} />
              Regular Class
            </span>
            <span style={{
              display: 'flex', alignItems: 'center', gap: 6,
              padding: '5px 12px',
              background: 'rgba(168,85,247,0.1)',
              color: '#c084fc',
              borderRadius: 99,
              border: '1px solid rgba(168,85,247,0.2)',
              fontSize: 11,
              fontWeight: 700,
            }}>
              <span style={{ width: 7, height: 7, borderRadius: '50%', background: '#a855f7', display: 'inline-block' }} />
              Practical / Lab
            </span>
          </div>

          {filledSlots > 0 && (
            <div style={{
              display: 'flex', gap: 8,
            }}>
              <div style={{
                padding: '5px 12px',
                background: 'rgba(16,185,129,0.1)',
                border: '1px solid rgba(16,185,129,0.2)',
                borderRadius: 99,
                fontSize: 11,
                fontWeight: 700,
                color: '#34d399',
              }}>
                {filledSlots}/{totalSlots} Slots Filled
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Uploaded image preview (shown during AI analysis phase only) */}
      {uploadedImage && (
        <div style={{
          padding: '12px 16px',
          background: 'rgba(124,58,237,0.06)',
          borderBottom: '1px solid #1e2d40',
          display: 'flex',
          alignItems: 'center',
          gap: 14,
        }}>
          <img
            src={uploadedImage}
            alt="Uploaded Timetable"
            style={{
              height: 80,
              maxWidth: 160,
              objectFit: 'contain',
              borderRadius: 8,
              border: '1px solid #2d3f55',
            }}
          />
          <div>
            <div style={{ fontSize: 12, fontWeight: 700, color: '#c4b5fd' }}>📎 Uploaded Timetable Reference</div>
            <div style={{ fontSize: 11, color: '#475569', marginTop: 3 }}>AI is analyzing this image to populate the grid below</div>
          </div>
        </div>
      )}

      {/* Grid */}
      <div style={{ overflowX: 'auto' }}>
        <table style={{
          width: '100%',
          borderCollapse: 'collapse',
          minWidth: 750,
          tableLayout: 'fixed',
        }}>
          <colgroup>
            <col style={{ width: 100 }} />
            {timeSlots.map(s => (
              <col key={s.key || s.start} style={{ width: s.isBreak ? 42 : undefined }} />
            ))}
          </colgroup>
          <thead>
            <tr>
              {/* Day column header */}
              <th style={{
                padding: '14px 12px',
                background: '#141e30',
                color: '#334155',
                fontSize: 10,
                fontWeight: 800,
                textTransform: 'uppercase',
                letterSpacing: '0.1em',
                borderRight: '1px solid #1e2d40',
                borderBottom: '2px solid #1e2d40',
                textAlign: 'center',
              }}>Day</th>

              {timeSlots.map((slot) => (
                <th key={slot.key || slot.start} style={{
                  padding: slot.isBreak ? '6px 4px' : '10px 8px',
                  background: slot.isBreak
                    ? 'linear-gradient(180deg, #1c1400 0%, #221900 100%)'
                    : '#141e30',
                  color: slot.isBreak ? '#d97706' : '#94a3b8',
                  fontSize: slot.isBreak ? 9 : 10,
                  fontWeight: 800,
                  textTransform: 'uppercase',
                  letterSpacing: slot.isBreak ? '0.02em' : '0.04em',
                  borderRight: '1px solid #1e2d40',
                  borderBottom: '2px solid #1e2d40',
                  borderTop: slot.isBreak ? '2px solid #92400e' : undefined,
                  textAlign: 'center',
                  whiteSpace: 'pre-line',
                  lineHeight: 1.4,
                  width: slot.isBreak ? 42 : undefined,
                  maxWidth: slot.isBreak ? 42 : undefined,
                  minWidth: slot.isBreak ? 38 : 80,
                }}>
                  {slot.label}
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {DAYS.map((day, dayIdx) => (
              <tr key={day.id} style={{
                borderBottom: '1px solid #1a2538',
              }}>
                {/* Day label cell */}
                <td style={{
                  padding: '10px 8px',
                  background: dayIdx % 2 === 0 ? '#111827' : '#0f1623',
                  borderRight: '1px solid #1e2d40',
                  textAlign: 'center',
                  verticalAlign: 'middle',
                }}>
                  <div style={{
                    display: 'flex',
                    flexDirection: 'column',
                    alignItems: 'center',
                    gap: 2,
                  }}>
                    <span style={{
                      fontSize: 11,
                      fontWeight: 800,
                      color: '#64748b',
                      letterSpacing: '0.08em',
                      textTransform: 'uppercase',
                    }}>{day.short}</span>
                    <span style={{
                      fontSize: 9,
                      color: '#334155',
                      fontWeight: 600,
                    }}>{day.name}</span>
                  </div>
                </td>

                {/* Time slot cells */}
                {timeSlots.map((slot) => {
                  // Break column — render amber stripe, no entry lookup
                  if (slot.isBreak) {
                    return (
                      <td
                        key={slot.start}
                        style={{
                          padding: 0,
                          width: 42,
                          maxWidth: 42,
                          minWidth: 38,
                          borderLeft: '1px solid rgba(146,64,14,0.3)',
                          borderRight: '1px solid rgba(146,64,14,0.3)',
                          verticalAlign: 'middle',
                          textAlign: 'center',
                          background: dayIdx % 2 === 0
                            ? 'linear-gradient(180deg, #1c1300 0%, #221800 100%)'
                            : 'linear-gradient(180deg, #1a1200 0%, #201600 100%)',
                        }}
                      >
                        <span style={{
                          display: 'block',
                          fontSize: 8,
                          fontWeight: 800,
                          color: '#92400e',
                          textTransform: 'uppercase',
                          letterSpacing: '0.04em',
                          padding: '4px 2px',
                          lineHeight: 1.3,
                          whiteSpace: 'pre-line',
                        }}>
                          {slot.label === 'LUNCH' ? 'L\nU\nN\nC\nH' : 'T\nE\nA'}
                        </span>
                      </td>
                    );
                  }

                  const entry = getSlotEntry(day.id, slot);
                  const isLab = entry?.isLab;
                  const subjectName = entry?.subject?.name || '';
                  const color = subjectName ? colorMap.get(subjectName) : null;
                  const cellKey = `${day.id}-${slot.key || slot.start}`;
                  const isHovered = hoveredCell === cellKey;

                  return (
                    <td
                      key={slot.start}
                      onClick={() => editable && onSlotClick && onSlotClick(day.id, slot, entry)}
                      onMouseEnter={() => setHoveredCell(cellKey)}
                      onMouseLeave={() => setHoveredCell(null)}
                      style={{
                        padding: 6,
                        borderRight: '1px solid #1a2538',
                        verticalAlign: 'top',
                        background: dayIdx % 2 === 0 ? '#111827' : '#0f1623',
                        cursor: editable ? 'pointer' : 'default',
                        transition: 'background 0.15s',
                      }}
                    >
                      {entry ? (
                        <div style={{
                          borderRadius: 10,
                          padding: '9px 10px',
                          background: color?.bg || (isLab
                            ? 'linear-gradient(135deg, #4c1d95 0%, #5b21b6 100%)'
                            : 'linear-gradient(135deg, #1e3a8a 0%, #1e40af 100%)'),
                          border: `1px solid ${color?.border || (isLab ? '#7c3aed' : '#2563eb')}`,
                          boxShadow: isHovered
                            ? `0 4px 16px ${color?.border || '#2563eb'}40, inset 0 1px 0 rgba(255,255,255,0.08)`
                            : '0 1px 4px rgba(0,0,0,0.3), inset 0 1px 0 rgba(255,255,255,0.04)',
                          transform: isHovered ? 'translateY(-1px) scale(1.01)' : 'none',
                          transition: 'all 0.2s ease',
                          minHeight: 72,
                          display: 'flex',
                          flexDirection: 'column',
                          justifyContent: 'space-between',
                          gap: 4,
                          position: 'relative',
                          overflow: 'hidden',
                        }}>
                          {/* Glow strip at top */}
                          <div style={{
                            position: 'absolute',
                            top: 0, left: 0, right: 0,
                            height: 2,
                            background: `linear-gradient(90deg, transparent, ${color?.border || '#2563eb'}, transparent)`,
                            opacity: 0.7,
                          }} />

                          {/* Subject Name */}
                          <div style={{
                            fontSize: 11,
                            fontWeight: 800,
                            color: color?.text || (isLab ? '#e9d5ff' : '#93c5fd'),
                            lineHeight: 1.35,
                            letterSpacing: '-0.01em',
                          }}>
                            {entry.subject?.name || 'Subject'}
                          </div>

                          {/* Lab badge */}
                          {isLab && (
                            <div style={{
                              display: 'inline-flex',
                              alignItems: 'center',
                              gap: 3,
                              padding: '1px 6px',
                              background: 'rgba(168,85,247,0.25)',
                              border: '1px solid rgba(168,85,247,0.4)',
                              borderRadius: 99,
                              fontSize: 9,
                              fontWeight: 800,
                              color: '#e9d5ff',
                              textTransform: 'uppercase',
                              letterSpacing: '0.05em',
                              alignSelf: 'flex-start',
                            }}>
                              🔬 Lab
                            </div>
                          )}

                          {/* Bottom row: section + room */}
                          <div style={{
                            display: 'flex',
                            justifyContent: 'space-between',
                            alignItems: 'center',
                            paddingTop: 4,
                            borderTop: `1px solid ${color?.border || '#2563eb'}30`,
                          }}>
                            <span style={{
                              fontSize: 9,
                              fontWeight: 700,
                              color: color?.text || '#93c5fd',
                              opacity: 0.8,
                              background: `${color?.badge || 'rgba(59,130,246,0.15)'}`,
                              padding: '1px 5px',
                              borderRadius: 4,
                            }}>
                              Sec {entry.sections?.map((s) => s.name || s).join(',') || 'A'}
                            </span>
                            {entry.classroom?.roomNumber && (
                              <span style={{
                                fontSize: 9,
                                fontWeight: 700,
                                color: '#64748b',
                              }}>R{entry.classroom.roomNumber}</span>
                            )}
                          </div>

                          {/* Teacher name */}
                          {entry.teacher?.name && (
                            <div style={{
                              fontSize: 9,
                              color: '#475569',
                              fontWeight: 600,
                              overflow: 'hidden',
                              whiteSpace: 'nowrap',
                              textOverflow: 'ellipsis',
                              display: 'flex',
                              alignItems: 'center',
                              gap: 3,
                            }}>
                              <span style={{ opacity: 0.6 }}>👤</span>
                              {entry.teacher.name}
                            </div>
                          )}
                        </div>
                      ) : (
                        <div
                          style={{
                            minHeight: 72,
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            justifyContent: 'center',
                            border: `2px dashed ${isHovered && editable ? '#3b82f6' : '#1e2d40'}`,
                            borderRadius: 10,
                            color: isHovered && editable ? '#3b82f6' : '#1e2d40',
                            padding: 8,
                            transition: 'all 0.15s ease',
                            background: isHovered && editable ? 'rgba(59,130,246,0.04)' : 'transparent',
                            gap: 4,
                          }}
                        >
                          <span style={{
                            fontSize: 16,
                            opacity: editable ? 0.6 : 0.3,
                            transition: 'opacity 0.15s',
                          }}>+</span>
                          <span style={{
                            fontSize: 9,
                            fontWeight: 700,
                            textTransform: 'uppercase',
                            letterSpacing: '0.06em',
                            opacity: editable ? 0.5 : 0.25,
                          }}>Free Slot</span>
                        </div>
                      )}
                    </td>
                  );
                })}
              </tr>
            ))}
          </tbody>
        </table>
      </div>

      {/* Footer stats bar */}
      {filledSlots > 0 && (
        <div style={{
          padding: '12px 20px',
          background: '#0b1120',
          borderTop: '1px solid #1e2d40',
          display: 'flex',
          gap: 20,
          alignItems: 'center',
          flexWrap: 'wrap',
        }}>
          <div style={{ fontSize: 11, color: '#475569', fontWeight: 600 }}>
            📊 Schedule Summary:
          </div>
          <div style={{ display: 'flex', gap: 14, flexWrap: 'wrap' }}>
            {[
              { label: 'Total Classes', value: filledSlots, color: '#60a5fa' },
              { label: 'Regular', value: regularCount, color: '#34d399' },
              { label: 'Labs', value: labCount, color: '#c084fc' },
              { label: 'Free Slots', value: totalSlots - filledSlots, color: '#475569' },
            ].map(stat => (
              <div key={stat.label} style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
                <span style={{ fontSize: 12, fontWeight: 800, color: stat.color }}>{stat.value}</span>
                <span style={{ fontSize: 10, color: '#334155', fontWeight: 600 }}>{stat.label}</span>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  );
}
