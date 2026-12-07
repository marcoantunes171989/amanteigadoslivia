/* Horário de atendimento e status aberto/fechado do estabelecimento.
   Regras puras, sem DOM. Fuso fixo: America/Sao_Paulo.
   Formato (tema.horario_funcionamento):
     { seg: [{ abre: '09:00', fecha: '18:00' }], ter: [...], ..., dom: [] }
   Dia sem intervalo = fechado. Se fecha <= abre, o intervalo termina no dia seguinte.
   Modo (tema.status_loja_modo): 'auto' (padrão, segue o horário) | 'aberto' | 'fechado'. */
(function (root) {
  'use strict';

  const DAYS = ['dom', 'seg', 'ter', 'qua', 'qui', 'sex', 'sab'];
  const DAY_LABEL = { dom: 'Dom', seg: 'Seg', ter: 'Ter', qua: 'Qua', qui: 'Qui', sex: 'Sex', sab: 'Sáb' };
  const DAY_LONG = { dom: 'domingo', seg: 'segunda', ter: 'terça', qua: 'quarta', qui: 'quinta', sex: 'sexta', sab: 'sábado' };
  const WEEKDAY_INDEX = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
  const TIME_RE = /^([01]\d|2[0-3]):([0-5]\d)$/;

  function toMinutes(text) {
    const match = TIME_RE.exec(String(text || '').trim());
    return match ? Number(match[1]) * 60 + Number(match[2]) : null;
  }

  /** Normaliza qualquer entrada para o formato canônico (descarta o que for inválido). */
  function normalizeSchedule(input) {
    let source = input;
    if (typeof source === 'string') {
      try { source = JSON.parse(source); } catch { source = null; }
    }
    const out = {};
    DAYS.forEach((day) => {
      const list = Array.isArray(source?.[day]) ? source[day] : [];
      out[day] = list
        .map((item) => ({ abre: String(item?.abre || '').trim(), fecha: String(item?.fecha || '').trim() }))
        .filter((item) => toMinutes(item.abre) !== null && toMinutes(item.fecha) !== null && item.abre !== item.fecha)
        .slice(0, 3);
    });
    return out;
  }

  function hasSchedule(schedule) {
    return DAYS.some((day) => (schedule?.[day] || []).length > 0);
  }

  /** Dia da semana (0-6) e minutos do dia no fuso de São Paulo. */
  function saoPauloNow(date) {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: 'America/Sao_Paulo',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    }).formatToParts(date || new Date());
    const get = (type) => parts.find((p) => p.type === type)?.value;
    return {
      day: WEEKDAY_INDEX[get('weekday')] ?? 0,
      minutes: (Number(get('hour')) % 24) * 60 + Number(get('minute')),
    };
  }

  /** "18:00" -> "18h", "18:30" -> "18h30". */
  function formatTime(text) {
    const match = TIME_RE.exec(String(text || ''));
    if (!match) return '';
    return match[2] === '00' ? `${Number(match[1])}h` : `${Number(match[1])}h${match[2]}`;
  }

  function intervalsAt(schedule, dayIndex) {
    return schedule[DAYS[((dayIndex % 7) + 7) % 7]] || [];
  }

  /** Intervalo aberto agora (inclui madrugada vinda do dia anterior). */
  function currentInterval(schedule, now) {
    for (const item of intervalsAt(schedule, now.day)) {
      const a = toMinutes(item.abre);
      const f = toMinutes(item.fecha);
      if (f > a ? (now.minutes >= a && now.minutes < f) : now.minutes >= a) {
        return { fecha: item.fecha };
      }
    }
    for (const item of intervalsAt(schedule, now.day - 1)) {
      const a = toMinutes(item.abre);
      const f = toMinutes(item.fecha);
      if (f <= a && now.minutes < f) return { fecha: item.fecha };
    }
    return null;
  }

  /** Próxima abertura: { offset: dias a partir de hoje, abre }. */
  function nextOpening(schedule, now) {
    for (let offset = 0; offset <= 7; offset += 1) {
      const dayIndex = (now.day + offset) % 7;
      const starts = intervalsAt(schedule, dayIndex)
        .map((item) => item.abre)
        .filter((abre) => offset > 0 || toMinutes(abre) > now.minutes)
        .sort();
      if (starts.length) return { offset, day: DAYS[dayIndex], abre: starts[0] };
    }
    return null;
  }

  function todayText(schedule, now) {
    const list = intervalsAt(schedule, now.day);
    if (!list.length) return 'Fechado hoje';
    return list.map((item) => `${formatTime(item.abre)} às ${formatTime(item.fecha)}`).join(' · ');
  }

  /**
   * Status atual da loja.
   * Retorna { configured, open, mode, label, detail } ou configured:false quando não há
   * horário nem modo manual (a loja então não exibe status).
   */
  function computeStatus(horario, modo, date) {
    const mode = modo === 'aberto' || modo === 'fechado' ? modo : 'auto';
    if (mode === 'aberto') return { configured: true, open: true, mode, label: 'Aberto agora', detail: '' };
    if (mode === 'fechado') return { configured: true, open: false, mode, label: 'Fechado no momento', detail: '' };

    const schedule = normalizeSchedule(horario);
    if (!hasSchedule(schedule)) return { configured: false, open: false, mode, label: '', detail: '' };

    const now = saoPauloNow(date);
    const current = currentInterval(schedule, now);
    if (current) {
      return {
        configured: true,
        open: true,
        mode,
        label: `Aberto até ${formatTime(current.fecha)}`,
        detail: todayText(schedule, now),
      };
    }
    const next = nextOpening(schedule, now);
    let when = '';
    if (next) {
      if (next.offset === 0) when = `abre hoje às ${formatTime(next.abre)}`;
      else if (next.offset === 1) when = `abre amanhã às ${formatTime(next.abre)}`;
      else when = `abre ${DAY_LONG[next.day]} às ${formatTime(next.abre)}`;
    }
    return {
      configured: true,
      open: false,
      mode,
      label: when ? `Fechado · ${when}` : 'Fechado',
      detail: todayText(schedule, now),
    };
  }

  /** Resumo semanal agrupado: [{ dias: 'Seg a Sex', texto: '9h às 18h' }, ...]. */
  function weekSummary(horario) {
    const schedule = normalizeSchedule(horario);
    const order = [1, 2, 3, 4, 5, 6, 0];
    const rows = order.map((index) => {
      const day = DAYS[index];
      const text = schedule[day].length
        ? schedule[day].map((item) => `${formatTime(item.abre)} às ${formatTime(item.fecha)}`).join(' · ')
        : 'Fechado';
      return { day, text };
    });
    const groups = [];
    rows.forEach((row) => {
      const last = groups[groups.length - 1];
      if (last && last.text === row.text) last.days.push(row.day);
      else groups.push({ text: row.text, days: [row.day] });
    });
    return groups.map((group) => ({
      dias: group.days.length === 1
        ? DAY_LABEL[group.days[0]]
        : `${DAY_LABEL[group.days[0]]} a ${DAY_LABEL[group.days[group.days.length - 1]]}`,
      texto: group.text,
    }));
  }

  root.AmanteigadosStoreHours = Object.freeze({
    DAYS,
    DAY_LABEL,
    normalizeSchedule,
    hasSchedule,
    computeStatus,
    weekSummary,
    formatTime,
  });
}(typeof window !== 'undefined' ? window : globalThis));
